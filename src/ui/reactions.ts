// Quick reactions: the faces to pick from, and the ones floating up. Where they go on each screen: ui/dock.ts.
import { h, motionReduced, replay } from "../core/dom";
import { copy } from "../core/copy";
import { onReaction, REACTIONS, type Reaction } from "../core/reactions";
import { sendReaction, session } from "../core/session";
import { icon } from "./icons";

const FLOAT_MS = 2600;
const MAX_FLOATING = 24;
const PAUSE_MS = 150; // between two of your own

/** `onUse` runs on every face you send. */
export function createReactions(onUse: () => void) {
  const c = copy.reactions;
  const air = h("div", { class: "react-air", "aria-hidden": "true" });

  onReaction((r: Reaction, from: string) => {
    const { players, waiting } = session.get();
    const name = [...players, ...waiting].find((p) => p.id === from)?.name;
    if (!name || air.childElementCount >= MAX_FLOATING) return;
    const still = motionReduced();
    const el = h("span", { class: `react-float${still ? " is-still" : ""}`, style: `--x:${Math.random().toFixed(2)};--sway:${Math.random() < 0.5 ? -1 : 1}` },
      icon(r), h("span", { class: "react-name", dir: "auto" }, name));
    air.append(el);
    window.setTimeout(() => el.remove(), FLOAT_MS);
  });

  let last = 0;
  const bar = h("div", { class: "react-bar", role: "group", "aria-label": c.title, hidden: true },
    REACTIONS.map((r) => {
      const btn = h("button", { class: "react-btn", type: "button", "aria-label": c[r], title: c[r] }, icon(r));
      btn.addEventListener("click", () => {
        if (performance.now() - last < PAUSE_MS) return;
        last = performance.now();
        replay(btn, "bounce");
        sendReaction(r);
        onUse();
      });
      return btn;
    }));
  return { air, bar };
}
