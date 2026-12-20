// The game stage: a header with the game's identity and live totals, and the mini-game itself.
import { h } from "../core/dom";
import { copy } from "../core/copy";
import { session } from "../core/session";
import { GAMES } from "../games/registry";
import { MODULES } from "../games/modules";
import { mountGame } from "../games/runtime";
import { icon } from "../ui/icons";
import { placeDock } from "../ui/dock";
import { avatarBadge } from "../ui/parts";
import type { Screen } from "./types";

export const stageScreen: Screen = (root) => {
  const s = session.get();
  const round = s.round!;
  const gameId = round.gameIds[round.index];
  const game = GAMES[gameId];

  const scoreStrip = h(
    "ul",
    { class: "score-strip", "aria-label": "Total scores" },
    [...s.players]
      .sort((a, b) => b.score - a.score)
      .map((p) => h("li", { class: `score-pip${p.id === s.selfId ? " is-me" : ""}` }, avatarBadge(p, "sm"), h("span", null, String(p.score))))
  );

  // The round can get shorter while we play, if someone leaves.
  const gameOf = h("span", { class: "pill" });
  const renderGameOf = () => {
    const r = session.get().round;
    if (r) gameOf.textContent = copy.intro.gameOf(r.index + 1, r.gameIds.length);
  };
  renderGameOf();
  const unsub = session.subscribe((st) => st.phase === "playing" && renderGameOf());

  const dockSlot = h("div", { class: "dock-slot" });
  const container = h("div", { class: "game-root" });
  root.append(
    h("div", { class: "stage", dataset: { game: game.id } },
      h("header", { class: "stage-bar" },
        h("span", { class: "stage-icon" }, icon(game.icon, "icon-game")),
        h("h1", { class: "stage-title" }, game.name),
        gameOf
      ),
      h("div", { class: "stage-scores" }, scoreStrip, dockSlot),
      container
    )
  );

  const undock = placeDock(dockSlot);
  const unmount = mountGame(container, MODULES[gameId], `${round.id}-${round.index}`);
  return () => {
    unsub();
    unmount();
    undock();
  };
};
