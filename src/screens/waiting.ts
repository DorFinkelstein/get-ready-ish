// You (re)joined while the others are in the middle of a mini-game. The next one starts with you.
import { h } from "../core/dom";
import { copy } from "../core/copy";
import { leaveLobby, session, type SessionState } from "../core/session";
import { GAMES } from "../games/registry";
import { icon } from "../ui/icons";
import { openIdleGames } from "./idleGames";
import type { Screen } from "./types";

export const waitingScreen: Screen = (root) => {
  const c = copy.waiting;
  let closeIdle: (() => void) | undefined;

  const badge = h("div", { class: "game-badge" });
  const now = h("p", { class: "waiting-now" });
  const gameOf = h("span", { class: "pill" });
  const body = h("p", { class: "muted", role: "status" });
  const points = session.get().waiting.find((p) => p.id === session.get().selfId)?.score ?? 0;
  const idle = h("button", { class: "btn btn-primary btn-lg btn-block", type: "button" }, copy.lobby.idleGames);
  idle.addEventListener("click", () => (closeIdle = openIdleGames()));
  const leave = h("button", { class: "btn btn-ghost btn-block", type: "button" }, c.leave);
  leave.addEventListener("click", leaveLobby);

  root.append(
    h("div", { class: "lost" },
      h("section", { class: "card lost-card waiting-card pop-in" },
        gameOf, badge, now,
        h("h1", { class: "screen-title" }, c.title),
        body,
        points > 0 ? h("p", { class: "muted" }, c.points(points)) : null,
        h("div", { class: "stack-sm" }, h("p", { class: "hint center" }, c.idle), idle, leave)
      )
    )
  );

  function render({ round }: SessionState) {
    if (!round) return;
    const game = GAMES[round.gameIds[round.index]];
    gameOf.textContent = copy.intro.gameOf(round.index + 1, round.gameIds.length);
    badge.dataset.game = game.id;
    badge.replaceChildren(icon(game.icon, "icon-game"));
    now.textContent = `${c.now}: ${game.name}`;
    body.textContent = round.index + 1 < round.gameIds.length ? c.body : c.bodyLast;
  }
  render(session.get());
  const unsub = session.subscribe((s) => s.phase === "waiting" && render(s));
  return () => {
    unsub();
    closeIdle?.(); // the next game is starting
  };
};
