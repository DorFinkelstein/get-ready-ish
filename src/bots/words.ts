// Connect The Words: everyday words, now and then something fancy, and sometimes a blank.
import type { BotCtx } from "../games/runtime";
import { between, chance, mindOf, typingMs, type Mind } from "./mind";
import { COMMON_WORDS, FANCY_WORDS } from "./commonWords";

const pick = <T>(list: T[]) => list[Math.floor(Math.random() * list.length)];

/** A word for this letter, or null if nothing comes to mind. */
export function thinkOfWord(m: Mind, letter: string, used: Set<string>): string | null {
  const from = letter || pick([..."abcdefghlmprstw"]);
  const left = (words?: string[]) => (words ?? []).filter((w) => w.length > 1 && !used.has(w));
  const fancy = left(FANCY_WORDS.get(from));
  if (fancy.length && chance(0.04 + m.skill * 0.07)) return pick(fancy);
  const common = left(COMMON_WORDS.get(from));
  // Fewer words left for this letter: more likely to draw a blank. Long games wear everyone down a little.
  const blank = 0.12 + (1 - m.skill) * 0.12 + Math.min(0.15, used.size * 0.003) + (common.length < 15 ? 0.08 : 0);
  if (chance(blank)) return null;
  return pick(common.length ? common : fancy) ?? null;
}

export function wordsBot(b: BotCtx) {
  const m = mindOf(b.id);
  const used = new Set<string>();
  let turn = 0;
  b.on("word", (p) => used.add(p.word as string));
  b.on("turn", (p) => {
    turn = p.n as number;
    if (p.pid !== b.id) return;
    const n = turn;
    const ms = p.ms as number;
    const send = (word: string, after: number) => b.later(after, () => n === turn && b.toHost({ k: "word-submit", n, word }));
    const word = thinkOfWord(m, p.letter as string, used);
    if (word) {
      // Mostly quick, sometimes it's on the tip of the tongue.
      const think = chance(0.18) ? between(3500, 6500) : between(900, 2600);
      return send(word, Math.min(ms - 600, typingMs(m, word, think)));
    }
    // Blanked. Half the time it comes back just before the clock runs out.
    const late = chance(0.5) ? thinkOfWord({ ...m, skill: 1 }, p.letter as string, used) : null;
    if (late) send(late, ms * between(0.75, 0.95));
  });
}
