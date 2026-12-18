// Deals prompts without repeats until every one has been used. What was used is remembered on this
// device (the host deals), so next week's game night doesn't start with the same ones either.
import { shuffle } from "./random";

export function deck<T>(name: string, cards: readonly T[], label: (card: T) => string) {
  const KEY = `gri.used.${name}`;
  let used = new Set<string>();
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || "[]");
    if (Array.isArray(saved)) used = new Set(saved);
  } catch { /* private mode or damaged: start fresh */ }

  /** `count` different cards (fewer only if there aren't that many). */
  return (count: number): T[] => {
    let hand = shuffle(cards.filter((c) => !used.has(label(c)))).slice(0, count);
    if (hand.length < count) {
      used.clear(); // been through all of them
      hand = [...hand, ...shuffle(cards.filter((c) => !hand.includes(c))).slice(0, count - hand.length)];
    }
    for (const card of hand) used.add(label(card));
    try {
      localStorage.setItem(KEY, JSON.stringify([...used]));
    } catch { /* fine, it lasts until the page closes */ }
    return hand;
  };
}
