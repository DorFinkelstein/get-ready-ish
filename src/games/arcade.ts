// The play area Flappy Bird and T-Rex Runner share, in a round and in Idle Games: a canvas with a counter
// and a note on top, the jump button (tap, click, space, up) and the frame loop.
import { h, motionReduced } from "../core/dom";
import type { Life } from "./runtime";

/** Both games move in fixed steps, so they play the same on every screen. */
export const STEP_MS = 1000 / 60;

/** True if a key press isn't for this game: a dialog is open on top of it, or a button has the focus. */
export function keysBusy(e: KeyboardEvent, arena: HTMLElement, ownButton?: HTMLElement) {
  const dialog = document.querySelector("dialog[open]");
  if (dialog && !dialog.contains(arena)) return true;
  const focused = (e.target as Element).closest?.("button, input, a");
  return !!focused && focused !== ownButton;
}

interface ArcadeOptions<Scene> {
  label: string;
  className?: string;
  createScene(canvas: HTMLCanvasElement, calm: boolean): Scene;
  onPress(): void;
  onRelease?(): void;
  /** `dt` in milliseconds, never more than 100. */
  onFrame(dt: number, now: number): void;
}

export function arcade<Scene extends { resize(): void }>(life: Life, o: ArcadeOptions<Scene>) {
  const calm = motionReduced();
  const canvas = h("canvas", { class: "flappy-canvas" });
  const counter = h("span", { class: "flappy-run", "aria-hidden": "true" }, "0");
  const title = h("span", { class: "flappy-note-title" });
  const hint = h("span", { class: "flappy-note-hint" });
  const note = h("div", { class: "flappy-note is-hidden" }, title, hint);
  const arena = h("div", { class: `flappy-arena ${o.className ?? ""}`, role: "img", "aria-label": o.label }, canvas, counter, note);

  // ---- input
  arena.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    if (e.button === 0) o.onPress();
  });
  const isJumpKey = (e: KeyboardEvent) => e.code === "Space" || e.code === "ArrowUp";
  const onKey = (e: KeyboardEvent) => {
    if (!isJumpKey(e) || keysBusy(e, arena)) return;
    e.preventDefault(); // don't scroll the page
    if (!e.repeat) o.onPress();
  };
  const onKeyUp = (e: KeyboardEvent) => {
    if (isJumpKey(e)) o.onRelease?.();
  };
  const onUp = () => o.onRelease?.();
  window.addEventListener("keydown", onKey);
  window.addEventListener("keyup", onKeyUp);
  window.addEventListener("pointerup", onUp);
  window.addEventListener("pointercancel", onUp);
  life.onCleanup(() => {
    window.removeEventListener("keydown", onKey);
    window.removeEventListener("keyup", onKeyUp);
    window.removeEventListener("pointerup", onUp);
    window.removeEventListener("pointercancel", onUp);
  });

  // ---- loop
  const scene = o.createScene(canvas, calm);
  const resizer = new ResizeObserver(() => {
    scene.resize();
    // On a phone held sideways it starts below the fold, and you can't scroll by dragging it.
    arena.scrollIntoView({ block: "nearest" });
  });
  resizer.observe(canvas);
  scene.resize();
  let last = performance.now();
  let raf = 0;
  const frame = (now: number) => {
    const dt = Math.min(100, Math.max(0, now - last));
    last = now;
    o.onFrame(dt, now);
    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);
  const stop = () => {
    cancelAnimationFrame(raf);
    resizer.disconnect();
  };
  life.onCleanup(stop);

  return {
    arena, counter, scene, calm, stop,
    say(big: string, small = "") {
      title.textContent = big;
      hint.textContent = small;
      note.classList.remove("is-hidden");
    },
    hush: () => note.classList.add("is-hidden"),
    /** A short text that floats up and away. */
    pop(text: string) {
      const el = h("span", { class: "flappy-point" }, text);
      arena.append(el);
      window.setTimeout(() => el.remove(), 1100);
    },
  };
}
