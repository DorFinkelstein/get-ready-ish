// Art for Clicker Race, as inline SVG in the avatars' style: wind-up toy cars with sewing-button
// wheels, racing over a wooden floor marked out with masking tape. Colors are in games.css.
import { svg } from "../core/dom";
import { avatarSvg, type AvatarId } from "../ui/avatars";
import { seeded } from "./flappyWorld";

const wheel = (x: number) => `
  <g class="ck-wheel" data-x="${x}">
    <circle class="ln ck-tyre" r="12.5"/>
    <circle class="ln-thin ck-hub" r="7.6"/>
    <circle class="f-ink" cx="-2.5" cy="-2.6" r="1.5"/><circle class="f-ink" cx="2.6" cy="-2.4" r="1.5"/>
    <circle class="f-ink" cx="-2.4" cy="2.6" r="1.5"/><circle class="f-ink" cx="2.5" cy="2.5" r="1.5"/>
  </g>`;

/** Four toys. The driver sits behind these shapes, so each has a cockpit edge around x 34 to 78. */
const BODIES = [
  // Beetle
  `<path class="ln ck-paint" d="M5 63C2 45 12 36 29 37q27 5 52 1 27 0 33 18l1 8-4 5H9z"/>
   <path class="ck-shade" d="M7 61q50 5 106-1l1 4-4 4H10z"/>
   <path class="ln-thin" d="M33 40q-3 13 1 26M80 40q4 12 1 26M70 47h6"/>
   <circle class="ln f-amber" cx="107" cy="51" r="5"/>`,
  // Racer, with a fin and a number
  `<path class="ln ck-paint" d="M13 47L3 27l17 1 13 15z"/>
   <path class="ln ck-paint" d="M6 60q2-16 20-18l58-1q26 5 34 21l-4 7H10z"/>
   <path class="ck-shade" d="M8 61q50 5 107 1l-3 6H11z"/>
   <path class="ln f-cream" d="M49 54c0-7 6-9 10-9 6 0 9 4 9 9 0 6-4 9-10 9-5 0-9-3-9-9z"/>
   <text class="ck-number" x="58.5" y="59.5" text-anchor="middle">#</text>
   <path class="ln-thin" d="M84 45q12 4 20 12"/>`,
  // Crate: planks and nails
  `<path class="ln ck-paint" d="M8 38l68-2 1 12 28 2q10 3 10 13l-2 6H10z"/>
   <path class="ck-shade" d="M9 59l105 1-2 8H11z"/>
   <path class="ln-thin" d="M9 48.500l67-.5M10 58.500l66-.5M77 48l-1 20"/>
   <path class="ln-thin" d="M15 43.300v.1M70 42.300v.1M15 53.500v.1M70 53v.1M15 63.500v.1M70 63v.1"/>
   <circle class="ln f-amber" cx="107" cy="56" r="4.500"/>`,
  // Slipper
  `<path class="ln ck-paint" d="M6 66q-4-25 8-33 12-3 19 6 8 5 22 4 10-12 30-9 29 4 31 24l-1 10H9z"/>
   <path class="ln f-cream" d="M5 62q55 5 111-1 3 8-3 9H9q-5-2-4-8z"/>
   <path class="ln f-cream" d="M82 33c5-5 12-3 13 2 5 2 4 9-1 10-3 4-10 3-12-1-5-2-5-9 0-11z"/>
   <path class="ln-thin" d="M14 41q8-2 13 4M100 50q6 1 9 5"/>`,
];

export interface CarArt {
  el: SVGSVGElement;
  /** `distance` in car widths travelled, `wind` in turns of the key. */
  turn(distance: number, wind: number): void;
}

export function carArt(avatar: AvatarId, lane: number): CarArt {
  const el = svg(`<svg class="ck-car-art" viewBox="-20 -6 140 90" xmlns="http://www.w3.org/2000/svg">
    <ellipse class="ck-shadow" cx="60" cy="81" rx="60" ry="4.500"/>
    <g class="ck-body">
      <g class="ck-key" transform="translate(-9 52)">
        <path class="tube-o" d="M0 0h16"/><path class="tube t-grey" d="M0 0h16"/>
        <g class="ck-key-wings"><path class="ln f-amber" d="M0-1C-4-5-8-15-1-18q8 0 6 9-1 5-3 8 3 4 3 10-1 8-7 7-6-3-2-11 1-4 4-6z"/></g>
      </g>
      <g class="ck-driver"></g>
      ${BODIES[lane % BODIES.length].replace("#", String(lane + 1))}
    </g>
    ${wheel(28)}${wheel(91)}
  </svg>`);
  const driver = avatarSvg(avatar);
  for (const [k, v] of Object.entries({ x: 33, y: -5, width: 50, height: 50 })) driver.setAttribute(k, String(v));
  el.querySelector(".ck-driver")!.append(driver);
  const wheels = [...el.querySelectorAll<SVGGElement>(".ck-wheel")];
  const wings = el.querySelector(".ck-key-wings")!;
  let atDistance = NaN, atWind = NaN;
  const turn = (distance: number, wind: number) => {
    if (distance === atDistance && wind === atWind) return; // parked: nothing to redraw
    atDistance = distance;
    atWind = wind;
    const deg = (distance * 520) % 360;
    for (const w of wheels) w.setAttribute("transform", `translate(${w.dataset.x} 69) rotate(${deg.toFixed(1)})`);
    // The key turns around its own shaft, so from the side it only gets taller and shorter.
    const flip = Math.cos(wind * Math.PI * 2);
    wings.setAttribute("transform", `scale(1 ${(Math.sign(flip) || 1) * Math.max(0.14, Math.abs(flip))})`);
  };
  turn(0, 0);
  return { el, turn };
}

/** What you see of the living room from down there. Repeats every 900 units. */
export const SKIRTING = `<svg class="ck-skirting" viewBox="0 0 900 100" xmlns="http://www.w3.org/2000/svg">
  <path class="ck-wall" d="M0 0h900v100H0z"/>
  <path class="ck-board" d="M0 62h900v40H0z"/>
  <path class="ck-line" d="M0 62q220-1.500 450 0t450 0M0 69q200 1.500 450 0t450 0"/>
  <g class="ck-far">
    <path class="ln f-deep" d="M60-10h250v42q-124 7-249 0z"/>
    <path class="ln-thin" d="M124-10l1 44M186-10v45M248-10l-1 44"/>
    <path class="ln f-amber" d="M78 35h18l-5 58h-8zM276 35h18l-5 58h-8z"/>
    <path class="ln f-cream" d="M172 93q-3-9 6-12 4-9 13-5 10-5 13 5 9 3 5 12z"/><path class="ln-thin" d="M180 86q4-4 8-1M196 84q4-2 6 2"/>
    <path class="ln f-cream" d="M382 16q20-2 41 0 2 14 0 28-20 2-41 0-2-14 0-28z"/>
    <path class="ln-thin" d="M396 25v8M409 25v8"/>
    <path class="tube-o" d="M403 36v16q0 34 34 36h60"/><path class="tube t-grey" d="M403 36v16q0 34 34 36h60"/>
    <path class="ln f-cream" d="M494 78h26l5 15h-36z"/><path class="ln f-blue" d="M499 79Q486 52 497 30q13 14 9 49zM510 79q16-14 14-40-18 10-18 40z"/>
    <path class="ln f-coral" d="M600 93q-3-15 8-20 14-3 22 4 20 1 27 8 3 5 0 8z"/><path class="ln f-cream" d="M599 88q30 3 59 0v5h-58z"/>
    <path class="ln f-blue" d="M720 93V41l15-2v54zM736 93l1-61 18 1-1 60zM756 93V48l13-1v46z"/><path class="ln f-coral" d="M770 93l13-48 14 4-12 45z"/>
    <path class="ln-thin" d="M721 51l13-1M738 43h15M757 58l11-1"/>
  </g>
  <path class="ck-edge" d="M0 98.500h900"/>
</svg>`;

/** Floorboards, stretched to the height of the track. Repeats every 600 units. */
export const FLOOR = `<svg class="ck-floor" viewBox="0 0 600 300" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">
  <path class="ck-wood" d="M0 0h600v300H0z"/>
  <path class="ck-seam" d="M0 50q300 2 600 0M0 100q300-2 600 0M0 150q300 2 600 0M0 200q300-1 600 0M0 250q300 2 600 0
    M120 0l1 50M430 0l-1 50M280 50l1 50M560 50v50M60 100l1 50M390 100v50M210 150l-1 50M500 150l1 50M110 200v50M340 200l1 50M250 250v50M540 250l-1 50"/>
  <path class="ck-grain" d="M30 24q40-7 70 1M200 20q50 8 100 0M470 28q50-6 90 0M90 76q60 7 120 0M400 72q40-6 90 2M130 128q60-7 150 0M450 122q40 6 90 0
    M30 176q60 6 120 0M330 172q50 7 110 0M170 226q50-7 110 0M420 228q60 6 130-1M50 276q60-6 120 1M320 272q70 7 150 0"/>
</svg>`;

interface TrackSize {
  length: number; // px from start to finish
  lanes: number;
  laneH: number;
  band: number; // height of the skirting above the track
}

/** Everything stuck to the floor: lanes of masking tape, quarter marks, start, and the finish towel. */
export function trackArt({ length, lanes, laneH, band }: TrackSize): SVGSVGElement {
  const rnd = seeded(lanes * 31 + 7);
  const j = (n: number) => (rnd() - 0.5) * 2 * n;
  const H = lanes * laneH;
  const strip = (x: number, y: number, w: number, h: number) =>
    `M${(x + j(2)).toFixed(1)} ${(y + j(1)).toFixed(1)}L${(x + w + j(2)).toFixed(1)} ${(y + j(1)).toFixed(1)}L${(x + w + j(2)).toFixed(1)} ${(y + h + j(1)).toFixed(1)}L${(x + j(2)).toFixed(1)} ${(y + h + j(1)).toFixed(1)}z`;

  let tape = "";
  for (let lane = 1; lane < lanes; lane++) {
    for (let x = 14 + rnd() * 20; x < length - 40; x += 92) tape += strip(x, lane * laneH - 2.5, 46, 5);
  }
  const start = strip(-4, -2, 11, H + 4);

  const size = Math.min(120, H * 0.5);
  const marks = [0.25, 0.5, 0.75].map((f) => {
    const x = length * f;
    return `<path class="ck-chalk" d="M${x} 3Q${x + 3} ${H / 2} ${x - 1} ${H - 3}"/>
      <text class="ck-mark" x="${x + 12}" y="${H / 2 + size * 0.35}" font-size="${size}">${f * 100}%</text>`;
  }).join("");

  // A checked tea towel for a finish line.
  const rows = Math.max(6, Math.round(H / 20));
  const q = H / rows;
  const w = q * 3;
  let checks = "";
  for (let r = 0; r < rows; r++) for (let c = r % 2; c < 3; c += 2) checks += strip(length + c * q, r * q, q, q);
  const flagX = length + w / 2;
  return svg(`<svg class="ck-track" width="${length + w + 40}" height="${H}" viewBox="0 0 ${length + w + 40} ${H}" xmlns="http://www.w3.org/2000/svg">
    ${marks}
    <path class="ck-tape" d="${tape}"/>
    <path class="ck-tape is-start" d="${start}"/>
    <path class="ln f-cream" d="M${length} -3Q${length + w / 2} 1 ${length + w} -2L${length + w + 1} ${H + 5}H${length - 1}z"/>
    <path class="f-ink" d="${checks}"/>
    <path class="ck-hem" d="M${length + 1} -2L${length} ${H + 4}M${length + w} -2L${length + w} ${H + 4}"/>
    <path class="tube-o" d="M${flagX} 2V${-band * 0.86}"/><path class="tube t-cream" d="M${flagX} 2V${-band * 0.86}"/>
    <path class="ln f-game" d="M${flagX} ${-band * 0.88}q${band * 0.3} -6 ${band * 0.75} ${band * 0.2}q${-band * 0.5} ${band * 0.06} ${-band * 0.75} ${band * 0.24}z"/>
  </svg>`);
}
