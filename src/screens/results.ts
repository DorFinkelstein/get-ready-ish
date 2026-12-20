import { clock } from "../core/clock";
import { countUp, h, motionReduced } from "../core/dom";
import { copy } from "../core/copy";
import { play } from "../core/audio";
import { backToLobby, session, type Player } from "../core/session";
import { icon } from "../ui/icons";
import { avatarBadge } from "../ui/parts";
import { showReactions } from "../ui/reactions";
import type { Screen } from "./types";

// Reveal order: 3rd, then 2nd, then 1st. Visual order on the podium: 2nd, 1st, 3rd.
const REVEAL_DELAY: Record<number, number> = { 3: 300, 2: 1000, 1: 1900 };

export const resultsScreen: Screen = (root) => {
  const c = copy.results;
  const s = session.get();
  const start = s.round?.scoresAtStart ?? {};
  const ranked = [...s.players].sort((a, b) => b.score - a.score);

  // Competition ranking: ties share a place (1, 1, 3).
  const place = new Map<string, number>();
  ranked.forEach((p, i) => place.set(p.id, i > 0 && p.score === ranked[i - 1].score ? place.get(ranked[i - 1].id)! : i + 1));

  const top = ranked.slice(0, 3);
  const rest = ranked.slice(3);
  const winners = ranked.filter((p) => place.get(p.id) === 1);
  const timers: number[] = [];
  const quick = motionReduced();

  const column = (p: Player, slot: number) => {
    const rank = place.get(p.id)!;
    const pts = h("span", { class: "podium-pts" }, "0");
    const gained = p.score - (start[p.id] ?? 0);
    const col = h("li", { class: `podium-col slot-${slot} place-${Math.min(rank, 3)}${p.id === s.selfId ? " is-me" : ""}` },
      h("div", { class: "podium-who" },
        rank === 1 ? h("span", { class: "podium-crown" }, icon("crown")) : null,
        avatarBadge(p, "lg"),
        h("span", { class: "podium-name" }, p.name),
        h("span", { class: "podium-score" }, pts, h("span", { class: "podium-unit" }, " pts")),
        gained > 0 ? h("span", { class: "podium-gain" }, `+${gained} this round`) : null
      ),
      h("div", { class: "podium-block" }, h("span", { class: "podium-rank" }, String(rank)))
    );
    timers.push(clock.setTimeout(() => {
      col.classList.add("is-up");
      countUp(pts, 0, p.score, 800);
      play(slot === 1 ? "results.winner" : "results.reveal");
    }, quick ? 0 : REVEAL_DELAY[slot]));
    return col;
  };

  // slots by position in the ranking (not by tied place) so the podium always has a shape
  const podium = h("ol", { class: "podium" },
    top[1] ? column(top[1], 2) : null,
    top[0] ? column(top[0], 1) : null,
    top[2] ? column(top[2], 3) : null
  );

  const headline = h("p", { class: "results-headline" },
    winners.length > 1 ? c.tie : c.winner(winners[0]?.name ?? "")
  );
  timers.push(clock.setTimeout(() => headline.classList.add("is-shown"), quick ? 0 : 2500));

  const restList = rest.length
    ? h("ol", { class: "rest-list", start: 4 },
        rest.map((p) => h("li", { class: `rest-row${p.id === s.selfId ? " is-me" : ""}` },
          h("span", { class: "rest-rank" }, String(place.get(p.id))),
          avatarBadge(p, "sm"),
          h("span", { class: "rest-name" }, p.name),
          h("span", { class: "rest-pts" }, c.pts(p.score))
        )))
    : null;

  const foot = s.isHost
    ? h("button", { class: "btn btn-primary btn-lg", type: "button", on: { click: backToLobby } }, c.back)
    : h("p", { class: "waiting-note" }, h("span", { class: "dots", "aria-hidden": "true" }, h("i"), h("i"), h("i")), c.waiting);

  root.append(
    h("div", { class: "results" },
      h("h1", { class: "screen-title" }, c.title),
      podium,
      headline,
      restList,
      h("div", { class: "results-foot" }, foot)
    )
  );

  const hideReactions = showReactions();
  return () => {
    timers.forEach(clock.clearTimeout);
    hideReactions();
  };
};
