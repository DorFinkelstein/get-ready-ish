// English word list for Connect The Words. Only the host loads it, and only when the game starts.
import listUrl from "an-array-of-english-words/index.json?url";

/** Everyday words the list is missing. Add more here if people complain. */
const EXTRA = [
  "ok", "tv", "wifi", "emoji", "emojis", "selfie", "selfies", "yeet", "covid", "bitcoin", "livestream",
  "iphone", "youtube", "netflix", "uber", "airbnb", "xbox",
];

export interface Dictionary {
  has(word: string): boolean;
}

let loading: Promise<Dictionary | null> | null = null;

/** Resolves to null if the list can't be loaded; the game then accepts anything. */
export function loadDictionary() {
  loading ??= fetch(listUrl)
    .then((r) => (r.ok ? r.text() : Promise.reject(new Error(String(r.status)))))
    .then((list) => {
      if (!list.startsWith("[\"")) throw new Error("not a word list");
      // Looked up in the file's own text. Turning 275,000 words into a Set makes phones stutter right at the start.
      const extra = new Set(EXTRA);
      return { has: (word: string) => extra.has(word) || list.includes(`"${word}"`) };
    })
    .catch(() => {
      loading = null; // try again next time
      return null;
    });
  return loading;
}
