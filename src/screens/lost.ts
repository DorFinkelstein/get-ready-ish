import { h } from "../core/dom";
import { copy } from "../core/copy";
import { goHome, rejoin, session, type SessionState } from "../core/session";
import { icon } from "../ui/icons";
import type { Screen } from "./types";

export const lostScreen: Screen = (root) => {
  const c = copy.lost;
  const closed = session.get().lostReason === "closed";
  const again = h("button", { class: "btn btn-primary btn-lg btn-block", type: "button" }, c.rejoin);
  again.addEventListener("click", () => void rejoin());
  const error = h("p", { class: "form-error", role: "alert" });
  root.append(
    h("div", { class: "lost" },
      h("section", { class: "card lost-card pop-in" },
        h("div", { class: "lost-art" }, icon("plug", "plug-art")),
        h("h1", { class: "screen-title" }, closed ? c.closedTitle : c.title),
        h("p", { class: "muted" }, closed ? c.closedBody : c.body),
        closed ? null : error,
        h("div", { class: "stack-sm" },
          closed ? null : again,
          h("button", { class: closed ? "btn btn-primary btn-lg btn-block" : "btn btn-ghost btn-block", type: "button", on: { click: goHome } }, c.home)
        )
      )
    )
  );
  const render = (s: SessionState) => {
    again.disabled = s.rejoining;
    again.textContent = s.rejoining ? c.rejoining : c.rejoin;
    error.textContent = s.rejoining ? "" : s.error ?? "";
  };
  render(session.get());
  return session.subscribe((s) => s.phase === "lost" && render(s));
};
