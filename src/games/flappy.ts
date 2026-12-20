// Flappy Bird: everyone flies their own bird through the same gaps on the same clock. Crash and
// you start over; your best run counts. Rules in flappyWorld.ts, drawing in flappyArt.ts.
import { clock } from "../core/clock";
import { replay } from "../core/dom";
import { copy } from "../core/copy";
import { play } from "../core/audio";
import { GAMES } from "./registry";
import { FLAPPY as CFG } from "./config";
import { dealRace, raceHost, raceView, type RaceMy } from "./race";
import { arcade, STEP_MS } from "./arcade";
import { createScene } from "./flappyArt";
import { FlappyWorld, mostGapsAfter, WORLD } from "./flappyWorld";
import { pick } from "./ui";
import type { GameModule, Life } from "./runtime";

interface My extends RaceMy {
  seed: number;
}

/** A guest's idea of the start can be a little earlier than the host's. */
const CLOCK_SLACK_MS = 1500;

interface FlightOptions {
  seed: number;
  onScore(score: number): void;
  onCrash?(score: number): void;
  /** Small text under the crash message. */
  again?(): string;
}

/** The bird and its room: fly, crash, tap to go again. Nothing happens before `begin`. Also used by Idle Games. */
export function flappyFlight(life: Life, o: FlightOptions) {
  const c = copy.flappy;
  let phase: "waiting" | "ready" | "flying" | "crashed" | "over" = "waiting";
  let attempt = 0;
  let world = new FlappyWorld(o.seed);
  let shownScore = 0;
  let scenery = 0; // how far the room scrolled in earlier runs
  let flappedAt = -1e4;
  let crashedAt = 0;
  let angle = 0;
  let owed = 0;
  let before = { y: world.y, distance: world.distance };

  /** A fresh course. In a round, everyone's 2nd try has the same gaps too, and so on. */
  const restart = () => {
    scenery += world.distance;
    attempt++;
    world = new FlappyWorld(o.seed + attempt);
    shownScore = 0;
    angle = 0;
    counter.textContent = "0";
  };

  const press = () => {
    const now = clock.perf();
    if (phase === "crashed" && now - crashedAt >= CFG.retryMs) {
      restart();
      phase = "ready"; // and the same tap takes off, so nobody has to tap twice
    }
    if (phase === "ready") {
      phase = "flying";
      hush();
    }
    if (phase !== "flying") return;
    world.flap();
    flappedAt = now;
    play("flappy.flap");
  };

  const scored = () => {
    shownScore = world.score;
    counter.textContent = String(shownScore);
    replay(counter, "bump");
    o.onScore(shownScore);
  };

  const crash = (now: number) => {
    phase = "crashed";
    crashedAt = now;
    scene.burst(world.y);
    if (!calm) replay(arena, "is-bonked");
    play("flappy.crash");
    o.onCrash?.(world.score);
    const run = attempt;
    life.later(CFG.retryMs, () => {
      if (phase === "crashed" && run === attempt) say(pick(c.crashed), o.again?.() ?? c.again);
    });
  };

  const onFrame = (dt: number, now: number) => {
    if (phase === "flying" || phase === "crashed") {
      owed += dt;
      while (owed >= STEP_MS) {
        owed -= STEP_MS;
        before = { y: world.y, distance: world.distance };
        world.step();
        if (world.score > shownScore) scored();
        if (world.crashed && phase === "flying") crash(now);
      }
    } else {
      owed = 0;
      before = { y: world.y, distance: world.distance };
    }
    world.extend(world.distance + scene.visible());

    const part = owed / STEP_MS; // draw a moment between the last two steps
    const distance = before.distance + (world.distance - before.distance) * part;
    const waiting = phase === "ready" || phase === "waiting";
    if (waiting && now - flappedAt > 620) flappedAt = now; // idle wingbeats
    const hover = waiting && !calm ? Math.sin(now / 260) * 5 : 0;
    // Nose up after a flap, then gently over into a dive as the fall speeds up.
    let lean = Math.min(0.7, (world.velocity - 2.5) * 0.16);
    if (world.velocity < 0) lean = -0.36;
    if (waiting) lean = 0;
    if (world.crashed) lean = world.landed ? 0.35 : 1.1;
    if (phase !== "over") angle += (lean - angle) * (1 - Math.exp(-dt / (lean < angle ? 45 : 110)));
    scene.draw({
      world, distance, now, scenery: scenery + distance,
      bird: {
        y: before.y + (world.y - before.y) * part + hover,
        angle, sinceFlap: now - flappedAt, diving: !waiting && world.velocity > 3.5, dead: world.crashed,
      },
    });
  };

  const { arena, counter, scene, calm, stop, say, hush, pop } = arcade(life, { label: c.board, createScene, onPress: press, onFrame });
  return {
    arena, stop, pop,
    begin() {
      phase = "ready";
      say(c.tapToStart);
    },
    end() {
      phase = "over";
      hush();
    },
  };
}

const flappy: GameModule<My, null> = {
  info: GAMES.flappy,

  setup(ids) {
    const seed = Math.floor(Math.random() * 1e9);
    const { perPlayer, secret } = dealRace(ids, CFG);
    return { perPlayer: Object.fromEntries(ids.map((id) => [id, { ...perPlayer[id], seed }])), secret };
  },

  run(ctx) {
    const c = copy.flappy;
    if (ctx.isHost) {
      raceHost(ctx, {
        perPoint: CFG.gapsPerPoint, winnerBonus: CFG.winnerBonus,
        maxAt: (ms) => mostGapsAfter(ms + CLOCK_SLACK_MS),
      });
    }

    let best = 0;
    const flight = flappyFlight(ctx, {
      seed: ctx.my.seed,
      onScore(score) {
        if (score <= best) return;
        best = score;
        race.setScore(best);
        if (best % CFG.gapsPerPoint !== 0) return;
        flight.pop(c.point);
        play("flappy.point");
      },
    });
    const race = raceView(ctx, {
      arena: flight.arena, copy: c, label: c.best, hint: c.hint, amount: c.gaps,
      onStart: flight.begin,
      onEnd: flight.end,
    });
    ctx.on("result", flight.stop);
  },

  bot(b) {
    const end = b.my.startsAt + b.my.durationMs;
    const nerve = 0.75 + Math.random() * 0.2; // chance of making it through each gap
    const gapMs = (WORLD.spacing / WORLD.speed) * STEP_MS;
    const firstGapMs = ((WORLD.firstPipe + WORLD.pipeWidth + WORLD.birdRadius) / WORLD.speed) * STEP_MS;
    let run = 0;
    let best = 0;
    const gap = () => {
      if (b.hostNow() >= end) return;
      if (Math.random() < nerve) {
        run++;
        if (run > best) b.toHost({ k: "score", n: (best = run) });
        b.later(gapMs, gap);
      } else {
        run = 0;
        b.later(1200 + firstGapMs, gap);
      }
    };
    b.later(b.my.startsAt - b.hostNow() + 400 + firstGapMs, gap);
  },
};

export default flappy;
