// Flappy Bird: everyone flies their own bird through the same gaps on the same clock. Crash and
// you start over; your best run counts. Rules in flappyWorld.ts, drawing in flappyArt.ts.
import { h, motionReduced, replay } from "../core/dom";
import { copy } from "../core/copy";
import { play } from "../core/audio";
import { GAMES } from "./registry";
import { FLAPPY as CFG } from "./config";
import { dealRace, raceHost, raceView, type RaceMy } from "./race";
import { createScene } from "./flappyArt";
import { FlappyWorld, mostGapsAfter, WORLD } from "./flappyWorld";
import { pick } from "./ui";
import type { GameModule } from "./runtime";

interface My extends RaceMy {
  seed: number;
}

const STEP_MS = 1000 / 60;
/** A guest's idea of the start can be a little earlier than the host's. */
const CLOCK_SLACK_MS = 1500;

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

    const calm = motionReduced();
    const canvas = h("canvas", { class: "flappy-canvas" });
    const runNum = h("span", { class: "flappy-run", "aria-hidden": "true" }, "0");
    const title = h("span", { class: "flappy-note-title" });
    const hint = h("span", { class: "flappy-note-hint" });
    const note = h("div", { class: "flappy-note is-hidden" }, title, hint);
    const arena = h("div", { class: "flappy-arena", role: "img", "aria-label": c.board }, canvas, runNum, note);

    let phase: "waiting" | "ready" | "flying" | "crashed" | "over" = "waiting";
    let attempt = 0;
    let best = 0;
    let world = new FlappyWorld(ctx.my.seed);
    let shownScore = 0;
    let scenery = 0; // how far the room scrolled in earlier runs
    let flappedAt = -1e4;
    let crashedAt = 0;
    let angle = 0;

    const say = (big: string, small = "") => {
      title.textContent = big;
      hint.textContent = small;
      note.classList.remove("is-hidden");
    };
    const hush = () => note.classList.add("is-hidden");

    const race = raceView(ctx, {
      arena, copy: c, label: c.best, hint: c.hint, amount: c.gaps,
      onStart() {
        phase = "ready";
        say(c.tapToStart);
      },
      onEnd() {
        phase = "over";
        hush();
      },
    });

    /** A fresh course. Everyone's 2nd try has the same gaps too, and so on. */
    const restart = () => {
      scenery += world.distance;
      attempt++;
      world = new FlappyWorld(ctx.my.seed + attempt);
      shownScore = 0;
      angle = 0;
      runNum.textContent = "0";
    };

    const press = () => {
      const now = performance.now();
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
      runNum.textContent = String(shownScore);
      replay(runNum, "bump");
      play("flappy.point");
      if (shownScore <= best) return;
      best = shownScore;
      race.setScore(best);
      if (best % CFG.gapsPerPoint === 0) {
        const pop = h("span", { class: "flappy-point" }, c.point);
        arena.append(pop);
        window.setTimeout(() => pop.remove(), 1100);
      }
    };

    const crash = (now: number) => {
      phase = "crashed";
      crashedAt = now;
      scene.burst(world.y);
      if (!calm) replay(arena, "is-bonked");
      play("flappy.crash");
      const run = attempt;
      ctx.later(CFG.retryMs, () => {
        if (phase === "crashed" && run === attempt) say(pick(c.crashed), c.again);
      });
    };

    arena.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      if (e.button === 0) press();
    });
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== "Space" && e.code !== "ArrowUp") return;
      if (document.querySelector("dialog[open]") || (e.target as Element).closest?.("button, input, a")) return;
      e.preventDefault(); // don't scroll the page
      if (!e.repeat) press();
    };
    window.addEventListener("keydown", onKey);
    ctx.onCleanup(() => window.removeEventListener("keydown", onKey));

    // ---- loop: fixed 1/60s steps, drawn smoothly in between
    const scene = createScene(canvas, calm);
    const resizer = new ResizeObserver(() => {
      scene.resize();
      // On a phone held sideways it starts below the fold, and you can't scroll by dragging it.
      arena.scrollIntoView({ block: "nearest" });
    });
    resizer.observe(canvas);
    scene.resize();
    let last = performance.now();
    let owed = 0;
    let before = { y: world.y, distance: world.distance };
    let raf = 0;
    const frame = (now: number) => {
      const dt = Math.min(100, Math.max(0, now - last));
      last = now;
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

      const part = owed / STEP_MS;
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
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    const stop = () => {
      cancelAnimationFrame(raf);
      resizer.disconnect();
    };
    ctx.onCleanup(stop);
    ctx.on("result", stop);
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
