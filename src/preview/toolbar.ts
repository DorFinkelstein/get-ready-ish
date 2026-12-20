// A small panel to freeze the game and fake a disconnect. Only there while Developer options is on.
import { h } from "../core/dom";
import { copy } from "../core/copy";
import { devOptions } from "../core/devOptions";
import { removeAllBots } from "../bots";
import { session, setFrozen, simulateLost } from "../core/session";

export function mountPreviewToolbar() {
  const c = copy.preview;
  const panel = h("details", { class: "preview-bar" },
    h("summary", null, c.badge),
    h("p", { class: "hint" }, c.note),
    h("div", { class: "preview-actions" },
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
    if (!on) removeAllBots(); // the buttons for them are gone too
    sync();
  });
}
