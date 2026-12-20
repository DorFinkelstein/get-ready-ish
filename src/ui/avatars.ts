// Eight household objects with faces. Drawn for this project in one consistent style:
// 3px navy outline (.ln), flat palette fills (.f-*), two-dot eyes, one expression each.
// Colors come from tokens via CSS classes, never hard-coded here.
import { stamp } from "../core/dom";

export const AVATAR_IDS = ["lamp", "mug", "cushion", "remote", "plant", "toaster", "teapot", "sock"] as const;
export type AvatarId = (typeof AVATAR_IDS)[number];

export const AVATAR_NAMES: Record<AvatarId, string> = {
  lamp: "Lamp",
  mug: "Mug",
  cushion: "Cushion",
  remote: "Remote",
  plant: "Houseplant",
  toaster: "Toaster",
  teapot: "Teapot",
  sock: "Sock",
};

const eyes = (x1: number, x2: number, y: number) =>
  `<circle class="eye" cx="${x1}" cy="${y}" r="2.6"/><circle class="eye" cx="${x2}" cy="${y}" r="2.6"/>`;

/** A line drawn as an outlined tube, so it reads on dark wells: navy casing + colored core. */
const tube = (d: string, color: "blue" | "cream" | "grey" | "amber") =>
  `<path class="tube-o" d="${d}"/><path class="tube t-${color}" d="${d}"/>`;

const ART: Record<AvatarId, string> = {
  lamp: `
    <path class="ln f-blue" d="M21 49h22a3 3 0 0 1 3 3v3H18v-3a3 3 0 0 1 3-3z"/>
    ${tube("M32 36v13", "cream")}
    <path class="ln f-amber" d="M19.5 10.5h25l7 25.5h-39z"/>
    ${eyes(26.5, 37.5, 22)}
    <path class="ln-thin" d="M28.5 27.5q3.5 3 7 0"/>
    <path class="ln-thin glint" d="M24 15l-1.6 6"/>`,
  mug: `
    ${tube("M44 27h5a7 7 0 0 1 0 14h-5", "blue")}
    <rect class="ln f-blue" x="14" y="19" width="32" height="36" rx="6"/>
    <path class="ln-thin steam" d="M24 6.5q3.5 3.5 0 7M33 4.5q3.5 3.5 0 7"/>
    ${eyes(24.5, 35.5, 32)}
    <ellipse class="ln-thin f-ink" cx="30" cy="40.5" rx="2.6" ry="3.2"/>`,
  cushion: `
    <path class="ln f-coral" d="M9 15q23-7 46 0-5 17 0 34-23 7-46 0 5-17 0-34z"/>
    <path class="ln-thin" d="M21 30q3 2.6 6 0M37 30q3 2.6 6 0"/>
    <path class="ln-thin" d="M29 38.5q3 2.2 6 0"/>
    <circle class="ln-thin f-ink" cx="11" cy="16" r="1.4"/><circle class="ln-thin f-ink" cx="53" cy="16" r="1.4"/>
    <circle class="ln-thin f-ink" cx="11" cy="48" r="1.4"/><circle class="ln-thin f-ink" cx="53" cy="48" r="1.4"/>`,
  remote: `
    <rect class="ln f-grey" x="20" y="5" width="24" height="54" rx="7"/>
    <circle class="ln-thin f-coral" cx="32" cy="13" r="3.4"/>
    ${eyes(27, 37, 25)}
    <path class="ln-thin f-ink" d="M27 31q5 6 10 0z"/>
    <circle class="ln-thin f-blue" cx="27" cy="43" r="2.4"/><circle class="ln-thin f-blue" cx="37" cy="43" r="2.4"/>
    <circle class="ln-thin f-blue" cx="27" cy="51" r="2.4"/><circle class="ln-thin f-blue" cx="37" cy="51" r="2.4"/>`,
  plant: `
    <path class="ln f-blue" d="M32 37C19 33 13 21 17 11c10 3 15 13 15 26z"/>
    <path class="ln f-deep" d="M32 37c13-4 19-16 15-26-10 3-15 13-15 26z"/>
    <path class="ln f-blue" d="M32 37c-4-10-3-22 0-31 4 9 4 21 0 31z"/>
    <path class="ln f-cream" d="M15 36h34l-4.5 22h-25z"/>
    ${eyes(27, 37, 45)}
    <path class="ln-thin" d="M28.5 51.5h7"/>`,
  toaster: `
    <rect class="ln f-amber" x="19" y="9" width="11" height="17" rx="3"/>
    <rect class="ln f-amber" x="34" y="12" width="11" height="14" rx="3"/>
    <rect class="ln f-grey" x="8" y="22" width="46" height="33" rx="11"/>
    <path class="ln f-blue" d="M54 33h4v9h-4"/>
    <path class="ln-thin" d="M21 31.5l6 2.4M41 31.5l-6 2.4"/>
    ${eyes(25.5, 36.5, 38)}
    <path class="ln-thin" d="M26.5 47q4.5-3.4 9 0"/>`,
  teapot: `
    <path class="ln f-cream" d="M15.5 37 5 25.5l4-2.2 10.5 9.4z"/>
    ${tube("M48 30.5a8 8 0 0 1 0 16", "cream")}
    <ellipse class="ln f-cream" cx="32" cy="39" rx="19" ry="16"/>
    <path class="ln f-amber" d="M22 25.5q10-10.5 20 0z"/>
    <circle class="ln f-amber" cx="32" cy="16" r="3.2"/>
    <path class="ln-thin" d="M23 37q3-3.4 6 0M35 37q3-3.4 6 0"/>
    <path class="ln-thin f-ink" d="M27 43q5 6 10 0z"/>
    <ellipse class="blush" cx="21" cy="42" rx="3" ry="1.8"/><ellipse class="blush" cx="43" cy="42" rx="3" ry="1.8"/>`,
  sock: `
    <path class="ln f-cream" d="M20 5h21v30q0 6 6 9.5l5.5 3.6q6.5 4.5 2 10.4-4.3 5-11 1.2L25.5 50Q17 45 18.5 35.5z"/>
    <path class="ln f-coral" d="M20 5h21v6H20z"/>
    <path class="ln f-coral" d="M20 16h21v4.5H20z"/>
    ${eyes(26, 35, 28)}
    <path class="ln-thin" d="M26.5 34q4 3.4 8 0"/>
    <path class="ln-thin f-coral" d="M29.5 35.2q1 4 4 2.6l-.6-3.2"/>`,
};

export function avatarSvg(id: AvatarId, className = ""): SVGSVGElement {
  return stamp(
    `<svg class="avatar-art" viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg">${ART[id] ?? ART.lamp}</svg>`,
    className
  );
}

export function randomAvatar(exclude: AvatarId[] = []): AvatarId {
  const pool = AVATAR_IDS.filter((a) => !exclude.includes(a));
  const from = pool.length ? pool : AVATAR_IDS;
  return from[Math.floor(Math.random() * from.length)];
}
