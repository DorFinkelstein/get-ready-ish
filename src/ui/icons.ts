// Interface and game icons, drawn in the same outline style as the avatars.
import { stamp } from "../core/dom";

const wrap = (body: string, vb = "0 0 64 64") =>
  `<svg viewBox="${vb}" xmlns="http://www.w3.org/2000/svg">${body}</svg>`;

export const ICONS = {
  // Games
  imposter: wrap(`
    <path class="ln f-cream" d="M8 20q24-12 48 0 2 19-10 30-6 5-14 5t-14-5C6 39 6 30 8 20z"/>
    <path class="ln f-ink" d="M15 28q6-5 12 1-6 5-12-1zM37 29q6-6 12-1-6 6-12 1z"/>
    <path class="ln-thin" d="M26 44q6 3 12 0"/>
    <path class="ln f-game" d="M48 4l2.6 5.4L56 12l-5.4 2.6L48 20l-2.6-5.4L40 12l5.4-2.6z"/>`),
  dumbgpt: wrap(`
    <path class="ln f-cream" d="M10 10h44a4 4 0 0 1 4 4v26a4 4 0 0 1-4 4H30l-12 11v-11h-8a4 4 0 0 1-4-4V14a4 4 0 0 1 4-4z"/>
    <path class="ln-thin" d="M33 10l-4 9 6 5-5 9"/>
    <circle class="f-ink" cx="20" cy="27" r="3"/><circle class="f-ink" cx="44" cy="27" r="3"/>
    <path class="ln f-game" d="M50 2l2 4.4 4.4 2-4.4 2L50 15l-2-4.6-4.4-2 4.4-2z"/>`),
  aim: wrap(`
    <circle class="ln f-cream" cx="32" cy="32" r="24"/>
    <circle class="ln f-game" cx="32" cy="32" r="15"/>
    <circle class="ln f-cream" cx="32" cy="32" r="6"/>
    <path class="tube-o" d="M32 3v11M32 50v11M3 32h11M50 32h11"/><path class="tube t-cream" d="M32 3v11M32 50v11M3 32h11M50 32h11"/>`),
  words: wrap(`
    <path class="tube-o tube-fat" d="M27 22h-9a10 10 0 0 0 0 20h9a10 10 0 0 0 10-10"/><path class="tube t-cream tube-fat" d="M27 22h-9a10 10 0 0 0 0 20h9a10 10 0 0 0 10-10"/>
    <path class="tube-o tube-fat" d="M37 42h9a10 10 0 0 0 0-20h-9a10 10 0 0 0-10 10"/><path class="tube t-game tube-fat" d="M37 42h9a10 10 0 0 0 0-20h-9a10 10 0 0 0-10 10"/>`),
  flappy: wrap(`
    <path class="ln f-amber" d="M17 33L5 24q-2 7 3 11-4 3-3 8 8 2 14-3z"/>
    <path class="ln f-coral" d="M48 26l13 6q-5 7-14 6z"/>
    <path class="ln f-amber" d="M14 36C13 21 24 12 35 13c12 1 18 10 17 20-1 12-10 19-21 18-10 0-16-6-17-15z"/>
    <path class="ln f-game" d="M33 33C25 29 17 30 10 37q1 5 6 5 0 5 6 5 1 4 6 3 8-5 5-17z"/>
    <circle class="f-ink" cx="41" cy="26" r="3"/>
    <path class="ln-thin" d="M33 13q-1-5-5-6M36 13q1-4 0-7"/>`),
  clicker: wrap(`
    <path class="tube-o" d="M8 34h10"/><path class="tube t-grey" d="M8 34h10"/>
    <path class="ln f-amber" d="M8 33C3 28 2 20 7 19q6 1 4 9l-2 5q4 4 3 10-1 5-6 5-4-3-1-9z"/>
    <path class="ln f-cream" d="M25 30q-1-15 12-15 12 1 12 15z"/>
    <path class="ln f-game" d="M14 46q-2-16 12-17h18q15 1 17 13l-1 6H16z"/>
    <circle class="f-ink" cx="36" cy="23" r="2.4"/><circle class="f-ink" cx="43" cy="23" r="2.4"/>
    <circle class="ln f-cream" cx="26" cy="48" r="7"/><circle class="ln f-cream" cx="49" cy="48" r="7"/>
    <circle class="f-ink" cx="26" cy="48" r="2"/><circle class="f-ink" cx="49" cy="48" r="2"/>`),
  taboo: wrap(`
    <path class="ln f-cream" d="M10 25Q11 8 32 7q21 1 22 18z"/>
    <path class="ln f-cream" d="M10 25q1 1 5 8 5-2 6-8 1 3 6 9 5-4 5-9 1 4 6 9 5-4 5-9 2 5 6 8 4-4 5-8z"/>
    <path class="ln f-game" d="M6 37q8-1 10 6 5-1 5 5 5-3 11 2 6-5 11-2 0-6 5-5 2-7 10-6 1 20-26 21Q5 57 6 37z"/>
    <circle class="f-ink" cx="24" cy="17" r="2.8"/><circle class="f-ink" cx="40" cy="17" r="2.8"/>`),
  trex: wrap(`
    <path class="ln f-amber" d="M26 46l-1 13h8M38 45l1 14h8"/>
    <path class="ln f-amber" d="M30 11q1-6 8-6h14q8 0 8 8v6q0 5-6 5h-8q1 14-5 21-6 6-15 5Q9 48 4 24q0-5 4-2 4 8 11 7 9-1 11-18z"/>
    <path class="ln-thin" d="M50 18.500q5 .5 9-1.500M45 31q7-1 8 4"/>
    <circle class="f-ink" cx="43" cy="13" r="3"/>
    <path class="ln-thin" d="M13 34l3 3M19 35l3 3M25 31l3 3"/>`),
  lines: wrap(`
    <path class="ln f-cream" d="M8 12q21-3 42-1 2 22 0 43-21 3-42 1Q6 33 8 12z"/>
    <path class="ln-thin" d="M15 43q3-17 10-10t8 8 8-4"/>
    <path class="ln f-game" d="M39 37l4-12L54 6l8 5-11 19z"/><path class="f-ink" d="M39 38l1-6 5 3z"/>`),
  likely: wrap(`
    <path class="ln f-coral" d="M22 38l-7 20 9-3 5 7 5-20zM42 38l7 20-9-3-5 7-5-20z"/>
    <path class="ln f-game" d="M32 3q4 5 9 3 2 5 8 5-1 6 4 9-4 4-2 9-6 1-7 7-6-1-9 4-5-5-11-3-1-6-7-7 2-5-3-9 5-3 4-9 6 0 7-5 4 1 7-4z"/>
    <circle class="ln f-cream" cx="33" cy="22" r="10.500"/>
    <circle class="f-ink" cx="29.500" cy="20.500" r="1.900"/><circle class="f-ink" cx="36.500" cy="20.500" r="1.900"/><path class="ln-thin" d="M29 26q4 3 8-.5"/>`),

  // Reactions
  laugh: wrap(`
    <circle class="ln f-amber" cx="32" cy="32" r="25"/>
    <path class="ln-thin" d="M15 25q5-7 10 0M39 25q5-7 10 0"/>
    <path class="ln f-ink" d="M17 34h30q-1 15-15 15T17 34z"/><path class="f-coral" d="M24 45q8-6 16 0-8 6-16 0z"/>
    <path class="ln f-blue" d="M12 28q-9 9-3 13 7 2 6-5zM52 28q9 9 3 13-7 2-6-5z"/>`),
  wow: wrap(`
    <circle class="ln f-cream" cx="32" cy="33" r="25"/>
    <path class="ln-thin" d="M17 17q5-5 10-3M37 14q5-2 10 3"/>
    <circle class="f-ink" cx="22" cy="27" r="4"/><circle class="f-ink" cx="42" cy="27" r="4"/>
    <ellipse class="f-ink" cx="32" cy="45" rx="7" ry="9"/><circle class="blush" cx="14" cy="37" r="4"/><circle class="blush" cx="50" cy="37" r="4"/>`),
  love: wrap(`<path class="ln f-coral" d="M32 57C7 40 4 27 7 19c4-12 19-14 25-1 6-13 21-11 25 1 3 8 0 21-25 38z"/>
    <path class="tube t-cream" d="M15 25q1-7 7-7"/>`),
  tomato: wrap(`
    <path class="ln f-tomato" d="M32 18q13-7 22 3 8 11 1 24-8 13-23 13T9 45q-7-13 1-24 9-10 22-3z"/>
    <path class="ln f-leaf" d="M32 19q-4 8-12 7 3-5 2-8-5 0-8-4 8-3 13 0 0-7 5-11l4 2q-3 4-2 9 6-4 13-1-3 5-8 5 0 4 3 7-7 1-10-6z"/>
    <path class="tube t-cream" d="M14 38q1 6 5 9"/>`),

  // Interface
  qr: wrap(`<path class="ln-ui" d="M9 9h17v17H9zM38 9h17v17H38zM9 38h17v17H9zM38 38v7M38 55h7M55 38v7h-8M55 55v-1"/>`),
  heart: wrap(`<path class="ln f-coral" d="M32 55C8 39 6 27 8 20c3-11 18-13 24-1 6-12 21-10 24 1 2 7 0 19-24 35z"/>`),
  gear: wrap(`<path class="ln-ui" d="M32 21a11 11 0 1 0 0 22 11 11 0 0 0 0-22z"/>
    <path class="ln-ui" d="M28 6h8l1.5 7 5 2 6-4 5.5 5.5-4 6 2 5 7 1.5v8l-7 1.5-2 5 4 6-5.5 5.5-6-4-5 2L36 58h-8l-1.5-7-5-2-6 4-5.5-5.5 4-6-2-5L6 36v-8l7-1.5 2-5-4-6L16.5 10l6 4 5-2z"/>`),
  close: wrap(`<path class="ln-ui" d="M16 16l32 32M48 16L16 48"/>`),
  copy: wrap(`<rect class="ln-ui" x="20" y="20" width="32" height="34" rx="6"/><path class="ln-ui" d="M44 14v-2a4 4 0 0 0-4-4H16a4 4 0 0 0-4 4v28a4 4 0 0 0 4 4h4"/>`),
  share: wrap(`<path class="ln-ui" d="M32 40V8M20 20l12-12 12 12"/><path class="ln-ui" d="M14 30v22a4 4 0 0 0 4 4h28a4 4 0 0 0 4-4V30"/>`),
  check: wrap(`<path class="ln-ui" d="M12 34l13 13 27-29"/>`),
  crown: wrap(`<path class="ln f-amber" d="M8 50l-2-30 14 12 12-20 12 20 14-12-2 30z"/>`),
  chat: wrap(`<path class="ln-ui" d="M14 10h36a6 6 0 0 1 6 6v22a6 6 0 0 1-6 6H31L19 55V44h-5a6 6 0 0 1-6-6V16a6 6 0 0 1 6-6z"/><path class="ln-ui" d="M21 22h22M21 32h13"/>`),
  send: wrap(`<path class="ln-ui" d="M8 12l48 20L8 52l7-20zM15 32h20"/>`),
  back: wrap(`<path class="ln-ui" d="M38 14L20 32l18 18"/>`),
  plug: wrap(`
    <path class="ln f-grey" d="M14 22h22v14a11 11 0 0 1-22 0z"/>
    <path class="tube-o" d="M20 21V10M30 21V10M25 47v8q0 4 6 4h12"/><path class="tube t-grey" d="M20 21V10M30 21V10M25 47v8q0 4 6 4h12"/>
    <path class="ln f-grey" d="M50 44h-8V30h8a7 7 0 0 1 0 14z"/>
    <path class="tube-o" d="M58 34h4M58 40h4"/><path class="tube t-grey" d="M58 34h4M58 40h4"/>`, "0 0 66 64"),
};

export type IconId = keyof typeof ICONS;

export function icon(id: IconId, className = "icon"): SVGSVGElement {
  return stamp(ICONS[id], className);
}
