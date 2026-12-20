// The lobby + round state machine. Screens read `session` and call the actions below.
//
// Networking model (host-authoritative star):
// - The HOST runs this state machine for real and broadcasts a snapshot of the shared part
//   (SharedState) to every guest whenever it changes.
// - GUESTS never mutate shared state themselves. They mirror the host's snapshots and send
//   small action messages (hello / ready / leave) that the host applies.
import { chat, cleanChatText, clearChat, mayChat, receiveChat, type ChatMessage } from "./chat";
import { clock } from "./clock";
import { Store } from "./store";
import { prefs } from "./prefs";
import { shuffle } from "./random";
import { GAME_IDS, GAMES, type GameId } from "../games/registry";
import type { AvatarId } from "../ui/avatars";
import { GuestNet, HostNet, type JoinError } from "../net/peer";
import { MAX_PLAYERS, type ToGuest, type ToHost } from "../net/protocol";
import { post, type Envelope } from "../games/bus";

/** "waiting" is only ever local: connected, but the others are in the middle of a game. */
export type Phase = "home" | "lobby" | "waiting" | "intro" | "playing" | "results" | "lost";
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
  skipped: GameId[]; // dropped for lack of players; they return if the players do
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
  waiting: Player[]; // (re)joined during a mini-game; they play from the next one
  settings: HostSettings;
  round: RoundState | null;
  event: LobbyEvent | null;
  frozen: boolean; // the host stopped time for everyone (dev tool)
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
  rejoining: boolean; // lost the host, and trying to get back in
}

export const SETTINGS_LIMITS = { gamesPerRound: [1, GAME_IDS.length], readySeconds: [10, 60] } as const;

const defaultSettings = (): HostSettings => ({
  enabled: { imposter: true, dumbgpt: true, aim: true, words: true, flappy: true, clicker: true, taboo: true, trex: true, lines: true, likely: true },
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
  waiting: [],
  settings: defaultSettings(),
  round: null,
  event: null,
  frozen: false,
  inviteCode: null,
  busy: null,
  error: null,
  lostReason: null,
  rejoining: false,
});

// Before anything else hears about it. Also covers leaving or losing a frozen lobby.
session.subscribe((s) => clock.setFrozen(s.frozen));
// The chat belongs to the lobby. Losing the host keeps it, for when you get back in.
session.subscribe((s) => s.phase === "home" && clearChat());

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

// ---------- bot hooks (set by src/bots/index.ts) ----------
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
/** Players who dropped, so a reconnect gets their points back. */
const departed = new Map<string, Player>();

/** Takes a returning player's points out of `departed`, or starts a new player at zero. */
function welcome(pid: string, msg: Extract<ToHost, { t: "hello" }>): Player {
  const name = String(msg.name ?? "").slice(0, 16) || "???";
  // A reloaded tab keeps its id. Someone who closed it and used the link again doesn't, so go by name and avatar.
  const before = departed.get(pid) ?? [...departed.values()].find((p) => p.name === name && p.avatar === msg.avatar);
  if (before) departed.delete(before.id);
  const score = before?.score ?? 0;
  const { round } = session.get();
  if (round && !(pid in round.scoresAtStart)) {
    const start = before ? round.scoresAtStart[before.id] ?? score : score;
    patch({ round: { ...round, scoresAtStart: { ...round.scoresAtStart, [pid]: start } } });
  }
  return { id: pid, name, avatar: msg.avatar, isHost: false, ready: false, score };
}

function shared(s: SessionState): SharedState {
  return {
    phase: s.phase as SharedPhase,
    code: s.code,
    players: s.players,
    waiting: s.waiting,
    settings: s.settings,
    round: s.round,
    event: s.event,
    frozen: s.frozen,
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
    host.broadcast({ t: "state", state: shared(s), now: clock.now() });
  });
}
session.subscribe((s) => s.isHost && queueBroadcast());

const hostCallbacks = {
  onHello(pid: string, msg: Extract<ToHost, { t: "hello" }>) {
    const s = session.get();
    // Back before we noticed they were gone. Their screen started over, so a running game goes on without them.
    if (s.phase === "playing" && s.players.some((p) => p.id === pid)) hostCallbacks.onDrop(pid);
    const { players, waiting } = session.get();
    if ([...players, ...waiting].some((p) => p.id === pid)) {
      queueBroadcast(); // they need a fresh snapshot
      queueMicrotask(() => sendChatSoFar(pid));
      return null;
    }
    if (players.length + waiting.length >= MAX_PLAYERS) {
      // People go first: the last bot to sit down gets up again.
      const bot = [...players].reverse().find((p) => p.isBot);
      if (!bot) return "full" as const;
      removePlayer(bot.id);
    }
    const player = welcome(pid, msg);
    if (session.get().phase === "playing") patch({ waiting: [...waiting, player] });
    else addPlayer(player);
    restoreSkipped();
    queueMicrotask(() => sendChatSoFar(pid)); // after the snapshot, which has to come first
    return null;
  },
  onMessage(pid: string, msg: ToHost) {
    if (msg.t === "ready") setReady(pid, msg.ready);
    else if (!session.get().players.some((p) => p.id === pid)) return; // only waiting: no say in the game
    else if (msg.t === "chat") postChat(pid, msg.text);
    // Never trust the sender field from the wire: stamp it with the real connection's id.
    else if (msg.t === "game") post({ ...msg.data, from: pid, to: "host" });
  },
  onDrop(pid: string) {
    const { players, waiting } = session.get();
    const p = [...players, ...waiting].find((x) => x.id === pid);
    if (p) departed.set(pid, p);
    removePlayer(pid);
  },
};

/** Guest: apply a host snapshot, converting host timestamps to our clock. */
let clockOffset = 0; // host clock minus our clock (0 on the host)

/** Converts a timestamp from the host's clock to this device's clock. */
export const hostToLocal = (t: number) => t - clockOffset;
/** The current time on the host's clock. */
export const hostNow = () => clock.now() + clockOffset;

function applySnapshot(msg: Extract<ToGuest, { t: "state" }>) {
  clock.setFrozen(!!msg.state.frozen); // first: the host's time in this message has already stopped or gone on
  const offset = msg.now - clock.now();
  clockOffset = offset;
  const { state } = msg;
  const round = state.round ? { ...state.round, introEndsAt: state.round.introEndsAt - offset } : null;
  const waiting = state.waiting.some((p) => p.id === session.get().selfId);
  patch({ ...state, round, isHost: false, phase: waiting ? "waiting" : state.phase });
}

const guestCallbacks = {
  onMessage(msg: ToGuest) {
    if (msg.t === "state") applySnapshot(msg);
    else if (msg.t === "game") post(msg.data);
    else if (msg.t === "chat") receiveChat(msg.msg, msg.old);
    else if (msg.t === "closed") goLost("closed");
  },
  onLost() {
    goLost("dropped");
    void rejoin();
  },
};

function goLost(reason: LostReason) {
  guest?.close();
  guest = null;
  patch({ phase: "lost", lostReason: reason, round: null, busy: null, frozen: false });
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

/** Any player: say something in the lobby chat. It shows up once the host has passed it on. */
export function sendChat(raw: string) {
  const text = cleanChatText(raw);
  if (!text) return;
  const s = session.get();
  if (s.isHost) postChat(s.selfId, text);
  else guest?.send({ t: "chat", text });
}

/** Host: numbers a message and sends it to everyone, its writer included, so all see the same order. */
function postChat(from: string, raw: unknown) {
  const text = cleanChatText(raw);
  const p = session.get().players.find((x) => x.id === from);
  if (!p || !text || !mayChat(from)) return;
  const msg: ChatMessage = { n: (chat.get().messages.at(-1)?.n ?? 0) + 1, from, name: p.name, avatar: p.avatar, text };
  receiveChat(msg);
  host?.broadcast({ t: "chat", msg });
}

/** One by one: all of them together could be over PeerJS's 16 KB limit. */
function sendChatSoFar(pid: string) {
  for (const msg of chat.get().messages) host?.send(pid, { t: "chat", msg, old: true });
}

function enterLobbyAsHost(code: string, offline = false) {
  clockOffset = 0;
  const me = selfPlayer(true);
  departed.clear();
  patch({
    phase: "lobby", code, selfId: me.id, isHost: true, players: [me], waiting: [], settings: defaultSettings(),
    round: null, event: null, frozen: false, inviteCode: null, busy: null, error: null, lostReason: null,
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

let joinAttempt = 0; // so that going home cancels an attempt in flight

export async function joinLobby(code: string) {
  if (session.get().busy) return;
  const attempt = ++joinAttempt;
  patch({ busy: "join", error: null });
  const me = selfPlayer(false);
  try {
    const { net, first } = await GuestNet.connect(
      code, { t: "hello", pid: me.id, name: me.name, avatar: me.avatar }, guestCallbacks
    );
    if (attempt !== joinAttempt) return net.leave();
    guest = net;
    sessionStorage.setItem("gri.lastLobby", JSON.stringify({ code, role: "guest" }));
    patch({ selfId: me.id, inviteCode: null, busy: null, error: null, lostReason: null, rejoining: false });
    applySnapshot(first);
  } catch (e) {
    if (attempt !== joinAttempt) return;
    const err = (e as JoinError) in JOIN_ERRORS ? JOIN_ERRORS[e as JoinError] : JOIN_ERRORS.network;
    patch({ busy: null, error: err });
  }
}

export function leaveLobby() {
  stopIntroTimer();
  host?.close();
  host = null;
  guest?.leave();
  guest = null;
  sessionStorage.removeItem("gri.lastLobby");
  patch({ phase: "home", code: "", players: [], waiting: [], round: null, event: null, isHost: false, busy: null, frozen: false });
}

/** Host-only: add a player (a guest who said hello, or a bot). */
export function addPlayer(player: Player) {
  session.update((s) => ({ ...s, players: [...s.players, player], event: { kind: "joined", name: player.name } }));
}

export function removePlayer(id: string) {
  const s = session.get();
  const gone = [...s.players, ...s.waiting].find((p) => p.id === id);
  if (!gone) return;
  const rest = (list: Player[]) => list.filter((p) => p.id !== id);
  patch({ players: rest(s.players), waiting: rest(s.waiting), event: { kind: "left", name: gone.name } });
  if (s.phase === "intro" || s.phase === "playing") skipUnplayable(gone.name);
  if (s.phase === "intro") maybeLaunch();
}

/** Someone left mid-round: drop the games still to come that need more players than we have. */
function skipUnplayable(leaver: string) {
  const { round, phase, players, waiting } = session.get();
  if (!round) return;
  const from = phase === "intro" ? round.index : round.index + 1; // a game in progress plays on
  const ahead = round.gameIds.slice(from);
  const keep = ahead.filter((id) => players.length + waiting.length >= GAMES[id].minPlayers);
  if (keep.length === ahead.length) return;

  const event: LobbyEvent = { kind: "skipped", name: leaver, games: ahead.filter((id) => !keep.includes(id)) };
  const nextRound = {
    ...round, gameIds: [...round.gameIds.slice(0, from), ...keep], skipped: [...round.skipped, ...event.games],
  };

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

/** Someone (re)joined mid-round: games dropped for lack of players go back to the end of the round. */
function restoreSkipped() {
  const { round, phase, players, waiting } = session.get();
  if (!round || (phase !== "intro" && phase !== "playing")) return;
  const back = round.skipped.filter((id) => players.length + waiting.length >= GAMES[id].minPlayers);
  if (!back.length) return;
  patch({
    round: { ...round, gameIds: [...round.gameIds, ...back], skipped: round.skipped.filter((id) => !back.includes(id)) },
  });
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
      gameIds: pickGames(s.settings.gamesPerRound), skipped: [], index: 0, introEndsAt: 0, scoresAtStart,
    },
    event: null,
  });
  enterIntro();
}

let introTimer: number | undefined;
function stopIntroTimer() {
  if (introTimer) clock.clearInterval(introTimer);
  introTimer = undefined;
}

function enterIntro() {
  const s = session.get();
  if (!s.round) return;
  patch({
    phase: "intro",
    players: s.players.map((p) => ({ ...p, ready: false })),
    round: { ...s.round, introEndsAt: clock.now() + s.settings.readySeconds * 1000 },
  });
  stopIntroTimer();
  introTimer = clock.setInterval(() => {
    const r = session.get().round;
    if (r && clock.now() >= r.introEndsAt) launchGame();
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
  // Whoever was waiting is in from here on.
  const players = [...s.players.map((p) => ({ ...p, score: p.score + (deltas[p.id] ?? 0) })), ...s.waiting];
  const next = s.round.index + 1;
  if (next < s.round.gameIds.length) {
    patch({ players, waiting: [], round: { ...s.round, index: next } });
    enterIntro();
  } else {
    patch({ players, waiting: [], phase: "results" });
  }
}

export function backToLobby() {
  if (!session.get().isHost) return;
  stopIntroTimer();
  patch({ phase: "lobby", round: null, event: { kind: "roundDone" } });
}

const REJOIN_FOR_MS = 60_000;
const REJOIN_PAUSE_MS = 2500;

/** Keeps trying for a minute. The host may be the one who's away, sending someone the code for example. */
export async function rejoin() {
  const { code, rejoining } = session.get();
  if (rejoining) return;
  if (!code) return goHome();
  patch({ rejoining: true, error: null });
  const giveUpAt = Date.now() + REJOIN_FOR_MS;
  while (session.get().rejoining) {
    await joinLobby(code);
    if (!session.get().rejoining) return; // back in, or went home
    if (session.get().error === JOIN_ERRORS.full || Date.now() > giveUpAt) break;
    await new Promise((r) => window.setTimeout(r, REJOIN_PAUSE_MS));
  }
  patch({ rejoining: false });
}

export function goHome() {
  joinAttempt++;
  patch({ phase: "home", busy: null, rejoining: false, waiting: [], players: [], round: null, event: null, error: null, frozen: false });
}

export function setInviteCode(code: string | null) {
  patch({ inviteCode: code });
}

/** Dev tool, host only: stops time on every device, or lets it go on. */
export function setFrozen(frozen: boolean) {
  if (session.get().isHost) patch({ frozen });
}

/** Dev tool: the host vanishes. Really closes the lobby, so real guests aren't left in a dead one. */
export function simulateLost() {
  stopIntroTimer();
  host?.close();
  host = null;
  goLost("dropped");
}

// Mid-round, ask before closing or reloading: you only get back in at the next mini-game, and the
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
