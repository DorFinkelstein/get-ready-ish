// The pen for games drawn on a canvas (Flappy Bird, T-Rex Runner): colors from tokens.css and
// slightly unsteady shapes, to match the avatars.

export type Ctx = CanvasRenderingContext2D;
type Rgb = [number, number, number];

/** Theme colors. The canvas must already be on the page, or there is nothing to read. */
export function palette(el: Element, c: Ctx) {
  const css = getComputedStyle(el);
  const rgb = (name: string): Rgb => {
    c.fillStyle = css.getPropertyValue(name).trim();
    const hex = String(c.fillStyle).slice(1); // the canvas turns any notation into #rrggbb
    return [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb;
  };
  const str = (c: Rgb) => `rgb(${c.join(",")})`;
  const mix = (a: Rgb, b: Rgb, t: number) => a.map((v, i) => Math.round(v + (b[i] - v) * t)) as Rgb;
  const raw = {
    ink: rgb("--c-bg"), deep: rgb("--c-bg-deep"), surface: rgb("--c-surface"), raised: rgb("--c-surface-raised"),
    cream: rgb("--c-text"), blue: rgb("--c-border"), strong: rgb("--c-accent-hover"),
    amber: rgb("--c-highlight"), coral: rgb("--c-danger"), tint: rgb("--c-game"),
  };
  const solid = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, str(v)])) as Record<keyof typeof raw, string>;
  const paints = new Map<string, Rgb>();
  const wall = mix(raw.surface, raw.raised, 0.35);
  return {
    ...solid,
    tintDark: str(mix(raw.tint, raw.ink, 0.3)),
    amberDark: str(mix(raw.amber, raw.coral, 0.45)),
    creamDark: str(mix(raw.cream, raw.ink, 0.22)),
    wall: str(wall),
    stripe: str(mix(wall, raw.raised, 0.55)),
    wallInk: str(mix(wall, raw.ink, 0.75)),
    wood: str(mix(raw.ink, raw.raised, 0.45)),
    woodDark: str(mix(raw.ink, raw.raised, 0.2)),
    /** Any other token, with a darker shade of it. */
    paint(token: string) {
      const color = paints.get(token) ?? rgb(token);
      paints.set(token, color);
      return [str(color), str(mix(color, raw.ink, 0.3))] as const;
    },
    /** A color pushed back into the wall, for things you can't bump into. */
    far: (k: keyof typeof raw, t = 0.68) => str(mix(raw[k], wall, t)),
  };
}
export type Palette = ReturnType<typeof palette>;

/** A four-sided shape drawn by a slightly unsteady hand. */
export function quad(c: Ctx, rnd: () => number, x: number, y: number, w: number, h: number, wobble = 1.2, r = 3) {
  const j = () => (rnd() - 0.5) * 2 * wobble;
  const p = [[x + j(), y + j()], [x + w + j(), y + j()], [x + w + j(), y + h + j()], [x + j(), y + h + j()]];
  const bow = [j(), j(), j(), j()];
  const R = Math.min(r, w / 2, h / 2);
  c.beginPath();
  c.moveTo(p[0][0] + R, p[0][1]);
  c.quadraticCurveTo(x + w / 2, y + bow[0], p[1][0] - R, p[1][1]);
  c.quadraticCurveTo(p[1][0], p[1][1], p[1][0], p[1][1] + R);
  c.quadraticCurveTo(x + w + bow[1], y + h / 2, p[2][0], p[2][1] - R);
  c.quadraticCurveTo(p[2][0], p[2][1], p[2][0] - R, p[2][1]);
  c.quadraticCurveTo(x + w / 2, y + h + bow[2], p[3][0] + R, p[3][1]);
  c.quadraticCurveTo(p[3][0], p[3][1], p[3][0], p[3][1] - R);
  c.quadraticCurveTo(x + bow[3], y + h / 2, p[0][0], p[0][1] + R);
  c.quadraticCurveTo(p[0][0], p[0][1], p[0][0] + R, p[0][1]);
  c.closePath();
}

const fixedPaths = new Map<string, Path2D>();
/** For shapes that never change: the path is only read the first time, not on every frame. */
export function fixed(d: string): Path2D {
  let path = fixedPaths.get(d);
  if (!path) fixedPaths.set(d, (path = new Path2D(d)));
  return path;
}

export function shape(c: Ctx, d: string | Path2D, fill: string | null, stroke?: string, width = 3) {
  const path = typeof d === "string" ? new Path2D(d) : d;
  if (fill) {
    c.fillStyle = fill;
    c.fill(path);
  }
  if (stroke) {
    c.strokeStyle = stroke;
    c.lineWidth = width;
    c.stroke(path);
  }
}
