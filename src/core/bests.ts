// Personal bests in Idle Games. Only on this device, and nobody else sees them.
const KEY = "gri.bests.v1";

function load(): Record<string, number> {
  try {
    return JSON.parse(localStorage.getItem(KEY) || "{}") ?? {};
  } catch {
    return {};
  }
}
const bests = load();

export const bestOf = (game: string): number | undefined => bests[game];

export function saveBest(game: string, value: number) {
  bests[game] = value;
  try {
    localStorage.setItem(KEY, JSON.stringify(bests));
  } catch {
    /* private mode: fine, it lasts until the page closes */
  }
}
