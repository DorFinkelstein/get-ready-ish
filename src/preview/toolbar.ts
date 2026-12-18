// DEV ONLY: a small panel to add/remove bots and fake a disconnect. Not shipped in builds.
import { h } from "../core/dom";
import { copy } from "../core/copy";
import { session, simulateLost } from "../core/session";
import { addBot, removeBot } from "./bots";

export function mountPreviewToolbar() {
  const c = copy.preview;
  const panel = h("details", { class: "preview-bar" },
    h("summary", null, c.badge),
    h("p", { class: "hint" }, c.note),
    h("div", { class: "preview-actions" },
      h("button", { class: "btn btn-ghost btn-sm", type: "button", on: { click: addBot } }, c.addBot),
      h("button", { class: "btn btn-ghost btn-sm", type: "button", on: { click: removeBot } }, c.removeBot),
      h("button", { class: "btn btn-ghost btn-sm", type: "button", on: { click: simulateLost } }, c.disconnect)
    )
  );
  document.body.append(panel);
  const sync = () => {
    const s = session.get();
    panel.hidden = !s.isHost || !["lobby", "intro", "playing"].includes(s.phase);
  };
  sync();
  session.subscribe(sync);
}
