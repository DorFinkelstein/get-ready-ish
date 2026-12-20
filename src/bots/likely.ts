// Most Likely To: everyone in the room has a reputation, and the bots mostly agree on it without being
// told. It sticks for the evening, which is how a running joke about somebody gets going.
import type { BotCtx } from "../games/runtime";
import { between, chance, hash, mindOf, pickBy, wobble, type Mind } from "./mind";

const TOPICS: [string, RegExp][] = [
  ["sleepy", /asleep|sleep|minutes|late|blanket|early|haunt/],
  ["hungry", /eat|fries|food|pickles|snack|dessert|toast|cheese|slice|sandwich|recipe|cook|buffet|restaurant|fridge|ketchup|jar|order/],
  ["lost", /flight|parked|lost|directions|route|bus|lose|lottery|key|glasses/],
  ["gadgets", /phone|password|tabs|emails?|call|gps|tv|voice|internet|selfie|button|text|film/],
  ["chatty", /talk|story|advice|toast that|friends|rumor|voice message|business|microphone|sing|laugh|dancing/],
  ["tidy", /drawer|kitchen|box|spreadsheet|rules|organize|scissors|mess|heating|carton/],
  ["wild", /zombie|circus|robbery|spy|president|world record|marathon|band|alien|banned|goose|cheat|viral|famous|statue/],
  ["soft", /pet|plant|cat|cry|tea|wedding|taxi|thank/],
];

export function topicOf(prompt: string) {
  return TOPICS.find(([, words]) => words.test(prompt))?.[0] ?? `p${hash(prompt) % 5}`;
}

/** How well the prompt fits someone, 0 to 1. The same for everybody who asks, so people can agree. */
const reputation = (name: string, prompt: string) =>
  ((hash(`${name}/${topicOf(prompt)}`) % 997) / 997) * 0.7 + ((hash(`${prompt}/${name}`) % 997) / 997) * 0.3;

export function whoFits(m: Mind, me: string, prompt: string, people: { id: string; name: string }[], wins: Record<string, number>) {
  return pickBy(people, (p) =>
    reputation(p.name, prompt) * 2
    + Math.min(2, wins[p.id] ?? 0) * 0.15 // "you again!"
    + (p.id === me ? -0.9 : 0)
    + wobble() * (0.15 + m.chaos * 0.35), 2.2)?.id;
}

export function likelyBot(b: BotCtx) {
  const m = mindOf(b.id);
  const wins: Record<string, number> = {};
  b.on("reveal", (p) => (p.winners as string[]).forEach((id) => (wins[id] = (wins[id] ?? 0) + 1)));
  b.on("prompt", (p) => {
    const people = (p.candidates as string[]).map((id) => ({ id, name: b.player(id)?.name ?? "" }));
    const text = p.text as string;
    const vote = () => whoFits(m, b.id, text, people, wins);
    b.later(m.pace * (1200 + text.length * 28 + between(400, 4200)), () => {
      b.toHost({ k: "vote", n: p.n, target: vote() });
      // Second thoughts.
      if (chance(0.08)) b.later(between(900, 2200), () => b.toHost({ k: "vote", n: p.n, target: vote() }));
    });
  });
}
