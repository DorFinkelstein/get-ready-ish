// Decides whether a clue or guess contains a word, including its obvious relatives:
// plurals and endings (slice: slices, sliced, slicing), irregular forms (ran, teeth),
// everyday compounds (snow: snowball), and dodges like "c h e e s e" or "ch33se".

const IRREGULAR = new Map(Object.entries({
  ate: "eat", eaten: "eat", ran: "run", slept: "sleep", drank: "drink", drunk: "drink", drove: "drive", driven: "drive",
  rode: "ride", ridden: "ride", sat: "sit", held: "hold", paid: "pay", fell: "fall", fallen: "fall", found: "find",
  hidden: "hide", hid: "hide", lit: "light", women: "woman", leaves: "leaf", child: "kids", children: "kids", kid: "kids",
  colour: "color", colours: "color", coloured: "color", colourful: "color", healthier: "healthy", worse: "bad", worst: "bad",
  person: "people", photograph: "photo", photographs: "photo", photography: "photo", asleep: "sleep", clothing: "clothes",
}));
/** Pairs the ending rules would wrongly call relatives. */
const UNRELATED = new Set(["part party", "even evening", "car carry", "carry car", "party part", "sum summer", "din dinner"]);
const PARTS = new Set(
  ("ball balls bird boat book box burn cake card case day days fall fire fish flake flakes food fruit hole house land light lights like line made man maker " +
    "mate melon men news paper party place pot proof room rooms shop side stick storm story suit table time top town tub walk ware wash watch way wear wood work works yard").split(" ")
);
/** Small words that happen to be half of something, like "can" in "candle". */
const HARMLESS = new Set("all and but can use".split(" "));
const LEET: Record<string, string> = { 0: "o", 1: "i", 3: "e", 4: "a", 5: "s", 7: "t" };

/** Lower-case words, plus spelled-out letters and neighbours glued back together. */
export function tokens(text: string): { words: string[]; glued: string[] } {
  const words = text.normalize("NFKD").replace(/[\u0300-\u036f'’]/g, "").toLowerCase()
    .split(/[^a-z0-9]+/).filter(Boolean)
    .map((w) => (/[a-z]/.test(w) ? w.replace(/[013457]/g, (d) => LEET[d]) : w));
  const glued: string[] = [];
  let run = "";
  words.forEach((w, i) => {
    run = w.length === 1 ? run + w : "";
    if (run.length > 2) glued.push(run);
    if (i) glued.push(words[i - 1] + w);
  });
  return { words, glued };
}

const known = new Map<string, Set<string>>();
/** A word with its usual endings. Bots compare thousands of words, so each is only worked out once. */
function forms(w: string): Set<string> {
  let found = known.get(w);
  if (!found) known.set(w, (found = allForms(w)));
  return found;
}

function allForms(w: string): Set<string> {
  const out = new Set([w, `${w}s`, `${w}less`, `${w}ful`, `${w}ly`, `${w}ness`, `${w}al`, `${w}ian`, `${w}ous`]);
  const add = (stem: string, endings: string) => endings.split(" ").forEach((e) => out.add(stem + e));
  if (/a$/.test(w)) add(w, "n ns"); // Africa: African
  if (/(s|x|z|ch|sh|o)$/.test(w)) add(w, "es");
  if (/e$/.test(w)) add(w.slice(0, -1), "ed er ers est ing y ish able");
  else if (/[^aeiou]y$/.test(w)) {
    add(w, "ing");
    add(w.slice(0, -1), "ies ied ier iest ily iness");
  } else if (/^[^aeiou]*[aeiou][^aeiouwxy]$/.test(w)) add(w + w[w.length - 1], "ed er ers est ing y ish"); // hot: hotter, not "hoter"
  else {
    add(w, "ed er ers est ing y ish");
    if (/[aeiou]l$/.test(w)) add(`${w}l`, "ed er ers ing"); // travelled
  }
  return out;
}

/** Are these two words the same thing with different endings? */
export function same(said: string, target: string): boolean {
  const a = IRREGULAR.get(said) ?? said;
  if (UNRELATED.has(`${a} ${target}`)) return false;
  if (a === target || forms(target).has(a) || (a.length > 2 && forms(a).has(target))) return true;
  if (target.length < 3) return false;
  return (a.startsWith(target) && PARTS.has(a.slice(target.length))) || (a.endsWith(target) && PARTS.has(a.slice(0, -target.length)));
}

/** Does the text contain the word or an obvious relative of it? */
export function says(text: string, target: string): boolean {
  const { words, glued } = tokens(text);
  return words.some((w) => same(w, target)) || glued.some((w) => forms(target).has(w));
}

/** Clues can't use the secret word, or half of it ("tooth" for toothbrush). */
export function givesAway(clue: string, secret: string): boolean {
  if (says(clue, secret)) return true;
  return tokens(clue).words.some((w) => w.length > 2 && !HARMLESS.has(w) && secret.length - w.length > 2 && (secret.startsWith(w) || secret.endsWith(w)));
}

/** A guess counts if it has the word in it. Long words forgive one typo. */
export function isRight(guess: string, secret: string): boolean {
  return says(guess, secret) || (secret.length > 5 && tokens(guess).words.some((w) => w[0] === secret[0] && oneTypo(w, secret)));
}

function oneTypo(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const restA = a.slice(i), restB = b.slice(i);
  return (
    restA.slice(1) === restB.slice(1) || restA === restB.slice(1) || restA.slice(1) === restB ||
    (restA[0] === restB[1] && restA[1] === restB[0] && restA.slice(2) === restB.slice(2))
  );
}
