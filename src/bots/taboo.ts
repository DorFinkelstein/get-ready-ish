// Taboo Trap: gives real clues, guesses from what the clues say, and watches for banned words.
import type { BotCtx } from "../games/runtime";
import { TABOO } from "../games/config";
import { givesAway, isRight, same, says, tokens } from "../games/tabooMatch";
import { shuffle } from "../core/random";
import { between, chance, inTheirStyle, keywords, looksLikeWords, mindOf, once, pickBy, typingMs, type Mind } from "./mind";
import { KNOWN } from "./tabooClues";

const CLOSE = ["close!", "almost", "so close", "warmer", "not quite", "ooh, nearly"];

/** Everything that makes a bot think of a word. */
const vocabulary = once(() => new Map(KNOWN.map((k) => [k.word, [...new Set([...k.links, ...keywords(k.clues.flatMap((c) => tokens(c).words))])]])));
const related = (said: string, word: string) => vocabulary().get(word)!.some((v) => same(said, v));

/** How strongly a word someone said points at each secret word. Rare links say more than common ones. */
const meanings = new Map<string, Map<string, number>>();
export function pointsAt(said: string) {
  let found = meanings.get(said);
  if (!found) {
    const hits = KNOWN.filter((k) => related(said, k.word)).map((k) => k.word);
    found = new Map(hits.map((w) => [w, Math.min(3, Math.log(KNOWN.length / hits.length) * 0.75)]));
    meanings.set(said, found);
  }
  return found;
}

export class Guesser {
  private readonly scores = new Map<string, number>();
  private readonly tried: string[] = [];
  private readonly heard: string[] = [];
  /** `grasp`: chance to catch what a word in a clue is about. */
  constructor(private readonly grasp: number, private readonly banned: string[]) {}

  hear(clue: string) {
    for (const said of new Set(keywords(tokens(clue).words))) {
      this.heard.push(said);
      if (!chance(this.grasp)) continue;
      for (const [word, n] of pointsAt(said)) this.scores.set(word, (this.scores.get(word) ?? 0) + n);
    }
  }

  /** Not it, but you can see why they'd say it. */
  nearMiss(answer: string): string | null {
    const ideas = this.heard.flatMap((w) => [...pointsAt(w).keys()])
      .filter((w) => !isRight(w, answer) && !this.tried.some((t) => isRight(t, w)) && !this.banned.some((b) => says(w, b)));
    return ideas[Math.floor(Math.random() * ideas.length)] ?? null;
  }

  wrong(guess: string) {
    this.tried.push(guess);
  }

  /** The best idea so far, or null to wait for another clue. */
  guess(nerve: number): string | null {
    const ideas = [...this.scores]
      .filter(([word]) => !this.tried.some((t) => isRight(t, word)) && !this.banned.some((b) => says(word, b)))
      // The banned words are on the table too, and they hint at the answer.
      .map(([word, n]) => ({ word, n: n + this.banned.filter((b) => related(b, word)).length * 0.25 }));
    const best = Math.max(0, ...ideas.map((x) => x.n));
    if (best < 1.6 - nerve) return null;
    return pickBy(ideas, (x) => x.n, 2)?.word ?? null;
  }
}

/** Clues for a word. In a hurry people just blurt something out, and that's how they walk into the trap. */
export function cluesFor(word: string, banned: readonly string[]) {
  const known = KNOWN.find((k) => k.word === word);
  if (!known) return [];
  const clues = shuffle(known.clues);
  const blurt = (words: readonly string[]) => {
    const w = shuffle([...words]).find((x) => !givesAway(x, word));
    if (w) clues.splice(1 + Math.floor(Math.random() * 3), 0, w);
  };
  if (chance(0.5)) blurt(known.links.filter((l) => !banned.some((x) => says(l, x))));
  if (chance(0.36)) blurt(banned);
  return clues;
}

export function tabooBot(b: BotCtx, deck: readonly { word: string; banned: string[] }[]) {
  const m: Mind = mindOf(b.id);
  let n = 0;
  let giver = "";
  let word = "";
  let banned: string[] = [];
  let guesser: Guesser | null = null;
  let thinking = false;
  let answer = "";
  let said: string[] = [];
  let buzzing = false;
  let encouraged = false;

  /** Bots guessing in this round, this one included. */
  const rivals = () => b.players.filter((x) => x.isBot && x.id !== giver).length;
  const during = (round: number, ms: number, fn: () => void) => b.later(ms, () => n === round && fn());

  const think = (round: number) => {
    if (thinking || !guesser) return;
    thinking = true;
    during(round, m.pace * between(1500, 4200), () => {
      const idea = guesser!.guess(m.chaos * 0.7) ?? (chance(0.1 + m.chaos * 0.12) ? guesser!.nearMiss(answer) : null);
      if (!idea) return void (thinking = false);
      during(round, idea.length * between(80, 150), () => {
        thinking = false;
        if (said.some((s) => isRight(s, idea))) return; // someone was faster
        b.toHost({ k: "guess", n: round, text: inTheirStyle(m, idea) });
        guesser!.wrong(idea);
        if (chance(0.5)) think(round);
      });
    });
  };

  b.on("round", (p) => {
    const round = (n = p.n as number);
    giver = p.giver as string;
    word = (p.word as string) ?? "";
    banned = (p.banned as string[]) ?? [];
    answer = deck.find((c) => banned.length && banned.every((w) => c.banned.includes(w)))?.word ?? "";
    said = [];
    thinking = buzzing = encouraged = false;
    const start = (p.startsAt as number) - b.hostNow();
    if (giver === b.id) {
      guesser = null;
      let at = start + between(700, 2000);
      for (const clue of cluesFor(word, deck.find((c) => c.word === word)?.banned ?? [])) {
        at += typingMs(m, clue, 1900);
        if (at > start + TABOO.clueSeconds * 1000 - 800) break;
        during(round, at, () => b.toHost({ k: "clue", n: round, text: inTheirStyle(m, clue) }));
      }
      return;
    }
    // Bots know each other's clues far too well, so they have to be slower on the uptake there,
    // also when there are many of them. That leaves people the time to get it first.
    guesser = new Guesser(b.player(giver)?.isBot ? (0.1 + m.skill * 0.12) / rivals() : 0.35 + m.skill * 0.3, banned);
  });

  b.on("said", (p) => {
    if (p.n !== n) return;
    const round = n;
    const text = p.text as string;
    if (p.pid !== giver) {
      said.push(text);
      guesser?.wrong(text);
      // "Close!", once, if it was.
      if (giver === b.id && !encouraged && !p.right && p.pid !== b.id && chance(0.6)) {
        const near = keywords(tokens(text).words).some((w) => pointsAt(w).has(word) || vocabulary().get(w)?.some((v) => same(v, word)));
        if (near) {
          encouraged = true;
          during(round, between(900, 1900), () => b.toHost({ k: "clue", n: round, text: CLOSE[Math.floor(Math.random() * CLOSE.length)] }));
        }
      }
      return;
    }
    if (!guesser) return;
    const trapped = banned.some((w) => says(text, w));
    // Not everyone reads every clue that closely, and a table full of bots shouldn't catch everything.
    // A nervous finger now and then, too.
    if (!buzzing && chance(trapped ? 1 - (0.5 - m.skill * 0.3) ** (1 / rivals()) : 0.004 + m.chaos * 0.012)) {
      buzzing = true;
      during(round, m.pace * between(1600, 5200), () => {
        buzzing = false;
        b.toHost({ k: "buzz", n: round });
      });
    }
    guesser.hear(text);
    // A person can describe something in a way that's on nobody's list. If it was a real clue, it can still click.
    const words = keywords(tokens(text).words);
    const strange = words.length > 0 && !words.some((w) => pointsAt(w).size);
    if (answer && strange && !b.player(giver)?.isBot && looksLikeWords(text) && chance(0.025 + m.skill * 0.03)) {
      const got = answer;
      during(round, m.pace * between(2500, 5500), () => b.toHost({ k: "guess", n: round, text: inTheirStyle(m, got) }));
    } else think(round);
  });
  b.on("over", () => void (n = 0));
}
