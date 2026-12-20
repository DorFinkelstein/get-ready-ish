// One Line Each: bots add the next line of a sketch they know, fitted onto what's already on the paper, also
// when a person started it. Guessing bots say things that look like the drawing. Recognizing anyone's
// doodle for real is beyond them, so the host tells them the word and they "get it" after a believable while.
import type { BotCtx } from "../games/runtime";
import { LINES } from "../games/config";
import { inkUsed, SHEET, type Stroke } from "../games/linesPen";
import { isRight } from "../games/tabooMatch";
import { between, chance, inTheirStyle, mindOf, once, pickBy, wobble } from "./mind";
import { SKETCHED, sketchOf } from "./sketches";

/** Set by the host for each drawing. Bots only run on the host. */
export const onThePaper = { word: "" };

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
function boxOf(strokes: Stroke[]): Box {
  const xs = strokes.flatMap((s) => s.filter((_, i) => i % 2 === 0));
  const ys = strokes.flatMap((s) => s.filter((_, i) => i % 2 === 1));
  const x = Math.min(...xs), y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}

/** How much two lines cover the same spot, 0 to 1. */
function overlap(a: Box, b: Box) {
  const pad = 22; // a straight line has no area
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) + pad;
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) + pad;
  if (w <= 0 || h <= 0) return 0;
  return (w * h) / ((a.w + pad) * (a.h + pad) + (b.w + pad) * (b.h + pad) - w * h);
}

const clamp = (n: number, low: number, high: number) => Math.max(low, Math.min(high, n));

type Fit = (s: Stroke) => Stroke;
/** Moves and stretches the sketch so that one of its lines lands on the line that was really drawn. */
function fitOnto(line: Stroke, drawn: Stroke): Fit {
  const from = boxOf([line]), to = boxOf([drawn]);
  const size = Math.hypot(to.w, to.h) / Math.max(1, Math.hypot(from.w, from.h));
  // A bit wider or flatter than the sketch is fine, but don't squash it beyond recognition.
  const sx = clamp(from.w > 20 ? to.w / from.w : size, size * 0.7, size * 1.4);
  const sy = clamp(from.h > 20 ? to.h / from.h : size, size * 0.7, size * 1.4);
  const k = clamp(1, 0.25 / Math.max(sx, sy), 1.5 / Math.max(sx, sy));
  const [cx, cy, tx, ty] = [from.x + from.w / 2, from.y + from.h / 2, to.x + to.w / 2, to.y + to.h / 2];
  return (s) => s.map((v, i) => (i % 2 ? ty + (v - cy) * sy * k : tx + (v - cx) * sx * k));
}

/** Which part of the sketch somebody started with: usually the main shape, but it can be a wheel or an ear. */
function startedWith(sketch: Stroke[], drawn: Stroke): number {
  const look = (s: Stroke) => {
    const b = boxOf([s]);
    const size = Math.hypot(b.w, b.h);
    const gap = Math.hypot(s[0] - s[s.length - 2], s[1] - s[s.length - 1]);
    return { size: Math.log(size + 1), slant: Math.atan2(b.h, b.w), open: Math.min(1, gap / (size + 1)) };
  };
  const a = look(drawn);
  const off = sketch.map((s, i) => {
    const b = look(s);
    return Math.abs(a.size - b.size) + Math.abs(a.slant - b.slant) * 1.5 + Math.abs(a.open - b.open) * 0.8 + (i ? 0.3 + i * 0.03 : 0);
  });
  return off.indexOf(Math.min(...off));
}

/** Which line of the sketch to add next, given what's on the paper. */
export function nextStroke(word: string, done: Stroke[]): Stroke {
  const sketch = sketchOf(word);
  if (!sketch) return extra(done, done.length);
  if (!done.length) {
    const size = between(0.82, 1), dx = between(-45, 45), dy = between(-20, 20);
    return sketch[0].map((v, i) => (i % 2 ? 300 + (v - 300) * size + dy : 400 + (v - 400) * size + dx));
  }
  const start = startedWith(sketch, done[0]);
  const fit = fitOnto(sketch[start], done[0]);
  const left = sketch.filter((_, i) => i !== start).map(fit);
  // Cross off what's already there, whoever drew it.
  for (const line of done.slice(1)) {
    const box = boxOf([line]);
    const scores = left.map((s) => overlap(boxOf([s]), box));
    const best = scores.indexOf(Math.max(...scores));
    if (scores[best] > 0.35) left.splice(best, 1);
  }
  return left[0] ?? extra(done, done.length);
}

/** Nothing left to add: some ground to stand on, then a few marks for drama. */
function extra(done: Stroke[], i: number): Stroke {
  const b = done.length ? boxOf(done) : { x: 250, y: 200, w: 300, h: 200 };
  const floor = Math.min(SHEET.h - 25, b.y + b.h + 22);
  if (i % 2) {
    const [from, to] = [Math.max(20, b.x - 60), Math.min(SHEET.w - 20, b.x + b.w + 60)];
    return Array.from({ length: 30 }, (_, k) => [from + ((to - from) * k) / 29, floor + Math.sin(k * 0.9) * 4]).flat();
  }
  const x = b.x > 110 ? b.x - 70 : Math.min(SHEET.w - 80, b.x + b.w + 25);
  return Array.from({ length: 13 }, (_, k) => [x + k * 4, b.y + b.h * 0.3 + (k % 4 < 2 ? 0 : 26)]).flat();
}

/** No hand is steady. */
function shaky(s: Stroke, amount: number): Stroke {
  let [x, y] = [0, 0];
  return s.map((v, i) => {
    if (i % 2) y = y * 0.85 + wobble() * amount;
    else x = x * 0.85 + wobble() * amount;
    return Math.round(clamp(v + (i % 2 ? y : x), 6, (i % 2 ? SHEET.h : SHEET.w) - 6));
  });
}

// ---------------------------------------------------------------- guessing

const GRID = 9;
/** Where the ink is, on a coarse grid around the drawing. */
function shape(strokes: Stroke[]): number[] {
  const b = boxOf(strokes);
  const size = Math.max(b.w, b.h, 1);
  const cells = new Array<number>(GRID * GRID).fill(0);
  for (const s of strokes) {
    for (let i = 0; i < s.length; i += 2) {
      const cx = Math.floor(((s[i] - b.x - b.w / 2) / size + 0.5) * (GRID - 0.01));
      const cy = Math.floor(((s[i + 1] - b.y - b.h / 2) / size + 0.5) * (GRID - 0.01));
      cells[clamp(cy, 0, GRID - 1) * GRID + clamp(cx, 0, GRID - 1)] = 1;
    }
  }
  return cells;
}
const likeness = (a: number[], b: number[]) => {
  const sum = (x: number[]) => x.reduce((n, v) => n + v, 0);
  return a.reduce((n, v, i) => n + v * b[i], 0) / Math.sqrt(sum(a) * sum(b) || 1);
};
const shapes = once(() => new Map(SKETCHED.map((w) => [w, shape(sketchOf(w)!)])));

/** Something this drawing could be, other than what's been said. */
export function looksLike(done: Stroke[], said: string[]): string {
  const seen = shape(done);
  const ideas = [...shapes()]
    .filter(([w]) => !said.some((s) => isRight(s, w)))
    .map(([w, s]) => ({ w, n: likeness(seen, s) }))
    .sort((a, b) => b.n - a.n)
    .slice(0, 9);
  return pickBy(ideas, (x) => x.n, 9)?.w ?? "house";
}

/** The chance that a guess made now is right. More lines, more to see; next to no ink gives nothing away. */
export const insight = (done: Stroke[], skill: number) =>
  Math.min(1, done.reduce((n, s) => n + inkUsed([], s), 0) / 1100) * (0.02 + 0.042 * done.length) * (0.75 + skill * 0.5);

export function linesBot(b: BotCtx) {
  const m = mindOf(b.id);
  let n = 0;
  let word = "";
  let guessing = false;
  let done: Stroke[] = [];
  let said: string[] = [];
  shapes(); // now, while everyone is still getting ready, and not in the middle of somebody's line

  const guess = (round: number) => {
    b.later(m.pace * between(3800, 7500), () => {
      if (n !== round) return;
      if (done.length) {
        const answer = onThePaper.word;
        // Not its own turn to be a genius: wrong guesses are the fun part.
        const got = !!answer && chance(insight(done, m.skill));
        const text = got ? answer : chance(0.75) ? looksLike(done, [...said, answer]) : "";
        if (text) b.toHost({ k: "guess", n: round, text: inTheirStyle(m, text) });
      }
      guess(round);
    });
  };

  b.on("drawing", (p) => {
    n = p.n as number;
    word = (p.word as string) ?? "";
    guessing = (p.guessers as string[]).includes(b.id);
    done = [];
    said = [];
    if (guessing) guess(n);
  });
  b.on("line", (p) => p.n === n && (p.ink as Stroke).length > 3 && done.push(p.ink as Stroke));
  b.on("said", (p) => p.n === n && said.push(p.text as string));
  b.on("over", () => void (n = 0));
  b.on("turn", (p) => {
    if (p.pid !== b.id || guessing) return;
    const round = n;
    const { i } = p;
    // The line before this one arrives just ahead of the turn, so look at the paper after thinking.
    b.later(m.pace * between(900, 2400), () => {
      if (n !== round) return;
      const ink = shaky(nextStroke(word, done), 1 + m.chaos * 1.3);
      const tick = 90;
      const perTick = Math.max(2, Math.ceil(((620 / m.pace) * (tick / 1000) * (ink.length / 2)) / Math.max(1, Math.min(LINES.ink, inkUsed([], ink)))));
      const send = (at: number) => {
        if (n !== round) return;
        b.toHost({ k: "ink", n: round, i, pts: ink.slice(at, at + perTick * 2) });
        const next = at + perTick * 2;
        b.later(tick, next < ink.length ? () => send(next) : () => b.toHost({ k: "lift", n: round, i }));
      };
      send(0);
    });
  });
}
