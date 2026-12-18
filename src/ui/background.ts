// "TV glow on the wall": a few soft pools of blue light drifting very slowly.
// Pure CSS transforms (compositor only), no canvas, no blur filter. Stops under reduced motion.
import { h } from "../core/dom";

export function mountBackground() {
  const bg = h(
    "div",
    { class: "bg", "aria-hidden": "true" },
    h("span", { class: "glow glow-1" }),
    h("span", { class: "glow glow-2" }),
    h("span", { class: "glow glow-3" }),
    h("span", { class: "glow glow-4" }),
    h("span", { class: "bg-vignette" })
  );
  document.body.prepend(bg);
}
