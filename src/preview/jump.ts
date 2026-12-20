// DEV ONLY: shortcuts straight to a screen or a game.
import { addBot } from "../bots";
import { finishGame, hostOffline, session, setReady, simulateLost, startRound, updateSettings } from "../core/session";
import { GAME_IDS, type GameId } from "../games/registry";

function randomDeltas() {
  const deltas: Record<string, number> = {};
  for (const p of session.get().players) deltas[p.id] = [0, 1, 1, 2, 3][Math.floor(Math.random() * 5)];
  return deltas;
}

/**
 * Open the app at  #preview=lobby|intro|playing|results|lost  to jump straight to a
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
