import { h } from "../core/dom";
import { copy } from "../core/copy";
import { goHome, rejoin, session, type SessionState } from "../core/session";
import { icon } from "../ui/icons";
import type { Screen } from "./types";

export const lostScreen: Screen = (root) => {
  const c = copy.lost;
  const reason = session.get().lostReason;
  const [title, body] =
    reason === "closed" ? [c.closedTitle, c.closedBody] : reason === "replaced" ? [c.replacedTitle, c.replacedBody] : [c.title, c.body];
  const again = h("button", { class: "btn btn-primary btn-lg btn-block", type: "button" }, c.rejoin);
  again.addEventListener("click", () => void rejoin());
  const error = h("p", { class: "form-error", role: "alert" });
  root.append(
    h("div", { class: "lost" },
      h("section", { class: "card lost-card pop-in" },
        h("div", { class: "lost-art" }, icon("plug", "plug-art")),
        h("h1", { class: "screen-title" }, title),
        h("p", { class: "muted" }, body),
        error,
        h("div", { class: "stack-sm" },
          again,
          h("button", { class: "btn btn-ghost btn-block", type: "button", on: { click: goHome } }, c.home)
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
