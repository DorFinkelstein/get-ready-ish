// The lobby + round state machine. Screens read `session` and call the actions below.
//
// Networking model (host-authoritative star):
// - The HOST runs this state machine for real and broadcasts a snapshot of the shared part
//   (SharedState) to every guest whenever it changes.
// - GUESTS never mutate shared state themselves. They mirror the host's snapshots and send
//   small action messages (hello / ready / leave) that the host applies.
import { Store } from "./store";
import { prefs } from "./prefs";
import { shuffle } from "./random";
import { GAME_IDS, GAMES, type GameId } from "../games/registry";
import type { AvatarId } from "../ui/avatars";
import { GuestNet, HostNet, type JoinError } from "../net/peer";
import { MAX_PLAYERS, type ToGuest, type ToHost } from "../net/protocol";
import { post, type Envelope } from "../games/bus";

export type Phase = "home" | "lobby" | "intro" | "playing" | "results" | "lost";
export type SharedPhase = Extract<Phase, "lobby" | "intro" | "playing" | "results">;

export interface Player {
  id: string;
  name: string;
  avatar: AvatarId;
  isHost: boolean;
  isBot?: boolean;
  ready: boolean;
  score: number;
}

export interface HostSettings {
  enabled: Record<GameId, boolean>;
  gamesPerRound: number;
  readySeconds: number;
}

export interface RoundState {
  id: string; // unique per round, so game keys never collide across rounds
  gameIds: GameId[];
  index: number; // 0-based game within the round
  introEndsAt: number; // in the LOCAL clock (guests convert from the host clock)
  scoresAtStart: Record<string, number>;
}

export type LobbyEvent =
  | { kind: "joined"; name: string }
  | { kind: "left"; name: string }
  | { kind: "skipped"; name: string; games: GameId[] } // name left, so these no longer have enough players
  | { kind: "roundDone" };

/** The part the host owns and sends to guests. */
export interface SharedState {
  phase: SharedPhase;
  code: string;
  players: Player[];
  settings: HostSettings;
  round: RoundState | null;
  event: LobbyEvent | null;
}

export type LostReason = "dropped" | "closed";
export type Busy = "host" | "join" | null;

export interface SessionState extends Omit<SharedState, "phase"> {
  phase: Phase;
  selfId: string;
  isHost: boolean;
  inviteCode: string | null; // code from an invite link, pre-filled on home
  busy: Busy; // a host/join attempt is in flight
  error: string | null; // last host/join failure, shown on home
  lostReason: LostReason | null;
}

export const SETTINGS_LIMITS = { gamesPerRound: [1, GAME_IDS.length], readySeconds: [10, 60] } as const;

const defaultSettings = (): HostSettings => ({
  enabled: { imposter: true, dumbgpt: true, aim: true, words: true, flappy: true, clicker: true, taboo: true, trex: true },
  gamesPerRound: 3,
  readySeconds: 30,
});

const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O/1/I
export function generateCode(length = 6) {
  let code = "";
  for (let i = 0; i < length; i++) code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  return code;
}
export const normalizeCode = (raw: string) => raw.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);

/** Stable per browser tab, so a reload-and-rejoin is recognised as the same player. */
function playerId(): string {
  const KEY = "gri.pid";
  let id = sessionStorage.getItem(KEY);
  if (!id) {
    id = Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
    sessionStorage.setItem(KEY, id);
  }
  return id;
}

export const session = new Store<SessionState>({
  phase: "home",
  code: "",
  selfId: "",
  isHost: false,
  players: [],
  settings: defaultSettings(),
  round: null,
  event: null,
  inviteCode: null,
  busy: null,
  error: null,
  lostReason: null,
});

const patch = (p: Partial<SessionState>) => session.update((s) => ({ ...s, ...p }));

export const me = () => {
  const s = session.get();
  return s.players.find((p) => p.id === s.selfId);
};

/** Games that are switched on and playable with the current player count. */
export function playableGames(s = session.get()): GameId[] {
  return GAME_IDS.filter((id) => s.settings.enabled[id] && s.players.length >= GAMES[id].minPlayers);
}

export function minPlayersNeeded(s = session.get()): number {
  const on = GAME_IDS.filter((id) => s.settings.enabled[id]);
  if (!on.length) return Infinity;
  return Math.min(...on.map((id) => GAMES[id].minPlayers));
}

// ---------- preview/bot hooks (dev tool, set by src/preview/bots.ts) ----------
export interface BotHooks {
  onIntro(): void;
}
let botHooks: BotHooks | null = null;
export const setBotHooks = (b: BotHooks) => (botHooks = b);

// =====================================================================================
// Networking glue
// =====================================================================================

let host: HostNet | null = null;
let guest: GuestNet | null = null;
/** Scores of players who dropped, so a reconnect gets their points back. */
const departed = new Map<string, number>();

function shared(s: SessionState): SharedState {
  return {
    phase: s.phase as SharedPhase,
    code: s.code,
    players: s.players,
    settings: s.settings,
    round: s.round,
    event: s.event,
  };
}

// Host: push a snapshot after every change (batched per tick).
let broadcastQueued = false;
function queueBroadcast() {
  if (!host || broadcastQueued) return;
  broadcastQueued = true;
  queueMicrotask(() => {
    broadcastQueued = false;
    const s = session.get();
    if (!host || !s.isHost || s.phase === "home" || s.phase === "lost") return;
    host.broadcast({ t: "state", state: shared(s), now: Date.now() });
  });
}
session.subscribe((s) => s.isHost && queueBroadcast());

const hostCallbacks = {
  onHello(pid: string, msg: Extract<ToHost, { t: "hello" }>) {
    const s = session.get();
    const existing = s.players.find((p) => p.id === pid);
    if (existing) {
      session.update((st) => ({
        ...st,
        players: st.players.map((p) => (p.id === pid ? { ...p, name: msg.name, avatar: msg.avatar } : p)),
      }));
      queueBroadcast();
      return null;
    }
    if (s.phase !== "lobby") return "in-progress" as const;
    if (s.players.length >= MAX_PLAYERS) return "full" as const;
    addPlayer({
      id: pid, name: msg.name.slice(0, 16) || "???", avatar: msg.avatar,
      isHost: false, ready: false, score: departed.get(pid) ?? 0,
    });
    departed.delete(pid);
    return null;
  },
  onMessage(pid: string, msg: ToHost) {
    if (msg.t === "ready") setReady(pid, msg.ready);
    // Never trust the sender field from the wire: stamp it with the real connection's id.
    else if (msg.t === "game") post({ ...msg.data, from: pid, to: "host" });
  },
  onDrop(pid: string) {
    const p = session.get().players.find((x) => x.id === pid);
    if (p) departed.set(pid, p.score);
    removePlayer(pid);
  },
};

/** Guest: apply a host snapshot, converting host timestamps to our clock. */
let clockOffset = 0; // host clock minus our clock (0 on the host)

/** Converts a timestamp from the host's clock to this device's clock. */
export const hostToLocal = (t: number) => t - clockOffset;
/** The current time on the host's clock. */
export const hostNow = () => Date.now() + clockOffset;

function applySnapshot(msg: Extract<ToGuest, { t: "state" }>) {
  const offset = msg.now - Date.now();
  clockOffset = offset;
  const { state } = msg;
  const round = state.round ? { ...state.round, introEndsAt: state.round.introEndsAt - offset } : null;
  patch({ ...state, round, isHost: false });
}

const guestCallbacks = {
  onMessage(msg: ToGuest) {
    if (msg.t === "state") applySnapshot(msg);
    else if (msg.t === "game") post(msg.data);
    else if (msg.t === "closed") goLost("closed");
  },
  onLost() {
    goLost("dropped");
  },
};

function goLost(reason: LostReason) {
  guest?.close();
  guest = null;
  patch({ phase: "lost", lostReason: reason, round: null, busy: null });
}

// =====================================================================================
// Actions
// =====================================================================================

function selfPlayer(isHost: boolean): Player {
  const p = prefs.get();
  return { id: playerId(), name: p.name, avatar: p.avatar, isHost, ready: false, score: 0 };
}

const HOST_ERRORS = {
  network: "Couldn't reach the matchmaking server. Is your internet on?",
};
const JOIN_ERRORS: Record<JoinError, string> = {
  "no-lobby": "No lobby with that code. Typo, or did they bail?",
  timeout: "The host isn't answering. Try again in a sec.",
  network: "Couldn't reach the matchmaking server. Is your internet on?",
  full: "That lobby is full. Popular crowd.",
  "in-progress": "They're mid-round. Try again when it's over.",
};

/**
 * Sends a mini-game message. Guests can only reach the host. The host can broadcast
 * (to: undefined), message one player, or message itself / its bots (delivered locally).
 */
export function gameSend(env: Omit<Envelope, "from">, from?: string) {
  const s = session.get();
  const e: Envelope = { ...env, from: from ?? s.selfId };
  const local = () => queueMicrotask(() => post(e));
  if (!s.isHost) {
    guest?.send({ t: "game", data: e });
    return;
  }
  if (e.to === undefined) {
    host?.broadcast({ t: "game", data: e });
    local();
  } else if (e.to === "host" || e.to === s.selfId || s.players.find((p) => p.id === e.to)?.isBot) {
    local();
  } else {
    host?.send(e.to, { t: "game", data: e });
  }
}

function enterLobbyAsHost(code: string, offline = false) {
  clockOffset = 0;
  const me = selfPlayer(true);
  departed.clear();
  patch({
    phase: "lobby", code, selfId: me.id, isHost: true, players: [me], settings: defaultSettings(),
    round: null, event: null, inviteCode: null, busy: null, error: null, lostReason: null,
  });
  if (!offline) sessionStorage.setItem("gri.lastLobby", JSON.stringify({ code, role: "host" }));
}

export async function hostLobby() {
  if (session.get().busy) return;
  patch({ busy: "host", error: null });
  // A random code could already be in use on the public broker; just try another.
  for (let attempt = 0; attempt < 4; attempt++) {
    const code = generateCode();
    try {
      host = await HostNet.open(code, hostCallbacks);
      enterLobbyAsHost(code);
      return;
    } catch (e) {
      if (e !== "taken") break;
    }
  }
  patch({ busy: null, error: HOST_ERRORS.network });
}

/** DEV ONLY: a lobby without networking, for the #preview= shortcuts. */
export function hostOffline() {
  enterLobbyAsHost(generateCode(), true);
}

export async function joinLobby(code: string) {
  if (session.get().busy) return;
  patch({ busy: "join", error: null });
  const me = selfPlayer(false);
  try {
    const { net, first } = await GuestNet.connect(
      code, { t: "hello", pid: me.id, name: me.name, avatar: me.avatar }, guestCallbacks
    );
    guest = net;
    sessionStorage.setItem("gri.lastLobby", JSON.stringify({ code, role: "guest" }));
    patch({ selfId: me.id, inviteCode: null, busy: null, error: null, lostReason: null });
    applySnapshot(first);
  } catch (e) {
    const err = (e as JoinError) in JOIN_ERRORS ? JOIN_ERRORS[e as JoinError] : JOIN_ERRORS.network;
    if (session.get().phase === "lost") patch({ busy: null, phase: "home", inviteCode: code, error: err });
    else patch({ busy: null, error: err });
  }
}

export function leaveLobby() {
  stopIntroTimer();
  host?.close();
  host = null;
  guest?.leave();
  guest = null;
  sessionStorage.removeItem("gri.lastLobby");
  patch({ phase: "home", code: "", players: [], round: null, event: null, isHost: false, busy: null });
}

/** Host-only: add a player (a guest who said hello, or a dev bot). */
export function addPlayer(player: Player) {
  session.update((s) => ({ ...s, players: [...s.players, player], event: { kind: "joined", name: player.name } }));
}

export function removePlayer(id: string) {
  const s = session.get();
  const gone = s.players.find((p) => p.id === id);
  if (!gone) return;
  patch({ players: s.players.filter((p) => p.id !== id), event: { kind: "left", name: gone.name } });
  if (s.phase === "intro" || s.phase === "playing") skipUnplayable(gone.name);
  if (s.phase === "intro") maybeLaunch();
}

/**
 * Someone left mid-round: drop the games still to come that need more players than we have.
 * Nobody can join mid-round, so a dropped game can't become playable again.
 */
function skipUnplayable(leaver: string) {
  const { round, phase, players } = session.get();
  if (!round) return;
  const from = phase === "intro" ? round.index : round.index + 1; // a game in progress plays on
  const ahead = round.gameIds.slice(from);
  const keep = ahead.filter((id) => players.length >= GAMES[id].minPlayers);
  if (keep.length === ahead.length) return;

  const event: LobbyEvent = { kind: "skipped", name: leaver, games: ahead.filter((id) => !keep.includes(id)) };
  const nextRound = { ...round, gameIds: [...round.gameIds.slice(0, from), ...keep] };

  if (phase === "intro" && !keep.length) {
    // Nothing left to play: show the results so far, or go back if no game was played.
    stopIntroTimer();
    patch(round.index > 0 ? { event, phase: "results", round: nextRound } : { event, phase: "lobby", round: null });
    return;
  }
  patch({ event, round: nextRound });
  // The game being introduced is gone: introduce the next one.
  if (phase === "intro" && keep[0] !== ahead[0]) enterIntro();
}

export function updateSettings(next: Partial<HostSettings>) {
  if (!session.get().isHost) return;
  session.update((s) => ({ ...s, settings: { ...s.settings, ...next } }));
}

/** Random order, each game at most once. The round is shorter if fewer games are playable. */
function pickGames(count: number): GameId[] {
  return shuffle(playableGames()).slice(0, count);
}

export function startRound() {
  const s = session.get();
  if (!s.isHost || !playableGames().length) return;
  const scoresAtStart = Object.fromEntries(s.players.map((p) => [p.id, p.score]));
  patch({
    round: {
      id: Math.random().toString(36).slice(2, 7),
      gameIds: pickGames(s.settings.gamesPerRound), index: 0, introEndsAt: 0, scoresAtStart,
    },
    event: null,
  });
  enterIntro();
}

let introTimer: number | undefined;
function stopIntroTimer() {
  if (introTimer) clearInterval(introTimer);
  introTimer = undefined;
}

function enterIntro() {
  const s = session.get();
  if (!s.round) return;
  patch({
    phase: "intro",
    players: s.players.map((p) => ({ ...p, ready: false })),
    round: { ...s.round, introEndsAt: Date.now() + s.settings.readySeconds * 1000 },
  });
  stopIntroTimer();
  introTimer = window.setInterval(() => {
    const r = session.get().round;
    if (r && Date.now() >= r.introEndsAt) launchGame();
  }, 250);
  botHooks?.onIntro();
}

/** Host-only: set a player's ready flag. */
export function setReady(id: string, ready: boolean) {
  if (session.get().phase !== "intro") return;
  session.update((s) => ({ ...s, players: s.players.map((p) => (p.id === id ? { ...p, ready } : p)) }));
  maybeLaunch();
}

/** Any player: flip my own ready flag (guests ask the host). */
export function toggleReady() {
  const s = session.get();
  const m = me();
  if (!m) return;
  if (s.isHost) setReady(m.id, !m.ready);
  else {
    // Optimistic: flip locally so the button reacts instantly; the next snapshot confirms it.
    session.update((st) => ({ ...st, players: st.players.map((p) => (p.id === m.id ? { ...p, ready: !m.ready } : p)) }));
    guest?.send({ t: "ready", ready: !m.ready });
  }
}

function maybeLaunch() {
  const s = session.get();
  if (s.isHost && s.phase === "intro" && s.players.length && s.players.every((p) => p.ready)) launchGame();
}

function launchGame() {
  stopIntroTimer();
  if (session.get().phase !== "intro") return;
  patch({ phase: "playing" });
}

/** Host-only: a mini-game ended. */
export function finishGame(deltas: Record<string, number>) {
  const s = session.get();
  if (!s.isHost || s.phase !== "playing" || !s.round) return;
  const players = s.players.map((p) => ({ ...p, score: p.score + (deltas[p.id] ?? 0) }));
  const next = s.round.index + 1;
  if (next < s.round.gameIds.length) {
    patch({ players, round: { ...s.round, index: next } });
    enterIntro();
  } else {
    patch({ players, phase: "results" });
  }
}

export function backToLobby() {
  if (!session.get().isHost) return;
  stopIntroTimer();
  patch({ phase: "lobby", round: null, event: { kind: "roundDone" } });
}

export function rejoin() {
  const { code } = session.get();
  if (code) joinLobby(code);
  else goHome();
}

export function goHome() {
  patch({ phase: "home", players: [], round: null, event: null, error: null });
}

export function setInviteCode(code: string | null) {
  patch({ inviteCode: code });
}

/** DEV ONLY: simulate the host vanishing, to preview the lost screen. */
export function simulateLost() {
  goLost("dropped");
}

// Mid-round, ask before closing or reloading: nobody can rejoin until the round ends, and the
// host leaving ends it for everyone. Browsers show their own text, and only after a click/tap.
window.addEventListener("beforeunload", (e) => {
  const { phase } = session.get();
  if (phase === "intro" || phase === "playing") e.preventDefault();
});

// Closing the tab: tell the other side right away instead of waiting for a timeout.
window.addEventListener("pagehide", () => {
  host?.close();
  guest?.leave();
});
