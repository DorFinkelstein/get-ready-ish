// English word list for Connect The Words. Only the host loads it, and only when the game starts.
import listUrl from "an-array-of-english-words/index.json?url";

/** Everyday words the list is missing. Add more here if people complain. */
const EXTRA = [
  "ok", "tv", "wifi", "emoji", "emojis", "selfie", "selfies", "yeet", "covid", "bitcoin", "livestream",
  "iphone", "youtube", "netflix", "uber", "airbnb", "xbox",
];

let loading: Promise<Set<string> | null> | null = null;

/** Resolves to null if the list can't be loaded; the game then accepts anything. */
export function loadDictionary() {
  loading ??= fetch(listUrl)
    .then((r) => (r.ok ? (r.json() as Promise<string[]>) : Promise.reject(new Error(String(r.status)))))
    .then((list) => new Set([...list, ...EXTRA]))
    .catch(() => {
      loading = null; // try again next time
      return null;
    });
  return loading;
}
