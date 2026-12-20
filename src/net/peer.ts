// PeerJS transport. Star topology: the host's peer id is derived from the lobby code, every
// guest opens ONE data channel straight to the host. No mesh, no relay chains.
//
// Signaling goes through the free public PeerJS broker (0.peerjs.com). PeerJS's default ICE
// config includes Google STUN plus PeerJS's own free TURN relays, so players behind strict
// NATs / mobile carriers can still connect (relayed). If that ever gets unreliable we can pass
// our own iceServers here.
import Peer, { type DataConnection, type PeerError } from "peerjs";
import {
  CONNECT_TIMEOUT_MS, DROP_AFTER_MS, hostPeerId, PING_EVERY_MS,
  type RejectReason, type ToGuest, type ToHost,
} from "./protocol";

/** A timer this late means the device was asleep or the tab was frozen. */
const ASLEEP_MS = PING_EVERY_MS * 2.5;

const PEER_OPTS = { debug: 1 } as const;
const CONN_OPTS = { reliable: true, serialization: "json" } as const;

export type HostOpenError = "taken" | "network";
export type JoinError = "no-lobby" | "timeout" | "network" | RejectReason;

function openPeer(id?: string): Promise<Peer> {
  return new Promise((resolve, reject) => {
    const peer = id ? new Peer(id, PEER_OPTS) : new Peer(PEER_OPTS);
    const fail = (err: PeerError<string>) => {
      peer.destroy();
      reject(err.type);
    };
    peer.once("open", () => {
      peer.off("error", fail);
      resolve(peer);
    });
    peer.once("error", fail);
  });
}

/** Keep the broker connection alive; existing data channels survive a broker drop anyway. */
function keepBrokerAlive(peer: Peer) {
  peer.on("disconnected", () => {
    if (!peer.destroyed) window.setTimeout(() => !peer.destroyed && peer.reconnect(), 1000);
  });
}

// ---------------------------------------------------------------- host

export interface HostCallbacks {
  /** A guest said hello. Return a reason to turn them away, or null to accept. */
  onHello(pid: string, msg: Extract<ToHost, { t: "hello" }>): RejectReason | null;
  onMessage(pid: string, msg: ToHost): void;
  onDrop(pid: string): void;
  /** We were gone so long that someone else is hosting this code now. */
  onReplaced(): void;
}

interface Guest {
  conn: DataConnection;
  lastSeen: number;
}

export class HostNet {
  private guests = new Map<string, Guest>();
  private watchdog: number;
  private closed = false;

  private constructor(private peer: Peer, private cb: HostCallbacks) {
    keepBrokerAlive(peer);
    peer.on("connection", (conn) => this.accept(conn));
    // Getting back to the broker with our own id is fine. It's only refused if another device has it.
    peer.on("error", (err) => err.type === "unavailable-id" && !this.closed && cb.onReplaced());
    let lastCheck = Date.now();
    this.watchdog = window.setInterval(() => {
      const now = Date.now();
      // We were the one asleep (phone locked, other app): give everyone a moment to be heard again.
      if (now - lastCheck > ASLEEP_MS) for (const g of this.guests.values()) g.lastSeen = now;
      lastCheck = now;
      for (const [pid, g] of this.guests) if (now - g.lastSeen > DROP_AFTER_MS) this.drop(pid);
    }, PING_EVERY_MS);
  }

  /** Claims the peer id for `code`. Rejects "taken" if someone already hosts that code. */
  static async open(code: string, cb: HostCallbacks): Promise<HostNet> {
    try {
      return new HostNet(await openPeer(hostPeerId(code)), cb);
    } catch (type) {
      throw (type === "unavailable-id" ? "taken" : "network") satisfies HostOpenError;
    }
  }

  private accept(conn: DataConnection) {
    if (this.closed) return conn.close(); // on our way out: they have to find the next host
    let pid: string | null = null;
    conn.on("data", (raw) => {
      const msg = raw as ToHost;
      if (this.closed) return;
      if (!pid) {
        if (msg.t !== "hello") return;
        const reason = this.cb.onHello(msg.pid, msg);
        if (reason) {
          conn.send({ t: "reject", reason } satisfies ToGuest);
          window.setTimeout(() => conn.close(), 500);
          return;
        }
        pid = msg.pid;
        // Same player reconnecting (new tab connection): replace the stale channel quietly.
        // Set first: closing it fires onGone, which must not mistake this for the player leaving.
        const stale = this.guests.get(pid)?.conn;
        this.guests.set(pid, { conn, lastSeen: Date.now() });
        stale?.close();
        return;
      }
      const g = this.guests.get(pid);
      if (g?.conn !== conn) return;
      g.lastSeen = Date.now();
      if (msg.t === "ping") conn.send({ t: "pong" } satisfies ToGuest);
      else if (msg.t === "leave") this.drop(pid);
      else this.cb.onMessage(pid, msg);
    });
    const onGone = () => {
      if (this.closed) return;
      if (pid && this.guests.get(pid)?.conn === conn) this.drop(pid);
    };
    conn.on("close", onGone);
    conn.on("error", onGone);
    conn.on("iceStateChanged", (state) => {
      if (state === "failed" || state === "closed") onGone();
    });
  }

  private drop(pid: string) {
    const g = this.guests.get(pid);
    if (!g) return;
    this.guests.delete(pid);
    g.conn.close();
    this.cb.onDrop(pid);
  }

  send(pid: string, msg: ToGuest) {
    const g = this.guests.get(pid);
    if (g?.conn.open) g.conn.send(msg);
  }

  broadcast(msg: ToGuest) {
    for (const g of this.guests.values()) if (g.conn.open) g.conn.send(msg);
  }

  has(pid: string) {
    return this.guests.has(pid);
  }

  get empty() {
    return !this.guests.size;
  }

  close() {
    this.broadcast({ t: "closed" });
    this.closed = true;
    window.clearInterval(this.watchdog);
    // Give the "closed" message a moment to flush before tearing down.
    window.setTimeout(() => this.peer.destroy(), 300);
  }
}

// ---------------------------------------------------------------- guest

export interface GuestCallbacks {
  onMessage(msg: ToGuest): void;
  /** The channel to the host died (not a deliberate leave). */
  onLost(): void;
}

export class GuestNet {
  private pinger = 0;
  private lastPong = Date.now();
  private closed = false;

  private constructor(private peer: Peer, private conn: DataConnection, private cb: GuestCallbacks) {
    keepBrokerAlive(peer);
    conn.on("data", (raw) => {
      const msg = raw as ToGuest;
      this.lastPong = Date.now();
      if (msg.t !== "pong") cb.onMessage(msg);
    });
    const lost = () => this.lost();
    conn.on("close", lost);
    conn.on("error", lost);
    conn.on("iceStateChanged", (s) => (s === "failed" || s === "closed") && lost());
    let lastCheck = Date.now();
    this.pinger = window.setInterval(() => {
      const now = Date.now();
      if (now - lastCheck > ASLEEP_MS) this.lastPong = now - DROP_AFTER_MS + 2 * PING_EVERY_MS; // just woke up: find out soon
      lastCheck = now;
      if (Date.now() - this.lastPong > DROP_AFTER_MS) return this.lost();
      this.send({ t: "ping" });
    }, PING_EVERY_MS);
  }

  /**
   * Connects to the host of `code` and says hello. Resolves once the host's first state
   * arrives (which is the "you're in" signal); rejects with a JoinError.
   */
  static connect(
    code: string,
    hello: Extract<ToHost, { t: "hello" }>,
    cb: GuestCallbacks
  ): Promise<{ net: GuestNet; first: Extract<ToGuest, { t: "state" }> }> {
    return new Promise(async (resolve, reject) => {
      let peer: Peer;
      try {
        peer = await openPeer();
      } catch {
        return reject("network" satisfies JoinError);
      }
      let settled = false;
      const fail = (why: JoinError) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        peer.destroy();
        reject(why);
      };
      const timer = window.setTimeout(() => fail("timeout"), CONNECT_TIMEOUT_MS);
      // Connecting to an id nobody holds surfaces as a peer-level error.
      peer.on("error", (err) => fail(err.type === "peer-unavailable" ? "no-lobby" : "network"));

      const conn = peer.connect(hostPeerId(code), CONN_OPTS);
      conn.on("open", () => conn.send(hello));
      const onFirst = (raw: unknown) => {
        const msg = raw as ToGuest;
        if (msg.t === "reject") return fail(msg.reason);
        if (msg.t !== "state" || settled) return;
        settled = true;
        window.clearTimeout(timer);
        conn.off("data", onFirst);
        resolve({ net: new GuestNet(peer, conn, cb), first: msg });
      };
      conn.on("data", onFirst);
    });
  }

  send(msg: ToHost) {
    if (this.conn.open) this.conn.send(msg);
  }

  private lost() {
    if (this.closed) return;
    this.teardown();
    this.cb.onLost();
  }

  private teardown() {
    this.closed = true;
    window.clearInterval(this.pinger);
    this.conn.close();
    window.setTimeout(() => this.peer.destroy(), 200);
  }

  /** Deliberate leave: tell the host, then hang up without firing onLost. */
  leave() {
    if (this.closed) return;
    this.send({ t: "leave" });
    this.teardown();
  }

  /** The host told us the lobby is gone: hang up without firing onLost. */
  close() {
    if (!this.closed) this.teardown();
  }
}
