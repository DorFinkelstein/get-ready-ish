/** Host only: stops one player from flooding the others. `ok(id)` is false once they've had `count` in `ms`. */
export function limiter(count: number, ms: number) {
  const times = new Map<string, number[]>();
  return {
    ok(id: string) {
      const now = Date.now();
      const recent = (times.get(id) ?? []).filter((t) => now - t < ms);
      if (recent.length >= count) return false;
      times.set(id, [...recent, now]);
      return true;
    },
    clear: () => times.clear(),
  };
}
