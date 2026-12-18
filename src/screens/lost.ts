import { h } from "../core/dom";
import { copy } from "../core/copy";
import { goHome, rejoin, session } from "../core/session";
import { icon } from "../ui/icons";
import type { Screen } from "./types";

export const lostScreen: Screen = (root) => {
  const c = copy.lost;
  const closed = session.get().lostReason === "closed";
  root.append(
    h("div", { class: "lost" },
      h("section", { class: "card lost-card pop-in" },
        h("div", { class: "lost-art" }, icon("plug", "plug-art")),
        h("h1", { class: "screen-title" }, closed ? c.closedTitle : c.title),
        h("p", { class: "muted" }, closed ? c.closedBody : c.body),
        h("div", { class: "stack-sm" },
          closed ? null : h("button", { class: "btn btn-primary btn-lg btn-block", type: "button", on: { click: rejoin } }, c.rejoin),
          h("button", { class: closed ? "btn btn-primary btn-lg btn-block" : "btn btn-ghost btn-block", type: "button", on: { click: goHome } }, c.home)
        )
      )
    )
  );
};
