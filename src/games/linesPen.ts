// One Line Each: the pencil. A line is a flat list of whole numbers [x, y, x, y, …] on an 800 x 600 sheet.
export const SHEET = { w: 800, h: 600 };
export type Stroke = number[];

/** How much longer the line gets when `more` is added to `line`. */
export function inkUsed(line: Stroke, more: Stroke): number {
  let [x, y] = line.length ? line.slice(-2) : more;
  let sum = 0;
  for (let i = 0; i < more.length; i += 2) {
    sum += Math.hypot(more[i] - x, more[i + 1] - y);
    x = more[i];
    y = more[i + 1];
  }
  return sum;
}

/** Points another device sent, made safe: whole numbers on the sheet, or null if it's nonsense. */
export function cleanPoints(raw: unknown, max: number): Stroke | null {
  if (!Array.isArray(raw) || !raw.length || raw.length % 2 || raw.length > max || !raw.every(Number.isFinite)) return null;
  return raw.map((v, i) => Math.round(Math.max(0, Math.min(i % 2 ? SHEET.h : SHEET.w, v))));
}

/** An SVG path that rounds off the corners between the points. */
export function toPath(s: Stroke): string {
  if (s.length < 4) return s.length ? `M${s[0]} ${s[1]}h0.1` : "";
  let d = `M${s[0]} ${s[1]}`;
  for (let i = 2; i < s.length - 2; i += 2) d += `Q${s[i]} ${s[i + 1]} ${(s[i] + s[i + 2]) / 2} ${(s[i + 1] + s[i + 3]) / 2}`;
  return `${d}L${s[s.length - 2]} ${s[s.length - 1]}`;
}
