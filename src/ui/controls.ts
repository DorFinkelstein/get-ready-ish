// Small reusable controls: sheets (modal panels), switches, steppers, segmented pickers, toasts.
import { h } from "../core/dom";
import { icon } from "./icons";
import { copy } from "../core/copy";

/** A modal sheet built on <dialog>: focus trapping, Esc and backdrop-close for free. */
export function openSheet(title: string, body: Node, opts: { className?: string; onClose?: () => void } = {}) {
  const closeBtn = h("button", { class: "icon-btn", type: "button", "aria-label": copy.settings.close }, icon("close"));
  const heading = h("h2", { class: "sheet-title" }, title);
  const dialog = h(
    "dialog",
    { class: `sheet ${opts.className ?? ""}`, "aria-label": title },
    h("div", { class: "sheet-head" }, heading, closeBtn),
    h("div", { class: "sheet-body" }, body)
  );
  const close = () => {
    dialog.classList.add("sheet-closing");
    window.setTimeout(() => dialog.close(), 160);
  };
  closeBtn.addEventListener("click", close);
  // Only a press that starts on the backdrop closes it, not one that slips off a button or a game.
  let pressed: EventTarget | null = null;
  dialog.addEventListener("pointerdown", (e) => (pressed = e.target));
  dialog.addEventListener("click", (e) => {
    if (e.target === dialog && pressed === dialog) close();
  });
  dialog.addEventListener("close", () => {
    dialog.remove();
    opts.onClose?.();
  });
  document.body.append(dialog);
  dialog.showModal();
  return {
    close, dialog,
    setTitle(text: string) {
      heading.textContent = text;
      dialog.setAttribute("aria-label", text);
    },
  };
}

export function toggle(label: string, checked: boolean, onChange: (v: boolean) => void, hint?: string) {
  const input = h("input", { type: "checkbox", class: "switch-input", checked, role: "switch" });
  input.addEventListener("change", () => onChange(input.checked));
  return h(
    "label",
    { class: "switch-row" },
    h("span", { class: "switch-text" }, h("span", { class: "switch-label" }, label), hint ? h("span", { class: "switch-hint" }, hint) : null),
    input,
    h("span", { class: "switch-track", "aria-hidden": "true" }, h("span", { class: "switch-thumb" }))
  );
}

export function stepper(
  label: string,
  value: number,
  [min, max]: readonly [number, number],
  step: number,
  format: (n: number) => string,
  onChange: (v: number) => void
) {
  let current = value;
  const out = h("output", { class: "stepper-value", "aria-live": "polite" }, format(current));
  const minus = h("button", { class: "stepper-btn", type: "button", "aria-label": `Less ${label}` }, "−");
  const plus = h("button", { class: "stepper-btn", type: "button", "aria-label": `More ${label}` }, "+");
  const sync = () => {
    out.textContent = format(current);
    minus.disabled = current <= min;
    plus.disabled = current >= max;
  };
  minus.addEventListener("click", () => {
    current = Math.max(min, current - step);
    sync();
    onChange(current);
  });
  plus.addEventListener("click", () => {
    current = Math.min(max, current + step);
    sync();
    onChange(current);
  });
  sync();
  return h("div", { class: "stepper-row" }, h("span", { class: "stepper-label" }, label), h("div", { class: "stepper" }, minus, out, plus));
}

export function segmented<T extends string>(
  name: string,
  options: { value: T; label: string }[],
  value: T,
  onChange: (v: T) => void
) {
  return h(
    "div",
    { class: "segmented", role: "radiogroup", "aria-label": name },
    options.map((o) => {
      const input = h("input", { type: "radio", name, value: o.value, checked: o.value === value, class: "segmented-input" });
      input.addEventListener("change", () => input.checked && onChange(o.value));
      return h("label", { class: "segmented-opt" }, input, h("span", null, o.label));
    })
  );
}

let toastHost: HTMLElement | null = null;
export function toast(message: string) {
  if (!toastHost) {
    toastHost = h("div", { class: "toast-host", role: "status", "aria-live": "polite" });
    document.body.append(toastHost);
  }
  const t = h("div", { class: "toast" }, message);
  toastHost.append(t);
  window.setTimeout(() => t.classList.add("toast-out"), 2200);
  window.setTimeout(() => t.remove(), 2600);
}
