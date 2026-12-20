// Shown to everyone while the host has frozen the game (dev tools). A modal dialog, so nothing behind it can be
// clicked or typed in. Only the host gets the button to go on.
import { h } from "../core/dom";
import { copy } from "../core/copy";
import { session, setFrozen } from "../core/session";

export function mountFrozenScreen() {
  const c = copy.frozen;
  const body = h("p", { class: "muted" });
  const resume = h("button", { class: "btn btn-primary btn-block", type: "button", on: { click: () => setFrozen(false) } }, c.unfreeze);
  const dialog = h("dialog", { class: "sheet frozen", "aria-label": c.title },
    h("div", { class: "frozen-body" }, h("h2", { class: "sheet-title" }, c.title), body, resume));
  document.body.append(dialog);

  session.subscribe((s) => {
    if (s.frozen === dialog.open) return;
    if (!s.frozen) return dialog.close();
    body.textContent = s.isHost ? c.host : c.guest;
    resume.hidden = !s.isHost;
    dialog.showModal();
  });
  dialog.addEventListener("cancel", (e) => e.preventDefault());

  // Games listen on the window, where a dialog doesn't stop them. Letting go still gets through, so nothing sticks.
  for (const type of ["pointerdown", "pointermove", "keydown"] as const) {
    window.addEventListener(type, (e) => {
      if (!session.get().frozen) return;
      e.stopImmediatePropagation();
      if ((e as KeyboardEvent).key === "Escape") e.preventDefault(); // pressed twice, it closes any dialog
    }, { capture: true });
  }
}
