// Imposter: the crew hints at the word without giving it away. A bot that is the imposter listens, works out
// what it could be about, and bluffs. Bots vote on what was said, so a vague hint costs you.
import type { BotCtx } from "../games/runtime";
import { same, tokens } from "../games/tabooMatch";
import { HINTS, VAGUE } from "./imposterHints";
import { between, chance, hash, inTheirStyle, keywords, mindOf, once, pickBy, typingMs, wobble, type Mind } from "./mind";

const plain = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
const VAGUE_KEYS = new Set(VAGUE.map(plain));
const meaning = (text: string) => keywords(tokens(text).words);
const vocabulary = once(() => new Map([...HINTS].map(([word, hints]) => [word, [...new Set(meaning([word, ...hints].join(" ")))]])));

/** The secret words someone could mean by this. Looked up once per word: comparing endings is slow. */
const meant = new Map<string, Set<string>>();
function couldBe(said: string) {
  let found = meant.get(said);
  if (!found) meant.set(said, (found = new Set([...vocabulary()].filter(([, own]) => own.some((v) => same(said, v))).map(([w]) => w))));
  return found;
}

/** How much a hint sounds like it belongs to this word: 0 not at all, 1 spot on. */
export function fits(hint: string, word: string) {
  if (HINTS.get(word)?.some((h) => plain(h) === plain(hint))) return 1;
  const said = meaning(hint);
  if (!said.length) return 0;
  return Math.min(1, said.filter((w) => couldBe(w).has(word)).length / Math.min(2, said.length));
}

/** The words the imposter thinks it might be, from the hints so far. */
export function suspectWords(hints: string[], skill: number) {
  // It only half listens, or every bot would know after two hints.
  const heard = hints.filter(() => chance(0.35 + skill * 0.3));
  return [...HINTS.keys()]
    .map((word) => ({ word, n: heard.reduce((sum, h) => sum + fits(h, word), 0) }))
    .filter((x) => x.n >= 0.9)
    .sort((a, b) => b.n - a.n);
}

const any = (list: readonly string[]) => list[Math.floor(Math.random() * list.length)];

export function thinkOfHint(m: Mind, word: string | null, said: string[]): string {
  const used = new Set(said.map(plain));
  const fresh = (list: readonly string[]) => list.filter((h) => !used.has(plain(h)));
  const vague = fresh(VAGUE);
  let about = word;
  if (!about) {
    const [best, second] = suspectWords(said, m.skill);
    // Sure enough to risk it? Otherwise play it safe.
    if (best && (!second || best.n > second.n || chance(0.5)) && chance(0.75)) about = best.word;
  }
  const hints = about ? fresh(HINTS.get(about) ?? []) : [];
  // The crew is vague sometimes too, or the imposter would stand out straight away.
  if (hints.length && !(word && vague.length && chance(0.08 + m.chaos * 0.1))) return any(hints);
  return vague.length ? any(vague) : `${any(["still", "again,", "honestly,"])} ${any(VAGUE)}`;
}

/** Higher is more suspicious. `word` is null when the imposter itself is looking for someone to blame. */
export function suspicion(hints: (string | null)[], word: string | null) {
  if (!hints.length) return 0;
  const each = hints.map((h): number => {
    if (!h) return 1.1; // said nothing at all
    if (VAGUE_KEYS.has(plain(h))) return 0.95;
    if (!word) return 0.5;
    // Not being on the bots' own lists isn't proof of anything: people think of things bots don't.
    return 0.54 - fits(h, word) * 0.32;
  });
  return each.reduce((a, b) => a + b, 0) / each.length;
}

/** Who to vote for. `game` gives the whole table the same slight hunch, so votes can pile up on someone. */
export function blame(m: Mind, people: string[], said: { pid: string; text: string | null }[], word: string | null, game: string) {
  return pickBy(people, (id) =>
    suspicion(said.filter((s) => s.pid === id).map((s) => s.text), word) * 3.2
    + ((hash(`${game}/${id}`) % 100) / 100) * 0.5
    + wobble() * (0.35 + m.chaos * 0.45), 2);
}

export function imposterBot(b: BotCtx<{ isImposter: boolean; word: string | null; order: string[] }>) {
  const m = mindOf(b.id);
  const { word, order } = b.my;
  const said: { pid: string; text: string | null }[] = [];
  b.on("hint", (p) => said.push({ pid: p.pid as string, text: p.text as string | null }));
  const hint = () => inTheirStyle(m, thinkOfHint(m, word, said.flatMap((s) => s.text ?? [])));
  b.on("turn", (p) => {
    if (p.pid !== b.id) return;
    const text = hint();
    b.later(Math.min(14_000, typingMs(m, text, word ? 2200 : 3200)), () => b.toHost({ k: "hint-submit", text }));
  });
  // Someone else said it already.
  b.on("hint-repeated", () => b.later(between(1500, 3000), () => b.toHost({ k: "hint-submit", text: hint() })));
  b.on("vote-start", () => {
    const others = order.filter((id) => id !== b.id);
    b.later(m.pace * between(3500, 12_000), () => b.toHost({ k: "vote-submit", target: blame(m, others, said, word, b.key) }));
  });
}
