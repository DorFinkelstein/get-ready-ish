// Draws Flappy Bird on a canvas: a bird loose in the living room at night. Same hand as the
// avatars: navy pen outline, flat palette fills, edges a little uneven. Colors come from tokens.css.
import { seeded, WORLD, type FlappyWorld, type Pipe } from "./flappyWorld";

const FLOOR = 42; // strip of floor below the play area
const VIEW_H = WORLD.height + FLOOR;
const WALL_TILE = 1080;
const ROOM_TILE = 1240;
const BOARD_TILE = 480;

type Ctx = CanvasRenderingContext2D;
type Rgb = [number, number, number];

export interface BirdPose {
  y: number;
  angle: number; // radians, positive is nose-down
  sinceFlap: number; // ms
  diving: boolean;
  dead: boolean;
}

interface Feather {
  x: number; y: number; vx: number; vy: number; a: number; va: number; life: number; cream: boolean;
}

/** Theme colors. The canvas must already be on the page, or there is nothing to read. */
function palette(el: Element, c: Ctx) {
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
    /** A color pushed back into the wall, for things you can't bump into. */
    far: (k: keyof typeof raw, t = 0.68) => str(mix(raw[k], wall, t)),
  };
}
type Palette = ReturnType<typeof palette>;

/** A four-sided shape drawn by a slightly unsteady hand. */
function quad(c: Ctx, rnd: () => number, x: number, y: number, w: number, h: number, wobble = 1.2, r = 3) {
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

function shape(c: Ctx, d: string, fill: string | null, stroke?: string, width = 3) {
  const path = new Path2D(d);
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

// ---------------------------------------------------------------- the room (drawn once, as tiles)

function drawWall(c: Ctx, k: Palette) {
  const rnd = seeded(11);
  const ink = k.wallInk;
  c.fillStyle = k.wall;
  c.fillRect(0, 0, WALL_TILE, VIEW_H);
  // Wallpaper: hand-ruled stripes, 60 apart so the tile repeats cleanly.
  c.strokeStyle = k.stripe;
  for (let x = 30; x < WALL_TILE; x += 60) {
    for (const [dx, width] of [[0, 9], [10, 1.6]]) {
      c.lineWidth = width;
      c.beginPath();
      c.moveTo(x + dx, -4);
      c.quadraticCurveTo(x + dx + rnd() * 3 - 1.5, 260, x + dx, VIEW_H);
      c.stroke();
    }
  }
  const box = (x: number, y: number, w: number, h: number, fill: string, r = 3, width = 3) => {
    quad(c, rnd, x, y, w, h, 1.3, r);
    c.fillStyle = fill;
    c.fill();
    c.strokeStyle = ink;
    c.lineWidth = width;
    c.stroke();
  };

  // Window with the night outside.
  box(96, 92, 190, 226, k.far("cream", 0.72), 6);
  box(110, 106, 162, 198, k.ink);
  c.save();
  c.clip();
  shape(c, "M232 136a24 24 0 1 0 14 43 29 29 0 0 1-14-43z", k.far("amber", 0.35));
  c.fillStyle = k.far("cream", 0.35);
  for (const [x, y, r] of [[134, 132, 2], [166, 160, 1.5], [142, 196, 1.6], [204, 214, 1.8], [178, 122, 1.4], [252, 224, 1.5]]) {
    c.beginPath();
    c.arc(x, y, r, 0, 7);
    c.fill();
  }
  shape(c, "M104 310v-38l20-2v-16l22-1v18l20 1v-30l14-9 15 10v30l22-1v-14l26 1v16l34-1v40z", k.wall);
  c.fillStyle = k.far("amber", 0.4);
  for (const [x, y] of [[132, 262], [176, 252], [186, 266], [228, 268], [150, 284], [236, 284]]) c.fillRect(x, y, 5, 6);
  c.restore();
  shape(c, "M191 108L192 302M112 206L270 205", null, k.far("cream", 0.72), 7);
  box(86, 314, 210, 14, k.far("cream", 0.66), 4);

  // The family portrait: a teapot.
  shape(c, "M434 118L458 94 484 119", null, ink, 2);
  box(400, 118, 118, 138, k.far("amber", 0.6), 4);
  box(414, 132, 90, 110, k.far("deep", 0.3), 2);
  const pot = k.far("coral", 0.5);
  shape(c, "M484 178q16-2 12 14-3 12-18 12M436 190q-12-1-13-17", null, ink, 8.5);
  shape(c, "M484 178q16-2 12 14-3 12-18 12M436 190q-12-1-13-17", null, pot, 3.5);
  shape(c, "M452 165q0-9 7-9t7 9z", pot, ink);
  shape(c, "M433 180q3-16 26-16 24 0 27 17 2 30-27 31-28 0-26-32z", pot, ink);
  c.fillStyle = ink;
  for (const x of [452, 468]) {
    c.beginPath();
    c.arc(x, 185, 2.6, 0, 7);
    c.fill();
  }
  shape(c, "M456 194q4 3 8 0", null, ink, 2.4);

  // Clock, a little past everyone's bedtime.
  shape(c, "M636 122c24-1 41 15 41 39 1 24-17 41-41 41-23 0-40-17-40-40 0-24 16-40 40-40z", k.far("blue", 0.62), ink);
  shape(c, "M636 133c17 0 30 12 30 28 0 18-13 30-30 30s-29-13-29-29c0-17 12-29 29-29z", k.far("cream", 0.62), ink, 2.4);
  shape(c, "M636 162l-1-19M636 162l-13-6", null, ink);

  // Shelf with a plant, some books and a mug.
  shape(c, "M798 248l-1 18 14-18M956 248l1 18-14-18", null, ink);
  box(770, 236, 214, 13, k.far("strong", 0.6));
  shape(c, "M812 208C794 203 786 187 790 172c15 4 22 18 22 36zM812 208c17-5 24-19 19-35-14 4-20 17-19 35zM812 207c-6-14-4-31 0-44 6 13 6 30 0 44z", k.far("blue", 0.6), ink, 2.6);
  shape(c, "M796 206h33l-5 29h-23z", k.far("cream", 0.62), ink);
  let x = 854;
  for (const [col, w, hgt] of [["coral", 14, 52], ["blue", 12, 46], ["cream", 16, 56], ["strong", 13, 49]] as const) {
    box(x, 235 - hgt, w, hgt, k.far(col, 0.62), 2, 2.6);
    shape(c, `M${x + 3} ${245 - hgt}h${w - 6}`, null, ink, 1.8);
    x += w + 1;
  }
  shape(c, "M958 214q12-1 11 7t-12 7", null, ink);
  box(932, 208, 27, 27, k.far("tint", 0.62), 5);

  // Skirting board.
  c.fillStyle = k.stripe;
  c.fillRect(0, WORLD.height - 22, WALL_TILE, 30);
  shape(c, `M0 ${WORLD.height - 22}H${WALL_TILE}`, null, ink, 2.4);
}

/** Furniture standing in front of the wall, still well behind the action. */
function drawRoom(c: Ctx, k: Palette) {
  const ink = k.wallInk;
  const F = WORLD.height;
  // Lamp light first, so the lamp sits on top of it.
  const glow = c.createRadialGradient(560, 310, 10, 560, 310, 170);
  glow.addColorStop(0, k.amber);
  glow.addColorStop(1, "rgb(255 193 69 / 0)");
  c.globalAlpha = 0.13;
  c.fillStyle = glow;
  c.fillRect(380, 130, 360, 360);
  c.globalAlpha = 1;
  shape(c, `M560 330v${F - 340}`, null, ink, 10);
  shape(c, `M560 330v${F - 340}`, null, k.far("cream", 0.7), 4);
  shape(c, `M532 ${F}q2-13 28-13t29 13z`, k.far("blue", 0.6), ink);
  shape(c, "M533 276q27-4 54 0l19 57q-46 6-92 0z", k.far("amber", 0.66), ink);

  // Sofa with two cushions.
  const sofa = k.far("strong", 0.74);
  shape(c, `M120 ${F - 6}v7M372 ${F - 6}v7`, null, ink, 9);
  shape(c, `M112 ${F - 112}q4-24 34-24 100-5 202 0 29 0 32 25l2 60H110z`, sofa, ink);
  shape(c, `M246 ${F - 136}q-3 40 0 72`, null, ink, 2.6);
  shape(c, `M114 ${F - 62}q66-7 132-1 66-6 134 1l-1 32H114z`, k.far("blue", 0.78), ink);
  shape(c, `M246 ${F - 63}v32`, null, ink, 2.6);
  shape(c, `M152 ${F - 106}q22-6 42 1-4 20 1 42-21 5-43-1 4-21 0-42z`, k.far("coral", 0.7), ink);
  shape(c, `M312 ${F - 98}q18-9 36-4 1 18 9 33-18 8-36 4-2-18-9-33z`, k.far("tint", 0.72), ink);
  shape(c, `M84 ${F - 4}v-62q0-23 21-23t21 23v28h242v-28q0-23 21-23t21 23l-1 62z`, sofa, ink);

  // TV on its stand.
  shape(c, `M846 ${F}l-12-1v-46h236v47z`, k.far("surface", 0.1), ink);
  shape(c, `M952 ${F - 45}v42M922 ${F - 24}h14M968 ${F - 24}h14`, null, ink, 2.6);
  shape(c, `M930 ${F - 46}l4-18h38l4 18z`, k.far("deep", 0.3), ink);
  shape(c, `M866 ${F - 164}q86-5 174 0l2 100q-88 5-177 0z`, k.deep, ink);
  shape(c, `M876 ${F - 154}q76-4 154 0l1 81q-77 4-156 0z`, k.far("strong", 0.62));
  shape(c, `M890 ${F - 142}l26 1-34 44-1-30zM930 ${F - 141}l12 1-50 60-10-1z`, k.far("blue", 0.66));
}

function drawBoards(c: Ctx, k: Palette) {
  const rnd = seeded(5);
  const y = WORLD.height;
  c.fillStyle = k.wood;
  c.fillRect(0, y, BOARD_TILE, FLOOR + 2);
  let lines = `M0 ${y + 18}H${BOARD_TILE}`;
  for (let x = 40; x < BOARD_TILE; x += 120) lines += `M${x} ${y}l1 18M${x + 60} ${y + 18}l-1 26`;
  shape(c, lines, null, k.woodDark, 2.4);
  let grain = "";
  for (let i = 0; i < 7; i++) grain += `M${12 + i * 66} ${y + (i % 2 ? 29 : 9)}q12-3 26 ${rnd() * 2}`;
  shape(c, grain, null, k.woodDark, 1.6);
  shape(c, `M0 ${y}H${BOARD_TILE}`, null, k.ink, 3.4);
}

// ---------------------------------------------------------------- obstacles

function drawBooks(c: Ctx, k: Palette, pipe: Pipe, x: number) {
  const rnd = seeded(pipe.index * 7919 + 3);
  const colors = [k.blue, k.coral, k.strong, k.cream];
  let last = -1;
  for (let y = pipe.bottom, h = 0; y < WORLD.height; y += h) {
    const top = y === pipe.bottom;
    h = 17 + Math.round(rnd() * 11);
    // The top book is exactly as wide as what you can hit; the rest are stacked a bit sloppily.
    const w = WORLD.pipeWidth + (top ? 0 : Math.round(rnd() * 8) - 5);
    const bx = x + (WORLD.pipeWidth - w) / 2 + (top ? 0 : (rnd() - 0.5) * 6);
    let n = Math.floor(rnd() * colors.length);
    if (n === last) n = (n + 1) % colors.length;
    last = n;
    const col = colors[n];
    quad(c, rnd, bx, y, w, h, 0.8, 4);
    c.fillStyle = col;
    c.fill();
    c.strokeStyle = k.ink;
    c.lineWidth = 3;
    c.stroke();
    if (rnd() < 0.34 && col !== k.cream) {
      // Pages facing us, between two covers.
      const px = rnd() < 0.5 ? bx - 1 : bx + 6;
      const pw = w - 5;
      c.fillStyle = k.cream;
      c.fillRect(px, y + 4.5, pw, h - 9);
      let pages = "";
      for (let ly = y + 8; ly < y + h - 6; ly += 3) pages += `M${px + 3 + rnd() * 5} ${ly}L${px + pw - 2 - rnd() * 7} ${ly + rnd() - 0.5}`;
      shape(c, pages, null, k.creamDark, 1.2);
      shape(c, `M${px} ${y + 4.5}h${pw}M${px} ${y + h - 4.5}h${pw}`, null, k.ink, 2);
    } else {
      // Spine facing us: two bands and a title.
      c.fillStyle = col === k.cream ? k.coral : col === k.coral ? k.cream : k.amber;
      c.fillRect(bx + 7, y + 1.5, 4, h - 3);
      c.fillRect(bx + w - 11, y + 1.5, 4, h - 3);
      const tl = 9 + rnd() * 7;
      shape(c, `M${bx + w / 2 - tl} ${y + h / 2}q${tl} -1 ${tl * 2} ${rnd() - 0.5}`, null, col === k.strong ? k.cream : k.ink, 2.2);
    }
  }
}

function drawCurtain(c: Ctx, k: Palette, pipe: Pipe, x: number, sway: number) {
  const rnd = seeded(pipe.index * 104729 + 9);
  const w = WORLD.pipeWidth;
  const hem = pipe.top - 9;
  const cx = x + w / 2;
  // Fringe, tucked behind the hem.
  let fringe = "";
  for (let i = 0; i < 8; i++) {
    fringe += `M${x + 4.5 + (i * (w - 9)) / 7 + sway} ${hem}L${x + 4.5 + (i * (w - 9)) / 7 + sway * 1.3} ${pipe.top - 3.5 - (i % 3 === 1 ? 1 : 0)}`;
  }
  shape(c, fringe, null, k.ink, 6.5);
  shape(c, fringe, null, k.amber, 3);
  // Gathered at the rail, wider at the hem.
  const l = x + 1 + sway, r = x + w - 1 + sway;
  const body = `M${cx - 22} -6C${cx - 23} ${hem * 0.45} ${l - sway * 0.6} ${hem * 0.75} ${l} ${hem}Q${cx + sway} ${hem + 2} ${r} ${hem}C${r - sway * 0.6} ${hem * 0.75} ${cx + 23} ${hem * 0.45} ${cx + 22} -6z`;
  shape(c, body, k.tint);
  // Folds: soft dark wedges, then pen lines that stop before the hem.
  for (const f of [-13, 3, 17]) {
    const t = cx + f * 0.8, b = cx + f * 1.25 + sway;
    shape(c, `M${t} -4Q${cx + f * 0.9 + 3} ${hem * 0.6} ${b + 5} ${hem}L${b - 2} ${hem}Q${cx + f * 0.9 - 1} ${hem * 0.6} ${t} -4z`, k.tintDark);
    const until = 0.68 + rnd() * 0.2;
    shape(c, `M${t - 1} 10Q${cx + f * 0.85} ${hem * 0.5} ${cx + f * 1.1 + sway * until} ${hem * until}`, null, k.ink, 2.2);
  }
  shape(c, body, null, k.ink, 3);
  shape(c, `M${l + 1} ${hem - 9}Q${cx + sway} ${hem - 7} ${r - 1} ${hem - 9}`, null, k.ink, 2.2);
}

// ---------------------------------------------------------------- the bird

/** Wing angle over one flap: snaps up, sweeps down hard, settles. Positive is up. */
function wingAngle(ms: number, diving: boolean) {
  const keys = [[0, 0.15], [55, 0.9], [165, -1.0], [250, -0.35], [340, 0.1]];
  for (let i = 1; i < keys.length; i++) {
    const [from, a] = keys[i - 1], [to, b] = keys[i];
    if (ms > to) continue;
    const t = (ms - from) / (to - from);
    return a + (b - a) * t * t * (3 - 2 * t);
  }
  // Swept back in the wind on the way down.
  return 0.1 + (diving ? Math.min(0.45, (ms - 340) / 500) : 0);
}

const BIRD_SIZE = 1.15; // a little bigger than what can hit things, so close calls go your way
const BODY = "M-16 2C-17-10-7-16 3-15.5 13-15 18-8 17.5 1 17 11 8 15.5-2 15-10 14.6-15.6 10-16 2z";

function drawBird(c: Ctx, k: Palette, x: number, pose: BirdPose) {
  const t = pose.sinceFlap;
  // A small squash as the wings push down.
  const push = !pose.dead && t < 240 ? Math.sin((t / 240) * Math.PI) : 0;
  c.save();
  c.translate(x, pose.y);
  c.rotate(pose.angle);
  c.scale(BIRD_SIZE * (1 + push * 0.05), BIRD_SIZE * (1 - push * 0.07));
  // Tail: two feathers that follow the wingbeat a little.
  c.save();
  c.translate(-13, 3);
  c.rotate(-push * 0.22);
  shape(c, "M3-5L-9-11q-3 4 0 8-5 1-5 6 7 5 16 1z", k.amberDark, k.ink, 2.8);
  c.restore();
  shape(c, "M2-15q-1-6-6-6M5-15.5q0-6-2-9M8-15q2-4 4-5", null, k.ink, 2.8); // tuft
  shape(c, "M14 1.5q7 1 9 2-2 4-9 4z", k.coral, k.ink, 2.6); // beak, lower then upper
  shape(c, "M14-5.5Q22-4 27 .5 25 3 14 3z", k.coral, k.ink, 2.8);
  shape(c, BODY, k.amber);
  c.save();
  c.clip(new Path2D(BODY));
  shape(c, "M-9 18Q-4 5 8 5q8 0 11 5v10z", k.cream); // belly
  c.restore();
  shape(c, BODY, null, k.ink, 2.8);
  // Face.
  if (pose.dead) {
    shape(c, "M4.5-8.5l5.6 5.6M10.1-8.5L4.5-2.9", null, k.ink, 2.5);
  } else {
    c.fillStyle = k.ink;
    c.beginPath();
    c.ellipse(7.5, -5.5, 2.7, 3, 0, 0, 7);
    c.fill();
    c.fillStyle = k.cream;
    c.beginPath();
    c.arc(8.4, -6.6, 0.95, 0, 7);
    c.fill();
    if (pose.diving) shape(c, "M3.5-11.5l6 1.6", null, k.ink, 2.2); // concentrating
  }
  c.globalAlpha = 0.55;
  c.fillStyle = k.coral;
  c.beginPath();
  c.ellipse(8, 1.4, 2.8, 1.7, 0, 0, 7);
  c.fill();
  c.globalAlpha = 1;
  // Wing: three feathers, hinged at the shoulder.
  c.translate(0, 1.5);
  c.rotate(pose.dead ? -0.7 : wingAngle(t, pose.diving));
  shape(c, "M1-4.5C-5-8.5-13-7-20-2.5q-.5 4.5 4.5 4.3.3 4.2 5 3.6 1 3.4 5.2 2.2C1 6.5 4.5 0 1-4.5z", k.cream, k.ink, 2.6);
  shape(c, "M-14 1.2q3-.2 5-1.6M-9.5 4.8q3-.6 4.8-2.4", null, k.ink, 1.8);
  c.restore();
}

// ---------------------------------------------------------------- scene

export interface SceneFrame {
  world: FlappyWorld;
  distance: number; // smoothed between steps
  scenery: number; // distance across all runs, so the room doesn't jump on a retry
  bird: BirdPose;
  now: number; // ms
}

export function createScene(canvas: HTMLCanvasElement, calm: boolean) {
  const c = canvas.getContext("2d")!;
  let k: Palette;
  let scale = 1;
  let viewW = 400;
  let layers: { img: HTMLCanvasElement; width: number; speed: number }[] = [];
  let boards: HTMLCanvasElement;
  let feathers: Feather[] = [];
  let lastNow = 0;

  const birdX = () => Math.min(170, viewW * 0.27);

  const tile = (width: number, paint: (c: Ctx, k: Palette) => void) => {
    const img = document.createElement("canvas");
    img.width = Math.ceil(width * scale);
    img.height = Math.ceil(VIEW_H * scale);
    const t = img.getContext("2d")!;
    t.scale(img.width / width, img.height / VIEW_H);
    t.lineJoin = t.lineCap = "round";
    paint(t, k);
    return img;
  };

  const strip = (img: HTMLCanvasElement, width: number, offset: number) => {
    for (let x = -(offset % width); x < viewW; x += width) c.drawImage(img, x, 0, width + 0.5, VIEW_H);
  };

  return {
    /** How much of the course fits on screen, so there are always pipes to show. */
    visible: () => viewW,

    /** Match the canvas to its box. Everything is drawn in world units, scaled by height. */
    resize() {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = Math.round(canvas.clientWidth * dpr);
      const h = Math.round(canvas.clientHeight * dpr);
      if (!w || !h || (canvas.width === w && canvas.height === h && layers.length)) return;
      // Not any earlier: a guest's game can start before its screen is on the page.
      k ??= palette(canvas, c);
      canvas.width = w;
      canvas.height = h;
      scale = h / VIEW_H;
      viewW = w / scale;
      layers = [
        { img: tile(WALL_TILE, drawWall), width: WALL_TILE, speed: calm ? 0 : 0.16 },
        { img: tile(ROOM_TILE, drawRoom), width: ROOM_TILE, speed: calm ? 0 : 0.34 },
      ];
      boards = tile(BOARD_TILE, drawBoards);
    },

    /** Feathers everywhere. */
    burst(y: number) {
      if (calm) return;
      feathers = Array.from({ length: 7 }, (_, i) => ({
        x: birdX(), y, vx: (Math.random() - 0.65) * 190, vy: -60 - Math.random() * 130,
        a: Math.random() * 6, va: (Math.random() - 0.5) * 9, life: 1, cream: i % 2 === 0,
      }));
    },

    draw({ world, distance, scenery, bird, now }: SceneFrame) {
      if (!layers.length) return;
      const dt = Math.min(0.05, (now - lastNow) / 1000);
      lastNow = now;
      const bx = birdX();
      c.setTransform(scale, 0, 0, scale, 0, 0);
      c.lineJoin = c.lineCap = "round";
      for (const l of layers) strip(l.img, l.width, scenery * l.speed);

      const shown = world.pipes
        .map((p) => ({ p, x: p.x - distance + bx }))
        .filter(({ x }) => x > -WORLD.pipeWidth - 12 && x < viewW + 12);
      for (const { p, x } of shown) {
        drawCurtain(c, k, p, x, calm ? 0 : Math.sin(now / 700 + p.index * 1.7) * 1.6);
        drawBooks(c, k, p, x);
      }
      // Curtain rail along the ceiling, with rings.
      const rail = `M-5 7H${viewW + 5}`;
      shape(c, rail, null, k.ink, 9);
      shape(c, rail, null, k.creamDark, 4);
      for (const { x } of shown) {
        for (const i of [-18, -6, 6, 18]) {
          c.beginPath();
          c.arc(x + WORLD.pipeWidth / 2 + i, 8, 4.2, 0, 7);
          c.strokeStyle = k.ink;
          c.lineWidth = 4.6;
          c.stroke();
          c.strokeStyle = k.amber;
          c.lineWidth = 2;
          c.stroke();
        }
      }
      strip(boards, BOARD_TILE, scenery);

      // Shadow on the floor: shows how high you are.
      const height = 1 - bird.y / WORLD.height;
      c.globalAlpha = 0.45 - height * 0.25;
      c.fillStyle = k.deep;
      c.beginPath();
      c.ellipse(bx, WORLD.height + 9, 17 - height * 7, 4, 0, 0, 7);
      c.fill();
      c.globalAlpha = 1;

      drawBird(c, k, bx, bird);

      feathers = feathers.filter((f) => f.life > 0);
      for (const f of feathers) {
        f.vy += 260 * dt;
        f.x += f.vx * dt;
        f.y += f.vy * dt;
        f.a += f.va * dt;
        f.life -= dt * 0.9;
        c.save();
        c.translate(f.x, f.y);
        c.rotate(f.a);
        c.globalAlpha = Math.max(0, Math.min(1, f.life * 2));
        shape(c, "M-8 0Q-2-6 8-1 1 5-8 0z", f.cream ? k.cream : k.amber, k.ink, 2);
        shape(c, "M-12 1L3-1", null, k.ink, 1.4);
        c.restore();
      }
    },
  };
}
