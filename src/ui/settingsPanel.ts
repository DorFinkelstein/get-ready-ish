import { h } from "../core/dom";
import { copy } from "../core/copy";
import { devOptions } from "../core/devOptions";
import { prefs, setPref, type MotionPref } from "../core/prefs";
import { icon } from "./icons";
import { openSheet, segmented, toggle } from "./controls";

export function mountSettingsButton() {
  const btn = h(
    "button",
    { class: "icon-btn settings-fab", type: "button", "aria-label": copy.settings.open, title: copy.settings.title },
    icon("gear")
  );
  btn.addEventListener("click", openSettings);
  document.body.append(btn);
}

function openSettings() {
  const p = prefs.get();
  const c = copy.settings;

  const vol = h("input", {
    type: "range", min: "0", max: "100", step: "1", value: String(Math.round(p.volume * 100)),
    class: "range", "aria-label": c.volume,
  });
  const volOut = h("output", { class: "range-out" }, `${Math.round(p.volume * 100)}%`);
  const paint = () => vol.style.setProperty("--fill", `${vol.value}%`);
  paint();
  vol.addEventListener("input", () => {
    volOut.textContent = `${vol.value}%`;
    paint();
    setPref("volume", Number(vol.value) / 100);
  });

  const body = h(
    "div",
    { class: "stack" },
    h("div", { class: "field" },
      h("div", { class: "field-head" }, h("span", { class: "label" }, c.volume), volOut),
      vol,
      h("p", { class: "hint" }, c.soundNote)
    ),
    toggle(c.mute, p.muted, (v) => setPref("muted", v)),
    h("div", { class: "field" },
      h("span", { class: "label" }, c.motion),
      segmented<MotionPref>(
        "motion",
        [
          { value: "system", label: c.motionSystem },
          { value: "full", label: c.motionFull },
          { value: "reduced", label: c.motionReduced },
        ],
        p.motion,
        (v) => setPref("motion", v)
      )
    ),
    h("details", { class: "advanced", open: devOptions.get() },
      h("summary", null, c.advanced),
      toggle(c.devOptions, devOptions.get(), (v) => devOptions.set(v), c.devOptionsHint)
    )
  );
  openSheet(c.title, body);
}
