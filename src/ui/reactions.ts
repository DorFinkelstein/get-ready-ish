// The reactions bar, bottom right, and the faces it sends floating up. Only on screens with nothing to play:
// results, and watching others in T-Rex Runner. Whoever is still playing doesn't see any faces either.
import { h, motionReduced, replay } from "../core/dom";
import { copy } from "../core/copy";
import { onReaction, REACTIONS, type Reaction } from "../core/reactions";
import { sendReaction, session } from "../core/session";
import { icon } from "./icons";

const FLOAT_MS = 2600;
const MAX_FLOATING = 24;
const PAUSE_MS = 150; // between two of your own

let users = 0;
let hide: (() => void) | null = null;

/** Shows the bar until the returned function is called. Asking twice is fine: it stays until the last one is done. */
export function showReactions(): () => void {
  if (!users++) hide = mount();
  let done = false;
  return () => {
    if (done) return;
    done = true;
    if (--users) return;
    hide?.();
    hide = null;
  };
}

function mount() {
  const c = copy.reactions;
  const air = h("div", { class: "react-air", "aria-hidden": "true" });

  const float = (r: Reaction, from: string) => {
    const name = session.get().players.find((p) => p.id === from)?.name;
    if (!name || air.childElementCount >= MAX_FLOATING) return;
    const still = motionReduced();
    const el = h("span", { class: `react-float${still ? " is-still" : ""}`, style: `--x:${Math.random().toFixed(2)};--sway:${Math.random() < 0.5 ? -1 : 1}` },
      icon(r), h("span", { class: "react-name", dir: "auto" }, name));
    air.append(el);
    window.setTimeout(() => el.remove(), FLOAT_MS);
  };

  let last = 0;
  const bar = h("div", { class: "react-bar", role: "group", "aria-label": c.title },
    REACTIONS.map((r) => {
      const btn = h("button", { class: "react-btn", type: "button", "aria-label": c[r], title: c[r] }, icon(r));
      btn.addEventListener("click", () => {
        if (performance.now() - last < PAUSE_MS) return;
        last = performance.now();
        replay(btn, "bounce");
        sendReaction(r);
      });
      return btn;
    }));

  document.body.append(air, bar);
  document.body.classList.add("has-reactions");
  const unsub = onReaction(float);
  return () => {
    unsub();
    air.remove();
    bar.remove();
    document.body.classList.remove("has-reactions");
  };
}
