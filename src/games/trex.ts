// T-Rex Runner: everyone runs past the same cacti on the same clock. Crash and you start over; your
// longest run counts. Rules in trexWorld.ts, drawing in trexArt.ts.
import { h, motionReduced, replay } from "../core/dom";
import { copy } from "../core/copy";
import { play } from "../core/audio";
import { GAMES } from "./registry";
import { TREX as CFG } from "./config";
import { dealRace, raceHost, raceView, type RaceMy } from "./race";
import { createScene } from "./trexArt";
import { TrexWorld, unitsAfter } from "./trexWorld";
import { pick } from "./ui";
import type { GameModule } from "./runtime";

interface My extends RaceMy {
  seed: number;
}

const STEP_MS = 1000 / 60;
/** A guest's idea of the start can be a little earlier than the host's. */
const CLOCK_SLACK_MS = 1500;
/** The counter ticks up about 10 times a second; the others only hear about every 10th. */
const REPORT_EVERY = 10;

const trex: GameModule<My, null> = {
  info: GAMES.trex,

  setup(ids) {
    const seed = Math.floor(Math.random() * 1e9);
    const { perPlayer, secret } = dealRace(ids, CFG);
    return { perPlayer: Object.fromEntries(ids.map((id) => [id, { ...perPlayer[id], seed }])), secret };
  },

  run(ctx) {
    const c = copy.trex;
    if (ctx.isHost) {
      raceHost(ctx, {
        perPoint: CFG.unitsPerPoint, winnerBonus: CFG.winnerBonus,
        maxAt: (ms) => unitsAfter(ms + CLOCK_SLACK_MS),
      });
    }

    const calm = motionReduced();
    const canvas = h("canvas", { class: "flappy-canvas" });
    const runNum = h("span", { class: "flappy-run", "aria-hidden": "true" }, "0");
    const title = h("span", { class: "flappy-note-title" });
    const hint = h("span", { class: "flappy-note-hint" });
    const note = h("div", { class: "flappy-note is-hidden" }, title, hint);
    const arena = h("div", { class: "flappy-arena trex-arena", role: "img", "aria-label": c.board }, canvas, runNum, note);

    let phase: "waiting" | "ready" | "running" | "crashed" | "over" = "waiting";
    let attempt = 0;
    let best = 0;
    let reported = 0;
    let world = new TrexWorld(ctx.my.seed);
    let shown = 0;
    let scenery = 0; // how far the view scrolled in earlier runs
    let crashedAt = 0;
    let landedAt = -1e4;

    const say = (big: string, small = "") => {
      title.textContent = big;
      hint.textContent = small;
      note.classList.remove("is-hidden");
    };
    const hush = () => note.classList.add("is-hidden");

    const race = raceView(ctx, {
      arena, copy: c, label: c.best, hint: c.hint, amount: c.units,
      onStart() {
        phase = "ready";
        say(c.tapToStart);
      },
      onEnd() {
        phase = "over";
        hush();
        report();
      },
    });
    const report = () => {
      if (best <= reported) return;
      reported = best;
      race.setScore(best);
    };

    /** A fresh course. Everyone's 2nd try has the same cacti too, and so on. */
    const restart = () => {
      scenery += world.distance;
      attempt++;
      world = new TrexWorld(ctx.my.seed + attempt);
      shown = 0;
      runNum.textContent = "0";
    };

    const press = () => {
      if (phase === "crashed" && performance.now() - crashedAt >= CFG.retryMs) {
        restart();
        phase = "ready"; // and the same tap sets off, so nobody has to tap twice
      }
      if (phase === "ready") {
        phase = "running"; // no jump yet, there's nothing to jump over
        return hush();
      }
      if (phase !== "running") return;
      if (!world.jumping) play("trex.jump");
      world.press();
    };
    const release = () => {
      if (phase === "running") world.release();
    };

    const count = () => {
      const before = best;
      shown = world.units;
      runNum.textContent = String(shown);
      if (shown <= best) return;
      best = shown;
      if (best - reported >= REPORT_EVERY) report();
      if (Math.floor(best / CFG.unitsPerPoint) === Math.floor(before / CFG.unitsPerPoint)) return;
      replay(runNum, "bump");
      play("trex.point");
      const pop = h("span", { class: "flappy-point" }, c.point);
      arena.append(pop);
      window.setTimeout(() => pop.remove(), 1100);
    };

    const crash = (now: number) => {
      phase = "crashed";
      crashedAt = now;
      report();
      if (!calm) replay(arena, "is-bonked");
      play("trex.crash");
      const run = attempt;
      ctx.later(CFG.retryMs, () => {
        if (phase === "crashed" && run === attempt) say(pick(c.crashed), c.again);
      });
    };

    arena.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      if (e.button === 0) press();
    });
    const isJumpKey = (e: KeyboardEvent) => e.code === "Space" || e.code === "ArrowUp";
    const onKey = (e: KeyboardEvent) => {
      if (!isJumpKey(e)) return;
      if (document.querySelector("dialog[open]") || (e.target as Element).closest?.("button, input, a")) return;
      e.preventDefault(); // don't scroll the page
      if (!e.repeat) press();
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (isJumpKey(e)) release();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("pointerup", release);
    window.addEventListener("pointercancel", release);
    ctx.onCleanup(() => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("pointerup", release);
      window.removeEventListener("pointercancel", release);
    });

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
    let before = { height: 0, distance: 0 };
    let raf = 0;
    const frame = (now: number) => {
      const dt = Math.min(100, Math.max(0, now - last));
      last = now;
      if (phase === "running") {
        owed += dt;
        while (owed >= STEP_MS && phase === "running") {
          owed -= STEP_MS;
          before = { height: world.height, distance: world.distance };
          const airborne = world.jumping;
          world.step();
          if (airborne && world.height === 0) landedAt = now;
          if (world.units > shown) count();
          if (world.crashed) crash(now);
        }
      }
      if (phase !== "running") {
        owed = 0;
        before = { height: world.height, distance: world.distance };
      }

      // While running, draw a moment between the last two steps.
      const part = phase === "running" ? owed / STEP_MS : 1;
      const distance = before.distance + (world.distance - before.distance) * part;
      scene.draw({
        world, distance, scenery: scenery + distance,
        dino: {
          height: before.height + (world.height - before.height) * part,
          stride: distance,
          running: phase === "running",
          dead: world.crashed,
          blink: now % 3400 < 130,
          squash: calm ? 0 : Math.max(0, 1 - (now - landedAt) / 140),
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
    const nerve = 8 + Math.random() * 22; // seconds it usually lasts
    let best = 0;
    let startedAt = 0;
    let crashesAt = 0;
    const run = () => {
      startedAt = b.hostNow();
      crashesAt = startedAt + 3500 - Math.log(1 - Math.random()) * nerve * 1000;
      tick();
    };
    const tick = () => {
      const now = b.hostNow();
      if (now >= end) return;
      const n = unitsAfter(Math.min(now, crashesAt) - startedAt);
      if (n > best) b.toHost({ k: "score", n: (best = n) });
      if (now >= crashesAt) b.later(1300, run);
      else b.later(800, tick);
    };
    b.later(b.my.startsAt - b.hostNow() + 500, run);
  },
};

export default trex;
