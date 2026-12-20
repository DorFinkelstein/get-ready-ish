// T-Rex Runner: everyone sets off at once past the same cacti, with one life each. Crash and you watch
// the others, until everyone's down or the clock runs out. Rules in trexWorld.ts, drawing in trexArt.ts.
//
// Players only send their button presses. The host replays them to get the score, and passes them on so
// that anyone can be watched.
import { clock } from "../core/clock";
import { h, replay } from "../core/dom";
import { copy } from "../core/copy";
import { play } from "../core/audio";
import { avatarBadge } from "../ui/parts";
import { GAMES } from "./registry";
import { TREX as CFG } from "./config";
import { arcade, STEP_MS } from "./arcade";
import { dealRace, raceHost, raceView, type RaceMy } from "./race";
import { createScene } from "./trexArt";
import { Playback, TrexWorld, unitsAfter, type Press } from "./trexWorld";
import { pick } from "./ui";
import type { GameCtx, GameModule, Life } from "./runtime";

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
    if (to > Math.min(lastStep, stepsIn(clock.now() - startsAt) + SLACK_STEPS)) return;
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

const bonk = (arena: HTMLElement, calm: boolean) => {
  if (!calm) replay(arena, "is-bonked");
  play("trex.crash");
};

/** Does something to your own dino, and plays the jump sound if it took off. */
function withJumpSound(world: TrexWorld, act: () => void) {
  const before = world.jumps;
  act();
  if (world.jumps !== before) play("trex.jump", { restart: true });
}

interface Moment {
  world: TrexWorld;
  before: { height: number; distance: number }; // one step earlier
  part: number; // how far we are between that step and this one, 0 to 1
  now: number;
  landedAt: number;
  running: boolean;
  calm: boolean;
  paint: number; // 0 is amber, for you
  scenery: number; // how far the view scrolled in earlier runs
}

function drawRun(scene: ReturnType<typeof createScene>, m: Moment) {
  const { world, before, part } = m;
  const distance = before.distance + (world.distance - before.distance) * part;
  scene.draw({
    world, distance, scenery: m.scenery + distance,
    dino: {
      height: before.height + (world.height - before.height) * part,
      stride: distance,
      running: m.running && !world.crashed,
      dead: world.crashed,
      blink: m.now % 3400 < 130,
      squash: m.calm ? 0 : Math.max(0, 1 - (m.now - m.landedAt) / 140),
      paint: m.paint,
    },
  });
}

interface SoloRunOptions {
  onCrash(units: number): void;
  /** Small text under the crash message. */
  again(): string;
}

/** For Idle Games: run until you crash, then tap to go again on a new course. No clock. */
export function trexSolo(life: Life, o: SoloRunOptions) {
  const c = copy.trex;
  const newWorld = () => new TrexWorld(Math.floor(Math.random() * 1e9));
  let phase: "ready" | "running" | "crashed" = "ready";
  let world = newWorld();
  let before = { height: 0, distance: 0 };
  let scenery = 0;
  let owed = 0;
  let landedAt = -1e4;
  let crashedAt = 0;

  const { arena, counter, scene, calm, say, hush } = arcade(life, {
    label: c.board, className: "trex-arena", createScene,
    onPress() {
      if (phase === "crashed") {
        if (clock.perf() - crashedAt < CFG.retryMs) return;
        scenery += world.distance;
        world = newWorld();
        before = { height: 0, distance: 0 };
        counter.textContent = "0";
      }
      if (phase !== "running") {
        phase = "running"; // and the same tap is the first jump, like in Chrome
        owed = 0;
        hush();
      }
      withJumpSound(world, () => world.press());
    },
    onRelease() {
      if (phase === "running") world.release();
    },
    onFrame(dt, now) {
      if (phase === "running") owed += dt;
      while (phase === "running" && owed >= STEP_MS) {
        owed -= STEP_MS;
        before = { height: world.height, distance: world.distance };
        const airborne = world.jumping;
        const was = world.units;
        withJumpSound(world, () => world.step());
        if (airborne && !world.jumping) landedAt = now;
        if (world.units !== was) count(was);
        if (world.crashed) crash(now);
      }
      drawRun(scene, {
        world, before, now, landedAt, calm, scenery, paint: 0,
        part: phase === "running" ? owed / STEP_MS : 1, running: phase === "running",
      });
    },
  });
  const count = (was: number) => {
    counter.textContent = String(world.units);
    if (Math.floor(world.units / 100) === Math.floor(was / 100)) return;
    replay(counter, "bump");
    play("trex.point");
  };
  const crash = (now: number) => {
    phase = "crashed";
    crashedAt = now;
    bonk(arena, calm);
    o.onCrash(world.units);
    life.later(CFG.retryMs, () => {
      if (phase === "crashed") say(pick(c.crashed), o.again());
    });
  };
  say(c.tapToStart);
  return arena;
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

    const tag = h("div", { class: "trex-watch is-hidden", "aria-live": "polite" });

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

    const { arena, counter, scene, calm, stop, say, hush, pop } = arcade(ctx, {
      label: c.board, className: "trex-arena", createScene,
      onPress: (outside) => press(outside),
      onRelease: () => release(),
      onFrame: (dt, now) => onFrame(dt, now),
    });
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
      counter.textContent = String(mine);
      if (mine - shownMine >= REPORT_EVERY) showMine();
      if (Math.floor(mine / CFG.unitsPerPoint) === Math.floor(was / CFG.unitsPerPoint)) return;
      replay(counter, "bump");
      play("trex.point");
      pop(c.point);
    };

    const crash = () => {
      phase = "crashed";
      send();
      runs.get(ctx.selfId)!.out = true;
      showMine();
      race.refresh();
      bonk(arena, calm);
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
      switchableAt = clock.perf() + 500;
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
      counter.textContent = String(shown.units);
      if (shown.crashed && wasFine) bonk(arena, calm);
      if (leaving || !run.out || (!shown.crashed && watchedStep < run.to)) return;
      leaving = true;
      const gone = watched;
      ctx.later(1200, () => {
        if (phase === "watching" && watched === gone) watchNext();
      });
    };

    // ---- input
    const press = (outside: boolean) => {
      if (phase === "watching" && !outside && clock.perf() >= switchableAt) watchNext();
      if (phase !== "running") return;
      unsent.push([steps, 1]);
      withJumpSound(world, () => world.press());
    };
    const release = () => {
      if (phase !== "running") return;
      unsent.push([steps, 0]);
      world.release();
    };

    // ---- every frame: fixed 1/60s steps, drawn smoothly in between
    let owed = 0;
    const onFrame = (dt: number, now: number) => {
      let part = 1; // draw a moment between the last two steps
      if (phase === "running") {
        owed += dt;
        while (owed >= STEP_MS && phase === "running" && steps < lastStep) {
          owed -= STEP_MS;
          remember();
          const airborne = world.jumping;
          withJumpSound(world, () => world.step());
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

      drawRun(scene, {
        world: shown, before, part, now, landedAt, calm, scenery: 0,
        running: phase === "running" || phase === "watching",
        paint: shown === world ? 0 : ctx.players.findIndex((p) => p.id === watched) + 1,
      });
    };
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
