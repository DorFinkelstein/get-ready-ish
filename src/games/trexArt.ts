// Draws T-Rex Runner on a canvas: a toy dinosaur running along the windowsill at night, past the
// potted cacti. Same pen as the avatars; colors come from tokens.css.
import { fixed, palette, quad, shape, type Ctx, type Palette } from "./canvasPen";
import { seeded } from "./flappyWorld";
import { RUN, type Cactus, type TrexWorld } from "./trexWorld";

const SILL = 34; // strip of windowsill below the dino's feet
const MIN_VIEW_H = 190; // tall enough for the highest jump
const DINO_MARGIN = 20; // least space behind the dino
const TOWN_TILE = 900;
const TOWN_H = 210;
const SILL_TILE = 760;
const STRIDE = 132; // distance per two steps; shorter looks like trembling
const PANE = 470; // from one window post to the next

export interface DinoPose {
  height: number; // of the feet
  stride: number; // distance run, for the legs
  running: boolean;
  dead: boolean;
  blink: boolean;
  squash: number; // 0 to 1, just after landing
  paint: number; // 0 is amber, which is always you; 1 to 8 are the others' colors
}

// ---------------------------------------------------------------- outside (drawn once, as tiles)

/** Rooftops, with the ground at the bottom of the tile. */
function drawTown(near: boolean) {
  return (c: Ctx, k: Palette) => {
    const rnd = seeded(near ? 21 : 8);
    const wall = near ? k.far("ink", 0.45) : k.far("surface", 0.1);
    const ink = near ? k.deep : k.ink;
    const lit = k.far("amber", 0.6);
    for (let x = 0; x < TOWN_TILE - 20; ) {
      const w = Math.min(TOWN_TILE - x, (near ? 88 : 62) + rnd() * 52);
      const h = (near ? 62 : 108) + rnd() * (near ? 44 : 78);
      const top = TOWN_H - h;
      const roof = Math.floor(rnd() * 3);
      if (rnd() < 0.6) {
        const cx = x + w * (0.2 + rnd() * 0.2);
        quad(c, rnd, cx, top - 20, 12, 30, 0.8, 2);
        c.fillStyle = wall;
        c.fill();
        c.strokeStyle = ink;
        c.lineWidth = 2.6;
        c.stroke();
      }
      const line = roof === 0
        ? `M${x} ${TOWN_H + 4}V${top + 10}L${x + w / 2} ${top - 18}L${x + w} ${top + 9}V${TOWN_H + 4}z`
        : roof === 1
          ? `M${x} ${TOWN_H + 4}V${top}h${w}V${TOWN_H + 4}z`
          : `M${x} ${TOWN_H + 4}V${top + 8}l${w} -14V${TOWN_H + 4}z`;
      shape(c, line, wall, ink, 2.6);
      if (roof === 1) shape(c, `M${x + w * 0.7} ${top}v-24M${x + w * 0.7 - 9} ${top - 22}h18M${x + w * 0.7 - 6} ${top - 15}h12`, null, ink, 2.2);
      // The near roofs stay dark: the dino and the cacti are right in front of them.
      for (let wy = near ? TOWN_H : top + 20; wy < TOWN_H - 12; wy += 24) {
        for (let wx = x + 13; wx < x + w - 16; wx += 20) {
          if (rnd() > 0.26) continue;
          quad(c, rnd, wx, wy, 8, 11, 0.7, 1);
          c.fillStyle = lit;
          c.fill();
        }
      }
      x += w;
    }
  };
}

function drawSill(c: Ctx, k: Palette) {
  const rnd = seeded(5);
  c.fillStyle = k.raised;
  c.fillRect(0, 0, SILL_TILE, SILL + 2);
  let grain = "";
  for (let i = 0; i < 9; i++) grain += `M${20 + i * 84} ${6 + (i % 3) * 5}q${14 + rnd() * 8}-3 ${34 + rnd() * 16} ${rnd() * 2}`;
  shape(c, grain, null, k.wall, 1.8);
  // Front edge of the board.
  c.fillStyle = k.surface;
  c.fillRect(0, 23, SILL_TILE, SILL);
  shape(c, `M0 23H${SILL_TILE}`, null, k.ink, 2.6);
  // Things people leave on windowsills. All lying flat, nothing that looks like a hurdle.
  shape(c, "M118 12q9-7 20-1-9 7-20 1zM120 12h15", k.far("tint", 0.45), k.ink, 1.8);
  shape(c, "M352 14.5a7 2.6 0 1 0 14 0 7 2.6 0 1 0-14 0z", k.far("amber", 0.35), k.ink, 1.8);
  shape(c, "M560 10q12 7 26 0M566 12.5l-2 3M580 12.5l2 3", null, k.far("cream", 0.5), 2);
  c.fillStyle = k.far("coral", 0.5);
  for (const [x, y] of [[232, 9], [238, 13], [470, 15], [476, 11], [690, 9], [697, 14]]) c.fillRect(x, y, 3, 2);
  shape(c, `M0 0H${SILL_TILE}`, null, k.ink, 3.4);
}

// ---------------------------------------------------------------- cacti

/** One potted cactus. (0,0) is the middle of its foot; it is exactly as tall as what you can hit. */
function drawSmall(c: Ctx, k: Palette, rnd: () => number) {
  const kind = Math.floor(rnd() * 3);
  const body = kind === 2
    ? "M-6.5-9C-9-17-7-27 0-27.5 7-27 9-17 6.5-9z" // round one
    : "M-3.8-9V-31Q-3.5-35 0-35 3.6-35 3.8-31V-9z";
  if (kind < 2) {
    const f = kind ? -1 : 1;
    const arm = `M0-17h${6.2 * f}v-8M0-14h${-6 * f}v-6`;
    shape(c, fixed(arm), null, k.ink, 7);
    shape(c, fixed(arm), null, k.tint, 2.8);
  }
  shape(c, fixed(body), k.tint, k.ink, 2.4);
  shape(c, kind === 2 ? "M-2.5-24q-2 7 0 13M3-24q1.5 7 0 13" : "M.6-30v6M-.4-20v8", null, k.tintDark, 1.8);
  if (kind === 2) shape(c, fixed("M0-27q-5-1-4-5 2.5-1 4 1 1.5-2 4-1 1 4-4 5z"), k.coral, k.ink, 2);
  pot(c, k, 7.5, 11);
}

function drawLarge(c: Ctx, k: Palette, rnd: () => number) {
  const f = rnd() < 0.5 ? -1 : 1;
  const low = 22 + Math.round(rnd() * 4);
  const arm = `M0-${low}h${9 * f}v-13M0-${low + 5}h${-8.8 * f}v-10`;
  shape(c, fixed(arm), null, k.ink, 8.8);
  shape(c, fixed(arm), null, k.tint, 4);
  shape(c, fixed("M-5.2-12V-44Q-5-50 0-50 5-50 5.2-44V-12z"), k.tint, k.ink, 2.6);
  shape(c, fixed("M-1.8-43v10M1.8-37v12M-1.6-28v12"), null, k.tintDark, 1.9);
  if (rnd() < 0.45) shape(c, fixed(`M${9 * f}-${low + 15}q-4-1-3.5-4.5 2.2-.8 3.5 1 1.3-1.8 3.5-1 .5 3.5-3.5 4.5z`), k.coral, k.ink, 1.8);
  pot(c, k, 10, 14);
}

function pot(c: Ctx, k: Palette, half: number, h: number) {
  shape(c, fixed(`M${-half + 1} ${-h + 3}h${half * 2 - 2}L${half - 2.5} 0H${-half + 2.5}z`), k.amberDark, k.ink, 2.4);
  shape(c, fixed(`M${-half}-${h}h${half * 2}v3.6h${-half * 2}z`), k.amberDark, k.ink, 2.2);
}

function drawCacti(c: Ctx, k: Palette, group: Cactus, x: number) {
  const rnd = seeded(group.index * 7919 + 17);
  const each = group.width / group.count;
  c.globalAlpha = 0.35;
  c.fillStyle = k.deep;
  c.beginPath();
  c.ellipse(x + group.width / 2 + 3, 3, group.width / 2 + 3, 3.4, 0, 0, 7);
  c.fill();
  c.globalAlpha = 1;
  for (let i = 0; i < group.count; i++) {
    c.save();
    c.translate(x + each * (i + 0.5), 0);
    (group.kind === "small" ? drawSmall : drawLarge)(c, k, rnd);
    c.restore();
  }
}

// ---------------------------------------------------------------- the dino

const BODY = "M22.5 7Q23 .5 29.5 .5L38.5 .8Q44.5 1 44.5 7L44.3 11.5Q44 15.5 39 15.6L33.5 16Q34.6 26 29.5 32 25 37.5 17 37 8.5 36 5 29 .6 23 .2 15 .4 11.5 3.2 14 6.5 20.5 11.5 20.6 18 20.5 20.6 15 22.3 11 22.5 7z";

function drawLeg(c: Ctx, k: Palette, hip: number, fill: string, foot: [number, number]) {
  const [fx, fy] = foot;
  const leg = `M${hip} 33Q${hip + 2.5} ${(33 + fy) / 2} ${hip + fx} ${fy}h3.6`;
  shape(c, leg, null, k.ink, 8.6);
  shape(c, leg, null, fill, 3.8);
}

/** (x, 0) is the dino's left edge at ground level. */
function drawDino(c: Ctx, k: Palette, x: number, pose: DinoPose, calm: boolean) {
  const [skin, shade] = pose.paint ? k.paint(`--c-car-${pose.paint}`) : [k.amber, k.amberDark];
  const air = pose.height > 0;
  c.save();
  c.translate(x, -pose.height - RUN.dinoHeight);
  if (pose.squash > 0) {
    c.translate(20, RUN.dinoHeight);
    c.scale(1 + pose.squash * 0.08, 1 - pose.squash * 0.1);
    c.translate(-20, -RUN.dinoHeight);
  }
  // Legs take turns: back along the ground, then lifted forward.
  const turn = (pose.stride / STRIDE) * Math.PI * 2;
  const foot = (phase: number): [number, number] => {
    if (air) return phase ? [4, 39.5] : [-3, 41];
    if (!pose.running) return [0, 42.7];
    return [Math.cos(phase + turn) * 7, 42.7 - Math.max(0, -Math.sin(phase + turn)) * 7];
  };
  // A waddle: the body rises smoothly on every step and rocks back and forth once per two steps.
  const walking = pose.running && !air;
  const bob = walking ? 1 - Math.cos(turn * 2) : 0; // 0 to 2
  const rock = walking ? Math.sin(turn + 0.6) * (calm ? 0.03 : 0.1) : air ? -0.07 : 0;
  drawLeg(c, k, 20.5, shade, foot(Math.PI));
  c.save();
  c.translate(17, 33 - bob); // around the hips, so the legs stay attached
  c.rotate(rock);
  c.translate(-17, -33);
  // Spikes down the back, tucked behind the body.
  shape(c, fixed("M22.5 5l-5.5 2 4.5 4zM21 12l-6 1.5 4 4.5zM14.5 18l-5-1.5 1 5.5z"), pose.paint === 2 ? k.cream : k.coral, k.ink, 2.2);
  shape(c, fixed(BODY), skin);
  c.save();
  c.clip(fixed(BODY));
  shape(c, fixed("M36 15Q26 18 25.5 26 25 33 15 39L36 40z"), k.cream);
  c.restore();
  shape(c, fixed(BODY), null, k.ink, 2.7);
  // Tiny arm.
  const reach = air ? -2.5 : walking ? Math.sin(turn) * 2 : 0; // swings along
  const arm = `M28 23.5q4-1 6.8 ${1 + reach}`;
  shape(c, arm, null, k.ink, 6);
  shape(c, arm, null, skin, 2);
  // Face.
  if (pose.dead) {
    shape(c, fixed("M29.5 4l5 5M34.5 4l-5 5"), null, k.ink, 2.2);
    shape(c, fixed("M37 12.5q2.5-2.5 5.5-.5"), null, k.ink, 2);
  } else {
    shape(c, fixed("M36 11.3q4 1 8-.8"), null, k.ink, 2);
    if (pose.blink) shape(c, fixed("M29.8 6.5h4.4"), null, k.ink, 2);
    else {
      c.fillStyle = k.ink;
      c.beginPath();
      c.ellipse(32, 6.5, 2.2, 2.5, 0, 0, 7);
      c.fill();
      c.fillStyle = k.cream;
      c.beginPath();
      c.arc(32.8, 5.6, 0.8, 0, 7);
      c.fill();
    }
  }
  c.fillStyle = k.ink;
  c.beginPath();
  c.arc(41.3, 5, 0.9, 0, 7);
  c.fill();
  c.globalAlpha = 0.55;
  c.fillStyle = k.coral;
  c.beginPath();
  c.ellipse(31, 11.8, 2.4, 1.4, 0, 0, 7);
  c.fill();
  c.globalAlpha = 1;
  c.restore();
  drawLeg(c, k, 13.5, skin, foot(0));
  // Hide the top of the near leg's outline, so it grows out of the body.
  c.fillStyle = skin;
  c.beginPath();
  c.ellipse(14.5, 31 - bob, 5, 3.6, 0, 0, 7);
  c.fill();
  c.restore();
}

// ---------------------------------------------------------------- scene

export interface SceneFrame {
  world: TrexWorld;
  distance: number; // smoothed between steps
  scenery: number; // how far the view outside has scrolled
  dino: DinoPose;
}

export function createScene(canvas: HTMLCanvasElement, calm: boolean) {
  const c = canvas.getContext("2d")!;
  let k: Palette;
  let scale = 1;
  let viewW = 500;
  let viewH = 300;
  let towns: { img: HTMLCanvasElement; speed: number }[] = [];
  let sill: HTMLCanvasElement;

  const tile = (width: number, height: number, paint: (c: Ctx, k: Palette) => void) => {
    const img = document.createElement("canvas");
    img.width = Math.ceil(width * scale);
    img.height = Math.ceil(height * scale);
    const t = img.getContext("2d")!;
    t.scale(img.width / width, img.height / height);
    t.lineJoin = t.lineCap = "round";
    paint(t, k);
    return img;
  };
  const strip = (img: HTMLCanvasElement, width: number, height: number, y: number, offset: number) => {
    for (let x = -(offset % width); x < viewW; x += width) c.drawImage(img, x, y, width + 0.5, height);
  };

  return {
    /**
     * Match the canvas to its box. On any screen you see equally far ahead of the dino, so nobody gets
     * more warning than the others: spare width goes behind it, spare height becomes sky.
     */
    resize() {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = Math.round(canvas.clientWidth * dpr);
      const h = Math.round(canvas.clientHeight * dpr);
      if (!w || !h || (canvas.width === w && canvas.height === h && towns.length)) return;
      // Not any earlier: a guest's game can start before its screen is on the page.
      k ??= palette(canvas, c);
      canvas.width = w;
      canvas.height = h;
      scale = Math.min(w / (DINO_MARGIN + RUN.ahead), h / MIN_VIEW_H);
      viewW = w / scale;
      viewH = h / scale;
      towns = [
        { img: tile(TOWN_TILE, TOWN_H, drawTown(false)), speed: calm ? 0 : 0.05 },
        { img: tile(TOWN_TILE, TOWN_H, drawTown(true)), speed: calm ? 0 : 0.12 },
      ];
      sill = tile(SILL_TILE, SILL, drawSill);
    },

    draw({ world, distance, scenery, dino }: SceneFrame) {
      if (!towns.length) return;
      const ground = viewH - SILL;
      const dinoX = viewW - RUN.ahead;
      c.setTransform(scale, 0, 0, scale, 0, 0);
      c.lineJoin = c.lineCap = "round";

      // Night outside: stars and a moon that don't move, the town behind them does, slowly.
      c.fillStyle = k.ink;
      c.fillRect(0, 0, viewW, viewH);
      c.fillStyle = k.far("cream", 0.3);
      const rnd = seeded(3);
      for (let i = 0; i < 26; i++) {
        c.beginPath();
        c.arc(rnd() * viewW, 18 + rnd() * Math.max(60, ground - 120), 0.8 + rnd() * 1.1, 0, 7);
        c.fill();
      }
      c.save();
      c.translate(viewW - 92, Math.max(26, ground - 285));
      shape(c, fixed("M20 0a24 24 0 1 0 14 43 29 29 0 0 1-14-43z"), k.far("amber", 0.3));
      c.restore();
      const sunk = Math.min(64, Math.max(0, 340 - viewH) * 0.6); // keep some sky in a low, wide view
      for (const t of towns) strip(t.img, TOWN_TILE, TOWN_H, ground - TOWN_H + sunk, scenery * t.speed);

      // The window itself: posts sliding by and a rail along the top. Kept dim, they're not obstacles.
      const frame = `M-5 5H${viewW + 5}`;
      let posts = "";
      for (let x = PANE - ((scenery * (calm ? 0 : 0.5)) % PANE); x < viewW + 12; x += PANE) posts += `M${x} 0V${ground}`;
      for (const d of [posts, frame]) {
        c.lineCap = "butt";
        shape(c, d, null, k.deep, 15);
        shape(c, d, null, k.wall, 10);
      }
      c.lineCap = "round";

      strip(sill, SILL_TILE, SILL, ground, scenery);

      c.save();
      c.translate(0, ground);
      for (const group of world.cacti) {
        const x = group.x - distance + dinoX;
        if (x > viewW + 10) break;
        if (x > -group.width - 12) drawCacti(c, k, group, x);
      }
      // Shadow: shows how high you are.
      const up = Math.min(1, dino.height / 90);
      c.globalAlpha = 0.45 - up * 0.25;
      c.fillStyle = k.deep;
      c.beginPath();
      c.ellipse(dinoX + 19, 3, 18 - up * 7, 3.6, 0, 0, 7);
      c.fill();
      c.globalAlpha = 1;
      drawDino(c, k, dinoX, dino, calm);
      c.restore();
    },
  };
}
