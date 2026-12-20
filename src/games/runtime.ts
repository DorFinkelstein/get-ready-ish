// Runs one mini-game on this device.
//
// Flow: the host calls the game's setup() with everyone's ids, keeps the `secret` to itself, and
// sends each player their private `setup` message. Every device (host included) starts run()
// when its own setup message arrives. From there:
//   - players talk to the host with ctx.toHost()
//   - the host answers with ctx.broadcast() / ctx.sendTo() and finally ctx.finish(points)
// Bots (dev tool) are driven on the host by the game's optional bot() function.
import { clock } from "../core/clock";
import { listen, pruneInbox, type Envelope, type Payload } from "./bus";
import { finishGame, gameSend, hostNow, hostToLocal, session, type HostSettings, type Player } from "../core/session";
import { clear } from "../core/dom";
import type { GameInfo } from "./registry";

type Handler = (p: Payload, from: string) => void;

/** Timers and cleanup that end together with the game. */
export interface Life {
  later(ms: number, fn: () => void): void;
  every(ms: number, fn: () => void): void;
  onCleanup(fn: () => void): void;
}

export function newLife(): Life & { end(): void } {
  const timers: number[] = [];
  const intervals: number[] = [];
  const cleanups: (() => void)[] = [];
  return {
    later: (ms, fn) => void timers.push(clock.setTimeout(fn, ms)),
    every: (ms, fn) => void intervals.push(clock.setInterval(fn, ms)),
    onCleanup: (fn) => void cleanups.push(fn),
    end() {
      timers.forEach(clock.clearTimeout);
      intervals.forEach(clock.clearInterval);
      cleanups.forEach((fn) => fn());
    },
  };
}

interface BaseCtx {
  key: string;
  players: Player[]; // everyone who started this game (snapshot)
  player(id: string): Player | undefined;
  /** Subscribe to messages of kind `k` meant for me (backlog replayed first). */
  on(k: string, fn: Handler): void;
  toHost(p: Payload): void;
  later(ms: number, fn: () => void): void;
}

export interface GameCtx<My = unknown, Secret = unknown> extends BaseCtx, Life {
  selfId: string;
  isHost: boolean;
  my: My;
  secret: Secret | null; // host only
  container: HTMLElement;
  isLastGame: boolean;
  /** Ids of participants who are still connected (use for "has everyone answered?"). */
  alive(): string[];
  /** Host only. */
  broadcast(p: Payload): void;
  sendTo(pid: string, p: Payload): void;
  finish(points: Record<string, number>): void;
  /** Host clock helpers: deadlines are sent in host time, shown in local time. */
  hostNow(): number;
  toLocal(hostTs: number): number;
}

export interface BotCtx<My = unknown> extends BaseCtx {
  id: string;
  my: My;
  hostNow(): number;
}

export interface GameModule<My = any, Secret = any> {
  info: GameInfo;
  setup(playerIds: string[], settings: HostSettings): { perPlayer: Record<string, My>; secret: Secret };
  run(ctx: GameCtx<My, Secret>): void;
  bot?(ctx: BotCtx<My>): void;
}

/** Is envelope `e` addressed to `me` (in game `key`)? */
function forMe(e: Envelope, key: string, me: string, isHost: boolean) {
  return e.g === key && (e.to === undefined || e.to === me || (isHost && e.to === "host"));
}

export function mountGame(container: HTMLElement, game: GameModule, key: string): () => void {
  const s = session.get();
  const players = s.players.map((p) => ({ ...p }));
  const selfId = s.selfId;
  const isHost = s.isHost;
  const { later, every, onCleanup, end } = newLife();
  let finished = false;

  const player = (id: string) => players.find((p) => p.id === id);

  function makeOn(me: string, asHost: boolean) {
    return (k: string, fn: Handler) => {
      onCleanup(listen((e) => forMe(e, key, me, asHost) && e.p.k === k && fn(e.p, e.from)));
    };
  }

  // ---- host: deal out the setup -------------------------------------------------------
  pruneInbox(key);
  let secret: unknown = null;
  if (isHost) {
    const ids = players.map((p) => p.id);
    const dealt = game.setup(ids, s.settings);
    secret = dealt.secret;
    for (const id of ids) gameSend({ g: key, to: id, p: { k: "setup", my: dealt.perPlayer[id] } });

    // Bots play on the host.
    for (const bot of players.filter((p) => p.isBot)) {
      game.bot?.({
        key, id: bot.id, players, player, my: dealt.perPlayer[bot.id],
        on: makeOn(bot.id, false),
        toHost: (p) => gameSend({ g: key, to: "host", p }, bot.id),
        later,
        hostNow: () => clock.now(),
      });
    }
  }

  // ---- everyone: start when my setup arrives -------------------------------------------
  let started = false;
  const on = makeOn(selfId, isHost);
  on("setup", (p) => {
    if (started) return;
    started = true;
    clear(container);
    const ctx: GameCtx = {
      key, players, player, selfId, isHost, container, secret,
      my: p.my,
      // Read live: later games can be dropped while this one is running.
      get isLastGame() {
        const r = session.get().round;
        return !r || r.index >= r.gameIds.length - 1;
      },
      alive: () => {
        const now = session.get().players.map((x) => x.id);
        return players.map((x) => x.id).filter((id) => now.includes(id));
      },
      on,
      toHost: (pl) => gameSend({ g: key, to: "host", p: pl }),
      broadcast: (pl) => isHost && gameSend({ g: key, p: pl }),
      sendTo: (pid, pl) => isHost && gameSend({ g: key, to: pid, p: pl }),
      finish: (points) => {
        if (!isHost || finished) return;
        finished = true;
        finishGame(points);
      },
      hostNow,
      toLocal: hostToLocal,
      later,
      every,
      onCleanup,
    };
    game.run(ctx);
  });

  return end;
}
