// Bots in the games of speed and reflexes. Average people on a phone: some better than others, all of them
// having good and bad moments.
import { AIM, CLICKER, TREX } from "../games/config";
import type { BotCtx } from "../games/runtime";
import type { RaceMy } from "../games/race";
import { STEP_MS } from "../games/arcade";
import { WORLD } from "../games/flappyWorld";
import { TrexWorld, type Press } from "../games/trexWorld";
import { between, chance, mindOf, wobble, type Mind } from "./mind";

/** Their usual level, a bit up or down today. */
const form = (m: Mind) => Math.max(0, Math.min(1, m.skill * 0.7 + Math.random() * 0.3 + wobble() * 0.08));

// ---------------------------------------------------------------- Aim

/** When they hit each target, in ms after the start. */
export function aimHits(m: Mind): number[] {
  const usual = 1080 - form(m) * 420;
  const hits: number[] = [];
  let at = between(250, 600);
  for (;;) {
    at += Math.max(330, usual + wobble() * 150);
    if (chance(0.09)) at += between(300, 900); // missed it, or looked at the wrong corner
    if (at >= AIM.durationSeconds * 1000) return hits;
    hits.push(at);
  }
}

export function aimBot(b: BotCtx<RaceMy>) {
  const start = b.my.startsAt - b.hostNow();
  aimHits(mindOf(b.id)).forEach((at, i) => b.later(start + at, () => b.toHost({ k: "score", n: i + 1 })));
}

// ---------------------------------------------------------------- Flappy Bird

const GAP_MS = (WORLD.spacing / WORLD.speed) * STEP_MS;
const FIRST_GAP_MS = ((WORLD.firstPipe + WORLD.pipeWidth + WORLD.birdRadius) / WORLD.speed) * STEP_MS;

/** Their runs within the time: how many gaps, and when each one was passed. */
export function flappyRuns(m: Mind, durationMs: number): number[][] {
  const skill = form(m);
  const runs: number[][] = [];
  let at = between(300, 900);
  while (at < durationMs) {
    const run: number[] = [];
    const practice = Math.min(0.05, runs.length * 0.012);
    at += FIRST_GAP_MS;
    for (;;) {
      // The gaps shrink for the first ten, and a personal best makes anyone nervous.
      const risk = 0.23 - skill * 0.11 - practice + Math.min(10, run.length) * 0.004;
      if (at >= durationMs) break;
      if (chance(risk)) {
        at += between(0, 400);
        break;
      }
      run.push(at);
      at += GAP_MS;
    }
    runs.push(run);
    at += between(900, 2300); // sigh, then tap
  }
  return runs;
}

export function flappyBot(b: BotCtx<RaceMy>) {
  const start = b.my.startsAt - b.hostNow();
  let best = 0;
  for (const run of flappyRuns(mindOf(b.id), b.my.durationMs)) {
    run.forEach((at, i) => b.later(start + at, () => i + 1 > best && b.toHost({ k: "score", n: (best = i + 1) })));
  }
}

// ---------------------------------------------------------------- T-Rex Runner

/** Plays the real course with human timing: presses come a bit early or late, worse when it's fast. */
export function trexRun(m: Mind, seed: number, lastStep: number) {
  const off = 5.9 - form(m) * 2; // in steps of 17 ms
  const world = new TrexWorld(seed);
  const presses: Press[] = [];
  let steps = 0;
  let planned = -1;
  let pressAt = -1;
  for (; steps < lastStep && !world.crashed; steps++) {
    const cactus = world.cacti.find((k) => k.x + k.width > world.distance);
    if (cactus && cactus.index !== planned) {
      const middle = cactus.x + cactus.width / 2 - world.distance - 22;
      const ideal = middle / world.speed - 17.5;
      if (ideal < 14) {
        planned = cactus.index;
        pressAt = steps + Math.max(0, Math.round(ideal + wobble() * off * (world.speed / 8)));
        if (chance(0.006)) pressAt = -1; // blinked
      }
    }
    if (steps === pressAt) {
      presses.push([steps, 1]);
      world.press();
    }
    world.step();
  }
  return { steps, presses, units: world.units };
}

export function trexBot(b: BotCtx<RaceMy & { seed: number }>, sendMs: number) {
  const { seed, startsAt, durationMs } = b.my;
  const { steps, presses } = trexRun(mindOf(b.id), seed, Math.floor(durationMs / STEP_MS));
  // It ran the whole course ahead of time; now send it in pieces like a person would.
  let sent = 0;
  const tick = () => {
    const to = Math.min(steps, Math.max(0, Math.floor((b.hostNow() - startsAt) / STEP_MS)));
    // A press on the very last step belongs to the next piece.
    b.toHost({ k: "run", to, presses: presses.filter(([at]) => at >= sent && at < to) });
    sent = to;
    if (to < steps) b.later(sendMs, tick);
  };
  b.later(startsAt - b.hostNow() + sendMs, tick);
}

export const trexLastStep = Math.floor((TREX.durationSeconds * 1000) / STEP_MS);

// ---------------------------------------------------------------- Clicker Race

/** Clicks per second at this point of the race, 0 to 1. */
export function clickPace(m: Mind) {
  const usual = 5 + form(m) * 2;
  const stamina = between(0.6, 1);
  const phase = Math.random() * 6;
  return (part: number) => {
    const sprint = part < 0.15 ? 0.7 : part > 0.82 ? 0.9 : 0;
    const tired = part > 0.35 && part <= 0.82 ? (1 - stamina) * 2.2 * (part - 0.35) : 0;
    return Math.min(CLICKER.maxClicksPerSecond, Math.max(2, usual + sprint - tired + Math.sin(part * 14 + phase) * 0.45 + wobble() * 0.35));
  };
}
