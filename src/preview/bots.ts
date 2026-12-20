// DEV TOOL. Bots are fake players that live on the host only, handy for testing with
// fewer real devices. They never join on their own; add them from the dev tools panel.
import { clock } from "../core/clock";
import {
  session, setBotHooks, addPlayer, removePlayer, setReady, finishGame, hostOffline, startRound,
  simulateLost, updateSettings, type Player,
} from "../core/session";
import { AVATAR_IDS, type AvatarId } from "../ui/avatars";
import { GAME_IDS, type GameId } from "../games/registry";

const NAMES = ["Aunt Ruthie", "Dov", "Noa the Great", "Mike from work", "Shira", "Grandpa's iPad", "Tal", "Benny"];

function makeBot(): Player {
  const s = session.get();
  const usedNames = s.players.map((p) => p.name);
  const usedAvatars = s.players.map((p) => p.avatar);
  const name = NAMES.find((n) => !usedNames.includes(n)) ?? `Bot ${s.players.length + 1}`;
  const free = AVATAR_IDS.filter((a) => !usedAvatars.includes(a));
  const pool = free.length ? free : [...AVATAR_IDS];
  const avatar: AvatarId = pool[Math.floor(Math.random() * pool.length)];
  return { id: `bot-${Math.random().toString(36).slice(2, 8)}`, name, avatar, isHost: false, isBot: true, ready: false, score: 0 };
}

export function addBot() {
  const s = session.get();
  if (!s.isHost || s.phase !== "lobby" || s.players.length >= 8) return;
  addPlayer(makeBot());
}

export function removeBot() {
  const bot = [...session.get().players].reverse().find((p) => p.isBot);
  if (bot) removePlayer(bot.id);
}

export function removeAllBots() {
  const s = session.get();
  if (s.isHost) for (const p of s.players) if (p.isBot) removePlayer(p.id);
}

export function randomDeltas() {
  const deltas: Record<string, number> = {};
  for (const p of session.get().players) deltas[p.id] = [0, 1, 1, 2, 3][Math.floor(Math.random() * 5)];
  return deltas;
}

/** Placeholder until real mini-games exist: end the current game with random points. */
export function fakeFinish() {
  finishGame(randomDeltas());
}

setBotHooks({
  onIntro() {
    for (const p of session.get().players) {
      if (p.isBot) clock.setTimeout(() => setReady(p.id, true), 1000 + Math.random() * 5000);
    }
  },
});

/**
 * DEV ONLY: open the app at  #preview=lobby|intro|playing|results|lost  to jump straight to a
 * screen, or  #preview=play-aim  (play-<any game id>) to play one game against bots.
 */
export function jumpTo(phase: string) {
  hostOffline();
  for (let i = 0; i < 4; i++) addBot();
  if (phase === "lobby") return;
  if (phase === "lost") return simulateLost();
  const only = phase.startsWith("play-") ? (phase.slice(5) as GameId) : null;
  if (only) {
    updateSettings({ gamesPerRound: 1, enabled: Object.fromEntries(GAME_IDS.map((id) => [id, id === only])) as Record<GameId, boolean> });
    phase = "playing";
  }
  startRound();
  if (phase === "intro") return;
  const readyAll = () => session.get().players.forEach((p) => setReady(p.id, true));
  readyAll();
  if (phase === "playing") return;
  while (session.get().phase === "playing") {
    finishGame(randomDeltas());
    if (session.get().phase === "intro") readyAll();
  }
}
