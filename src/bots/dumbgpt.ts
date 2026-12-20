// DumbGPT: writes an answer that belongs to its question, and votes like someone who read the others.
import type { BotCtx } from "../games/runtime";
import { copy } from "../core/copy";
import { deck } from "../core/deck";
import { ANSWERS, SHRUGS } from "./dumbAnswers";
import { between, chance, inTheirStyle, looksLikeWords, mindOf, pickBy, typingMs, wobble, type Mind } from "./mind";

const decks = new Map<string, (count: number) => string[]>();
/** Goes through all answers to a question before any comes back, also on another evening. */
export function thinkOfAnswer(question: string) {
  let deal = decks.get(question);
  if (!deal) decks.set(question, (deal = deck(`dumb.${question}`, ANSWERS.get(question) ?? SHRUGS, (a) => a)));
  return deal(1)[0];
}

/** How good an answer is, as far as a bot can tell: did they write something, and did they make an effort? */
export function rate(question: string, answer: string) {
  if (answer === copy.dumbgpt.noAnswer) return -4;
  if (!looksLikeWords(answer)) return -2;
  if (answer.trim().toLowerCase() === question.trim().toLowerCase()) return -0.6;
  const words = answer.trim().split(/\s+/).length;
  return words === 1 ? -0.5 : words < 4 ? -0.1 : words <= 22 ? 0.4 : 0.1;
}

interface Card {
  id: string;
  q: string;
  a: string;
}

export const favorite = (m: Mind, cards: Card[]) =>
  pickBy(cards, (c) => rate(c.q, c.a) + wobble() * (0.5 + m.chaos * 0.3), 2)?.id;

export function dumbgptBot(b: BotCtx<{ question: string }>) {
  const m = mindOf(b.id);
  const answer = inTheirStyle(m, thinkOfAnswer(b.my.question));
  b.later(Math.min(45_000, typingMs(m, answer, 11_000)), () => b.toHost({ k: "answer", text: answer }));
  let mine: string | null = null;
  b.on("mine", (p) => (mine = p.id as string));
  b.on("cards", (p) => {
    const cards = p.cards as Card[];
    const reading = cards.reduce((sum, c) => sum + c.q.length + c.a.length, 0) * 14;
    const vote = () => {
      const target = favorite(m, cards.filter((c) => c.id !== mine));
      if (target) b.toHost({ k: "vote", target });
    };
    b.later(m.pace * Math.min(20_000, reading + between(1500, 5000)), () => {
      vote();
      if (chance(0.06)) b.later(between(1200, 2500), vote);
    });
  });
}
