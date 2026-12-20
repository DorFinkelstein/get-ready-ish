// A small panel to add/remove bots and fake a disconnect. Only there while Developer options is on.
import { h } from "../core/dom";
import { copy } from "../core/copy";
import { devOptions } from "../core/devOptions";
import { session, setFrozen, simulateLost } from "../core/session";
import { addBot, removeAllBots, removeBot } from "./bots";

export function mountPreviewToolbar() {
  const c = copy.preview;
  const panel = h("details", { class: "preview-bar" },
    h("summary", null, c.badge),
    h("p", { class: "hint" }, c.note),
    h("div", { class: "preview-actions" },
      h("button", { class: "btn btn-ghost btn-sm", type: "button", on: { click: addBot } }, c.addBot),
      h("button", { class: "btn btn-ghost btn-sm", type: "button", on: { click: removeBot } }, c.removeBot),
      h("button", { class: "btn btn-ghost btn-sm", type: "button", on: { click: simulateLost } }, c.disconnect),
      h("button", { class: "btn btn-ghost btn-sm", type: "button", on: { click: () => setFrozen(true) } }, c.freeze)
    )
  );
  document.body.append(panel);
  const sync = () => {
    const s = session.get();
    panel.hidden = !devOptions.get() || !s.isHost || !["lobby", "intro", "playing"].includes(s.phase);
  };
  sync();
  session.subscribe(sync);
  devOptions.subscribe((on) => {
    if (!on) removeAllBots(); // without the panel there'd be no way to get rid of them
    sync();
  });
}
