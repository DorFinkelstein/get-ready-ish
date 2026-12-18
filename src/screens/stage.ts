// The game stage: a header with the game's identity and live totals, and the mini-game itself.
import { h } from "../core/dom";
import { copy } from "../core/copy";
import { session } from "../core/session";
import { GAMES } from "../games/registry";
import { MODULES } from "../games/modules";
import { mountGame } from "../games/runtime";
import { icon } from "../ui/icons";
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

  const container = h("div", { class: "game-root" });
  root.append(
    h("div", { class: "stage", dataset: { game: game.id } },
      h("header", { class: "stage-bar" },
        h("span", { class: "stage-icon" }, icon(game.icon, "icon-game")),
        h("h1", { class: "stage-title" }, game.name),
        h("span", { class: "pill" }, copy.intro.gameOf(round.index + 1, round.gameIds.length))
      ),
      scoreStrip,
      container
    )
  );

  return mountGame(container, MODULES[gameId], `${round.id}-${round.index}`);
};
