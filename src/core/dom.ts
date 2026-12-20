// Tiny DOM helpers. No framework: screens build elements with h() and clean up after themselves.

import { clock } from "./clock";

type Child = Node | string | number | null | undefined | false;
type Props = Record<string, unknown> & {
  class?: string;
  style?: string;
  on?: Partial<Record<keyof HTMLElementEventMap, (e: any) => void>>;
};

export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Props | null = null,
  ...children: (Child | Child[])[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (props) {
    for (const [key, value] of Object.entries(props)) {
      if (value === undefined || value === null || value === false) continue;
      if (key === "on") {
        for (const [evt, fn] of Object.entries(value as object)) el.addEventListener(evt, fn as EventListener);
      } else if (key === "class") {
        el.className = String(value);
      } else if (key === "dataset") {
        Object.assign(el.dataset, value);
      } else if (key in el && typeof value !== "string") {
        (el as any)[key] = value;
      } else {
        el.setAttribute(key, value === true ? "" : String(value));
      }
    }
  }
  append(el, children);
  return el;
}

function append(el: Element, children: (Child | Child[])[]) {
  for (const child of children.flat()) {
    if (child === null || child === undefined || child === false) continue;
    el.append(child instanceof Node ? child : String(child));
  }
}

/** Parses an SVG string (our own, trusted, inline art) into an element. */
export function svg(markup: string, className?: string): SVGSVGElement {
  const tpl = document.createElement("template");
  tpl.innerHTML = markup.trim();
  const node = tpl.content.firstElementChild as SVGSVGElement;
  if (className) node.classList.add(...className.split(" "));
  node.setAttribute("aria-hidden", "true");
  node.setAttribute("focusable", "false");
  return node;
}

const drawn = new Map<string, SVGSVGElement>();
/** Like svg(), for art that's used over and over (avatars, icons): parsed once, then copied. */
export function stamp(markup: string, className?: string): SVGSVGElement {
  let first = drawn.get(markup);
  if (!first) drawn.set(markup, (first = svg(markup)));
  const copy = first.cloneNode(true) as SVGSVGElement;
  if (className) copy.classList.add(...className.split(" "));
  return copy;
}

/** For text that's updated every frame: the page only has to be laid out again when it really changed. */
export function setText(el: Element, text: string) {
  if (el.textContent !== text) el.textContent = text;
}

export function clear(el: Element) {
  while (el.firstChild) el.firstChild.remove();
}

/** Restart a one-shot CSS animation class. */
export function replay(el: Element, className: string) {
  el.classList.remove(className);
  void (el as HTMLElement).offsetWidth;
  el.classList.add(className);
}

/** For a game that wants the keyboard: not while you're typing in the chat, or the rest of your message ends up in the game. */
export function takeFocus(el: HTMLElement) {
  if (!document.activeElement?.closest(".chat-panel")) el.focus({ preventScroll: true });
}

export const motionReduced = () =>
  document.documentElement.dataset.motion === "reduced" ||
  (document.documentElement.dataset.motion !== "full" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches);

/** Animates a number from `from` to `to` inside el.textContent. */
export function countUp(el: Element, from: number, to: number, ms = 900) {
  if (motionReduced() || from === to) {
    el.textContent = String(to);
    return;
  }
  const start = clock.perf();
  const step = (now: number) => {
    const t = Math.max(0, Math.min(1, (now - start) / ms)); // a frame's time can be just before `start`
    const eased = 1 - Math.pow(1 - t, 3);
    el.textContent = String(Math.round(from + (to - from) * eased));
    if (t < 1) clock.requestFrame(step);
  };
  clock.requestFrame(step);
}
