// What makes one bot different from the next, and the bits of human behavior every game needs: thinking
// before typing, typing at a human speed, catching some words and missing others.
import { seeded } from "../games/flappyWorld";

export interface Mind {
  pace: number; // how long everything takes them: 0.8 is quick, 1.3 is slow
  skill: number; // 0 to 1
  chaos: number; // 0 to 1, how often they do something odd
  lazy: boolean; // types without capitals or a full stop
}

export function hash(text: string) {
  let n = 2166136261;
  for (const ch of text) n = Math.imul(n ^ ch.codePointAt(0)!, 16777619);
  return n >>> 0;
}

/** The same bot has the same character all evening. */
export function mindOf(id: string): Mind {
  const r = seeded(hash(id));
  r();
  return { pace: 0.8 + r() * 0.5, skill: r(), chaos: r(), lazy: r() < 0.5 };
}

/** Works something out the first time it's asked for. Most devices never run a bot, so they shouldn't wait for this at the start. */
export function once<T extends object>(make: () => T) {
  let made: T | undefined;
  return () => (made ??= make());
}

export const chance = (p: number) => Math.random() < p;
export const between = (a: number, b: number) => a + Math.random() * (b - a);
/** Around zero, rarely further out than 3. */
export const wobble = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random());

/** Time to come up with something and type it. */
export const typingMs = (m: Mind, text: string, thinkMs = 1500) => m.pace * (thinkMs * between(0.6, 1.5) + text.length * between(65, 120));

export const inTheirStyle = (m: Mind, text: string) => (m.lazy ? text.replace(/\.$/, "").toLowerCase() : text);

/** Picks one, where a higher score makes it likelier. `focus` 0 is a coin toss, 5 nearly always takes the best. */
export function pickBy<T>(items: readonly T[], score: (item: T) => number, focus = 1): T | undefined {
  const weights = items.map((x) => Math.exp(score(x) * focus));
  let at = Math.random() * weights.reduce((a, b) => a + b, 0);
  return items.find((_, i) => (at -= weights[i]) <= 0) ?? items[items.length - 1];
}

const SMALL = new Set(("a an the of to in on at it its is are was be been i me my you your we us our he she they them his her their this that these those and or but so if " +
  "with for from by as not no yes do does did have has had very really just like some any one thing things something someone somebody get gets got when where what which who how " +
  "there here up down out off too also can will would could than then into over more most much many lot lots kind type always never usually often sometimes put use used make makes").split(" "));

/** The words that mean something. */
export const keywords = (words: string[]) => words.filter((w) => w.length > 1 && !SMALL.has(w));

/** A rough check that somebody wrote words and didn't roll their face over the keyboard. */
export function looksLikeWords(text: string) {
  const words = text.toLowerCase().match(/\p{L}+/gu) ?? [];
  if (!words.length) return /\d/.test(text);
  if (/[^\x00-\u024f]/.test(words.join(""))) return true; // another alphabet: can't tell, so be nice
  const odd = words.filter((w) => w.length > 2 && (!/[aeiouyáéíóúäöü]/.test(w) || /[^aeiouyáéíóúäöü]{5}|(.)\1\1\1/.test(w) || w.length > 18));
  return odd.length * 2 < words.length;
}
