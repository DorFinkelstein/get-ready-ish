// The play area Flappy Bird and T-Rex Runner share, in a round and in Idle Games: a canvas with a counter
// and a note on top, the jump button (tap, click, space, up) and the frame loop.
import { clock } from "../core/clock";
import { h, motionReduced, takeFocus } from "../core/dom";
import type { Life } from "./runtime";

/** Both games move in fixed steps, so they play the same on every screen. */
export const STEP_MS = 1000 / 60;

const CONTROLS = "button, input, a, label, .chat-panel";

const dialogOnTop = (arena: HTMLElement) => {
  const dialog = document.querySelector("dialog[open]");
  return !!dialog && !dialog.contains(arena);
};

/** True if a key press isn't for this game: a dialog is open on top of it, or a button has the focus. */
export function keysBusy(e: KeyboardEvent, arena: HTMLElement, ownButton?: HTMLElement) {
  if (dialogOnTop(arena)) return true;
  const focused = (e.target as Element).closest?.(CONTROLS);
  return !!focused && focused !== ownButton;
}

/**
 * Gives the game the keyboard when it appears and again when a dialog closes. Without this the settings button
 * keeps the focus after you used it, and space and up stop reaching the game. Call the result on every press on
 * the game: preventDefault on a pointerdown also stops the browser from moving the focus.
 */
export function holdFocus(life: Life, arena: HTMLElement) {
  arena.tabIndex = -1;
  const grab = () => {
    if (arena.isConnected && !dialogOnTop(arena) && document.activeElement !== arena) takeFocus(arena);
  };
  const appeared = new ResizeObserver(() => {
    appeared.disconnect();
    grab();
  });
  appeared.observe(arena);
  document.addEventListener("close", grab, true); // doesn't bubble, so catch it on the way down
  life.onCleanup(() => {
    appeared.disconnect();
    document.removeEventListener("close", grab, true);
  });
  return grab;
}

interface ArcadeOptions<Scene> {
  label: string;
  className?: string;
  createScene(canvas: HTMLCanvasElement, calm: boolean): Scene;
  /** `outside`: the press was next to the play area, not on it. */
  onPress(outside: boolean): void;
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
  // A press that misses the picture still counts, as long as it isn't on a button: on a phone the picture is
  // small, and thumbs rest below it.
  const grabFocus = holdFocus(life, arena);
  let holding: number | string | null = null; // the finger or key of the latest press
  const press = (by: number | string, outside: boolean) => {
    holding = by;
    o.onPress(outside);
  };
  /** Only the latest press can end the jump: lifting one thumb mustn't cut short the other one's. */
  const release = (by: number | string) => {
    if (by !== holding) return;
    holding = null;
    o.onRelease?.();
  };
  const onDown = (e: PointerEvent) => {
    const target = e.target as Element;
    if (e.button !== 0 || !arena.isConnected) return;
    if (arena.contains(target)) {
      e.preventDefault();
      grabFocus();
      press(e.pointerId, false);
    } else if (!dialogOnTop(arena) && !target.matches("dialog, html") && !target.closest(CONTROLS)) {
      press(e.pointerId, true);
    }
  };
  const isJumpKey = (e: KeyboardEvent) => e.code === "Space" || e.code === "ArrowUp";
  const onKey = (e: KeyboardEvent) => {
    if (!isJumpKey(e) || keysBusy(e, arena)) return;
    e.preventDefault(); // don't scroll the page
    if (!e.repeat) press(e.code, false);
  };
  const onKeyUp = (e: KeyboardEvent) => release(e.code);
  const onUp = (e: PointerEvent) => release(e.pointerId);
  window.addEventListener("pointerdown", onDown);
  window.addEventListener("pointerup", onUp);
  window.addEventListener("pointercancel", onUp); // the phone took the finger over, for a notification for example
  window.addEventListener("keydown", onKey);
  window.addEventListener("keyup", onKeyUp);
  life.onCleanup(() => {
    window.removeEventListener("pointerdown", onDown);
    window.removeEventListener("pointerup", onUp);
    window.removeEventListener("pointercancel", onUp);
    window.removeEventListener("keydown", onKey);
    window.removeEventListener("keyup", onKeyUp);
  });

  // ---- loop
  const scene = o.createScene(canvas, calm);
  const resizer = new ResizeObserver(() => {
    scene.resize();
    // On a phone held sideways it starts below the fold, and you can't scroll by dragging it.
    arena.scrollIntoView({ block: "nearest" });
    o.onFrame(0, last); // a new size wipes the canvas: draw now instead of flashing empty for a frame, or for a whole freeze
  });
  resizer.observe(canvas);
  scene.resize();
  let last = clock.perf();
  let raf = 0;
  const frame = (now: number) => {
    const dt = Math.min(100, Math.max(0, now - last));
    last = now;
    o.onFrame(dt, now);
    raf = clock.requestFrame(frame);
  };
  raf = clock.requestFrame(frame);
  const stop = () => {
    clock.cancelFrame(raf);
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
      clock.setTimeout(() => el.remove(), 1100);
    },
  };
}
