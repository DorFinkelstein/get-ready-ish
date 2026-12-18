// T-Rex Runner: everyone sets off at once past the same cacti, with one life each. Crash and you watch
// the others, until everyone's down or the clock runs out. Rules in trexWorld.ts, drawing in trexArt.ts.
//
// Players only send their button presses. The host replays them to get the score, and passes them on so
// that anyone can be watched.
import { h, motionReduced, replay } from "../core/dom";
import { copy } from "../core/copy";
import { play } from "../core/audio";
import { avatarBadge } from "../ui/parts";
import { GAMES } from "./registry";
import { TREX as CFG } from "./config";
import { dealRace, raceHost, raceView, type RaceMy } from "./race";
import { createScene } from "./trexArt";
import { Playback, TrexWorld, unitsAfter, type Press } from "./trexWorld";
import { pick } from "./ui";
import type { GameCtx, GameModule } from "./runtime";

interface My extends RaceMy {
  seed: number;
}
/** What we know of someone's run so far. */
interface Run {
  to: number; // steps
  presses: Press[];
  out: boolean;
}
/** A piece of someone's run, as the host passes it on. */
type Piece = [to: number, presses: Press[], out: boolean];

const STEP_MS = 1000 / 60;
const SEND_MS = 200;
/** A guest's idea of the start can be a little earlier than the host's. */
const SLACK_STEPS = 90;
/** Watch this far behind what we know, so the picture doesn't wait for the next piece. */
const WATCH_BEHIND = 28;
/** The counter ticks up about 10 times a second; the big number on the left follows every 10th. */
const REPORT_EVERY = 10;

const stepsIn = (ms: number) => Math.floor(ms / STEP_MS);
const newRun = (): Run => ({ to: 0, presses: [], out: false });

/** The presses in a message, or null if anything about them is off. */
function checkPresses(raw: unknown, from: number, to: number): Press[] | null {
  if (!Array.isArray(raw) || raw.length > 100) return null;
  let last = from;
  for (const p of raw) {
    if (!Array.isArray(p) || !Number.isInteger(p[0]) || p[0] < last || p[0] > to || (p[1] !== 0 && p[1] !== 1)) return null;
    last = p[0];
  }
  return raw.map(([step, down]) => [step, down]);
}

function runHost(ctx: GameCtx<My, null>) {
  const { startsAt, durationMs, seed } = ctx.my;
  const lastStep = stepsIn(durationMs);
  const runs = new Map(ctx.players.map((p) => {
    const run = newRun();
    return [p.id, { run, playback: new Playback(seed, run.presses) }];
  }));
  const news = new Map<string, Piece>();
  let ending = false;

  const tell = (id: string, presses: Press[]) => {
    const { run } = runs.get(id)!;
    news.set(id, [run.to, [...(news.get(id)?.[1] ?? []), ...presses], run.out]);
  };
  const race = raceHost(ctx, {
    perPoint: CFG.unitsPerPoint, winnerBonus: CFG.winnerBonus, countedByHost: true,
    beforeResults() {
      // Whoever was still running when the clock ran out gets the same score, not whose last message was newest.
      for (const [id, { run }] of runs) {
        if (!run.out && run.to >= lastStep - 60) race.report(id, unitsAfter(durationMs));
      }
    },
  });

  ctx.on("run", (p, from) => {
    const r = runs.get(from);
    const to = Number(p.to);
    if (!r || r.run.out || !Number.isInteger(to) || to < r.run.to) return;
    if (to > Math.min(lastStep, stepsIn(Date.now() - startsAt) + SLACK_STEPS)) return;
    const presses = checkPresses(p.presses, r.run.to, to);
    if (!presses) return;
    r.run.presses.push(...presses);
    r.run.to = to;
    r.playback.advance(to);
    r.run.out = r.playback.world.crashed;
    race.report(from, r.playback.world.units);
    tell(from, presses);
  });

  ctx.every(SEND_MS, () => {
    const here = ctx.alive();
    for (const [id, { run }] of runs) {
      if (run.out || here.includes(id)) continue;
      run.out = true; // left the game
      tell(id, []);
    }
    if (news.size) ctx.broadcast({ k: "runs", r: Object.fromEntries(news) });
    news.clear();
    if (ending || [...runs.values()].some((r) => !r.run.out)) return;
    ending = true;
    ctx.later(CFG.lastCrashMs, race.finish);
  });
}

const trex: GameModule<My, null> = {
  info: GAMES.trex,

  setup(ids) {
    const seed = Math.floor(Math.random() * 1e9);
    const { perPlayer, secret } = dealRace(ids, CFG);
    return { perPlayer: Object.fromEntries(ids.map((id) => [id, { ...perPlayer[id], seed }])), secret };
  },

  run(ctx) {
    const c = copy.trex;
    const { seed, durationMs } = ctx.my;
    const lastStep = stepsIn(durationMs);
    if (ctx.isHost) runHost(ctx);

    const calm = motionReduced();
    const canvas = h("canvas", { class: "flappy-canvas" });
    const runNum = h("span", { class: "flappy-run", "aria-hidden": "true" }, "0");
    const title = h("span", { class: "flappy-note-title" });
    const hint = h("span", { class: "flappy-note-hint" });
    const note = h("div", { class: "flappy-note is-hidden" }, title, hint);
    const tag = h("div", { class: "trex-watch is-hidden", "aria-live": "polite" });
    const arena = h("div", { class: "flappy-arena trex-arena", role: "img", "aria-label": c.board }, canvas, runNum, note);

    let phase: "waiting" | "running" | "crashed" | "watching" | "over" = "waiting";
    const world = new TrexWorld(seed);
    let steps = 0;
    let unsent: Press[] = [];
    let mine = 0;
    let shownMine = 0;

    const runs = new Map(ctx.players.map((p) => [p.id, newRun()]));
    let watched: string | null = null;
    let playback: Playback | null = null;
    let watchedStep = 0; // a fraction, unlike playback.steps
    let switchableAt = 0;
    let leaving = false; // this one crashed, about to switch to someone else

    /** What's on screen: my own run or the one I'm watching. */
    let shown = world;
    let before = { height: 0, distance: 0 };
    let landedAt = -1e4;
    const remember = () => (before = { height: shown.height, distance: shown.distance });

    const say = (big: string, small = "") => {
      title.textContent = big;
      hint.textContent = small;
      note.classList.remove("is-hidden");
    };
    const hush = () => note.classList.add("is-hidden");

    const race = raceView(ctx, {
      arena, copy: c, label: c.mine, hint: c.hint, amount: c.units, countedByHost: true,
      rowClass: (id) => `${runs.get(id)?.out ? "is-out" : ""} ${id === watched ? "is-watched" : ""}`,
      onStart() {
        phase = "running";
      },
      onEnd() {
        if (phase === "running") send();
        phase = "over";
        hush();
        tag.classList.add("is-hidden");
        showMine();
      },
    });
    arena.after(tag);
    const showMine = () => {
      if (mine <= shownMine) return;
      shownMine = mine;
      race.setScore(mine);
    };

    // ---- my run
    const send = () => {
      ctx.toHost({ k: "run", to: steps, presses: unsent });
      unsent = [];
    };
    ctx.every(SEND_MS, () => {
      if (phase === "running") send();
    });

    const count = () => {
      const was = mine;
      mine = world.units;
      runNum.textContent = String(mine);
      if (mine - shownMine >= REPORT_EVERY) showMine();
      if (Math.floor(mine / CFG.unitsPerPoint) === Math.floor(was / CFG.unitsPerPoint)) return;
      replay(runNum, "bump");
      play("trex.point");
      const pop = h("span", { class: "flappy-point" }, c.point);
      arena.append(pop);
      window.setTimeout(() => pop.remove(), 1100);
    };

    const bonk = () => {
      if (!calm) replay(arena, "is-bonked");
      play("trex.crash");
    };

    const crash = () => {
      phase = "crashed";
      send();
      runs.get(ctx.selfId)!.out = true;
      showMine();
      race.refresh();
      bonk();
      say(pick(c.crashed), stillRunning().length ? c.othersStill : c.allOut);
      ctx.later(CFG.watchAfterMs, () => {
        if (phase === "crashed") watchNext();
      });
    };

    // ---- watching the others
    const stillRunning = () => ctx.players.map((p) => p.id).filter((id) => id !== ctx.selfId && !runs.get(id)!.out);

    /** Switches to the next person still running, if there is one. */
    const watchNext = () => {
      const left = stillRunning();
      if (!left.length) return say(c.allOut);
      const ids = ctx.players.map((p) => p.id);
      const from = watched ? ids.indexOf(watched) : -1;
      const next = [...ids.slice(from + 1), ...ids.slice(0, from + 1)].find((id) => left.includes(id))!;
      if (next === watched) return;
      watched = next;
      const run = runs.get(next)!;
      playback = new Playback(seed, run.presses);
      playback.advance(run.to - WATCH_BEHIND);
      watchedStep = playback.steps;
      shown = playback.world;
      remember();
      leaving = false;
      switchableAt = performance.now() + 500;
      phase = "watching";
      hush();
      showTag();
      race.refresh();
    };

    const showTag = () => {
      const p = watched ? ctx.player(watched) : undefined;
      tag.replaceChildren(
        ...(p ? [avatarBadge(p, "sm")] : []),
        h("span", { class: "trex-watch-text" },
          h("span", { class: "trex-watch-name" }, c.watching(p?.name ?? "???")),
          stillRunning().length > 1 ? h("span", { class: "trex-watch-hint" }, c.tapToSwitch) : null)
      );
      tag.classList.remove("is-hidden");
    };

    ctx.on("runs", (p) => {
      let someoneOut = false;
      for (const [id, [to, presses, out]] of Object.entries(p.r as Record<string, Piece>)) {
        const run = runs.get(id);
        if (!run || id === ctx.selfId) continue;
        run.presses.push(...presses);
        run.to = to;
        someoneOut ||= out && !run.out;
        run.out = out;
      }
      if (!someoneOut) return;
      race.refresh();
      if (phase === "watching") showTag();
    });

    const watch = (dt: number, now: number) => {
      const run = runs.get(watched!)!;
      // Keep a steady distance behind the latest news: catch up gently when far behind, slow down when close.
      const goal = run.out ? run.to : run.to - WATCH_BEHIND;
      const pace = watchedStep < goal - 25 ? 1.5 : watchedStep > goal + 10 ? 0.85 : 1;
      watchedStep = Math.min(run.to, watchedStep + (dt / STEP_MS) * pace);
      const airborne = shown.jumping;
      const wasFine = !shown.crashed;
      playback!.advance(Math.floor(watchedStep), remember);
      if (airborne && !shown.jumping) landedAt = now;
      runNum.textContent = String(shown.units);
      if (shown.crashed && wasFine) bonk();
      if (leaving || !run.out || (!shown.crashed && watchedStep < run.to)) return;
      leaving = true;
      const gone = watched;
      ctx.later(1200, () => {
        if (phase === "watching" && watched === gone) watchNext();
      });
    };

    // ---- input
    const press = () => {
      if (phase === "watching" && performance.now() >= switchableAt) watchNext();
      if (phase !== "running") return;
      if (!world.jumping) play("trex.jump");
      unsent.push([steps, 1]);
      world.press();
    };
    const release = () => {
      if (phase !== "running") return;
      unsent.push([steps, 0]);
      world.release();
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
    let raf = 0;
    const frame = (now: number) => {
      const dt = Math.min(100, Math.max(0, now - last));
      last = now;
      let part = 1; // draw a moment between the last two steps
      if (phase === "running") {
        owed += dt;
        while (owed >= STEP_MS && phase === "running" && steps < lastStep) {
          owed -= STEP_MS;
          remember();
          const airborne = world.jumping;
          world.step();
          steps++;
          if (airborne && !world.jumping) landedAt = now;
          if (world.units > mine) count();
          if (world.crashed) crash();
        }
        if (phase === "running" && steps < lastStep) part = owed / STEP_MS;
      } else if (phase === "watching") {
        watch(dt, now);
        if (!shown.crashed) part = watchedStep - Math.floor(watchedStep);
      }

      const distance = before.distance + (shown.distance - before.distance) * part;
      scene.draw({
        world: shown, distance, scenery: distance,
        dino: {
          height: before.height + (shown.height - before.height) * part,
          stride: distance,
          running: !shown.crashed && (phase === "running" || phase === "watching"),
          dead: shown.crashed,
          blink: now % 3400 < 130,
          squash: calm ? 0 : Math.max(0, 1 - (now - landedAt) / 140),
          paint: shown === world ? 0 : ctx.players.findIndex((p) => p.id === watched) + 1,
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
    // Runs its whole game ahead of time, then sends it in pieces like a person would.
    const { seed, startsAt, durationMs } = b.my;
    const lastStep = stepsIn(durationMs);
    const clumsy = 0.01 + Math.random() * 0.07; // chance of missing each cactus
    const world = new TrexWorld(seed);
    const presses: Press[] = [];
    let steps = 0;
    let decided = -1;
    for (; steps < lastStep && !world.crashed; steps++) {
      const cactus = world.cacti.find((k) => k.x + k.width > world.distance);
      const middle = cactus ? cactus.x + cactus.width / 2 - world.distance - 22 : Infinity;
      if (cactus && !world.jumping && cactus.index !== decided && middle < world.speed * 17.5) {
        decided = cactus.index;
        if (Math.random() >= clumsy) {
          presses.push([steps, 1]);
          world.press();
        }
      }
      world.step();
    }
    let sent = 0;
    const tick = () => {
      const to = Math.min(steps, Math.max(0, stepsIn(b.hostNow() - startsAt)));
      // A press on the very last step belongs to the next piece.
      const piece = presses.filter(([at]) => at >= sent && at < to);
      b.toHost({ k: "run", to, presses: piece });
      sent = to;
      if (to < steps) b.later(SEND_MS, tick);
    };
    b.later(startsAt - b.hostNow() + SEND_MS, tick);
  },
};

export default trex;
