// The game's own time. Everything that moves or counts down in a game uses this instead of Date, setTimeout and
// requestAnimationFrame, so "Freeze everyone" (dev tools) can stop it all and later go on as if nothing happened.
// Not for networking or menus: connections must stay alive while the game stands still.

interface Timer {
  fn(): void;
  due: number; // in perf() time
  every?: number;
  native: number;
}
interface Frame {
  fn(now: number): void;
  native: number;
}

let frozen = false;
let stoppedAt = { wall: 0, perf: 0 };
let missed = { wall: 0, perf: 0 }; // how long we've been frozen in total
let nextId = 1;
const timers = new Map<number, Timer>();
const frames = new Map<number, Frame>();
let animations: Animation[] = [];

const now = () => (frozen ? stoppedAt.wall : Date.now() - missed.wall);
const perf = () => (frozen ? stoppedAt.perf : performance.now() - missed.perf);

function arm(id: number, t: Timer) {
  if (frozen) return;
  t.native = window.setTimeout(() => {
    if (t.every === undefined) timers.delete(id);
    else {
      t.due = Math.max(t.due + t.every, perf());
      arm(id, t);
    }
    t.fn();
  }, Math.max(0, t.due - perf()));
}

function addTimer(fn: () => void, ms: number, every?: number) {
  const id = nextId++;
  const t: Timer = { fn, due: perf() + ms, every, native: 0 };
  timers.set(id, t);
  arm(id, t);
  return id;
}

function clear(id: number | undefined) {
  const t = id === undefined ? undefined : timers.get(id);
  if (!t) return;
  window.clearTimeout(t.native);
  timers.delete(id!);
}

function askFrame(id: number, f: Frame) {
  if (frozen) return;
  f.native = requestAnimationFrame((at) => {
    frames.delete(id);
    f.fn(at - missed.perf);
  });
}

export const clock = {
  /** Like Date.now(). */
  now,
  /** Like performance.now(), and the same time frames get. */
  perf,
  setTimeout: (fn: () => void, ms: number) => addTimer(fn, ms),
  setInterval: (fn: () => void, ms: number) => addTimer(fn, ms, ms),
  clearTimeout: (id: number | undefined) => clear(id),
  clearInterval: (id: number | undefined) => clear(id),
  requestFrame(fn: (now: number) => void) {
    const id = nextId++;
    const f: Frame = { fn, native: 0 };
    frames.set(id, f);
    askFrame(id, f);
    return id;
  },
  cancelFrame(id: number) {
    const f = frames.get(id);
    if (!f) return;
    cancelAnimationFrame(f.native);
    frames.delete(id);
  },

  setFrozen(on: boolean) {
    if (on === frozen) return;
    if (on) {
      stoppedAt = { wall: now(), perf: perf() };
      frozen = true;
      for (const t of timers.values()) window.clearTimeout(t.native);
      for (const f of frames.values()) cancelAnimationFrame(f.native);
      // CSS keeps its own time (an Aim target's life, for example).
      animations = document.getAnimations().filter((a) => a.playState === "running");
      animations.forEach((a) => a.pause());
    } else {
      missed = { wall: Date.now() - stoppedAt.wall, perf: performance.now() - stoppedAt.perf };
      frozen = false;
      for (const [id, t] of timers) arm(id, t);
      for (const [id, f] of frames) askFrame(id, f);
      for (const a of animations) if (a.playState === "paused") a.play();
      animations = [];
    }
  },
};
