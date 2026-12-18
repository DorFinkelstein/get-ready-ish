import { h } from "../core/dom";
import { copy } from "../core/copy";
import { session, SETTINGS_LIMITS, updateSettings } from "../core/session";
import { GAME_IDS, GAMES } from "../games/registry";
import { icon } from "../ui/icons";
import { openSheet, stepper, toggle } from "../ui/controls";

export function openHostSettings() {
  const c = copy.hostSettings;
  const s = session.get().settings;

  const games = h(
    "div",
    { class: "game-toggles" },
    GAME_IDS.map((id) => {
      const g = GAMES[id];
      const row = toggle(g.name, s.enabled[id], (v) =>
        updateSettings({ enabled: { ...session.get().settings.enabled, [id]: v } }),
        `${g.blurb} · ${c.minPlayers(g.minPlayers)}`
      );
      row.dataset.game = id;
      row.prepend(h("span", { class: "game-chip-icon" }, icon(g.icon, "icon-game")));
      return row;
    })
  );

  const close = h("button", { class: "btn btn-primary btn-block", type: "button" }, c.done);

  const body = h(
    "div",
    { class: "stack" },
    h("div", { class: "field" }, h("span", { class: "label" }, c.games), games),
    stepper(c.perRound, s.gamesPerRound, SETTINGS_LIMITS.gamesPerRound, 1, String, (v) => updateSettings({ gamesPerRound: v })),
    stepper(c.readyTimer, s.readySeconds, SETTINGS_LIMITS.readySeconds, 5, c.seconds, (v) => updateSettings({ readySeconds: v })),
    close
  );
  const sheet = openSheet(c.title, body);
  close.addEventListener("click", sheet.close);
}
