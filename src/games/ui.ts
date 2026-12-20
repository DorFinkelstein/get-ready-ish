// Pieces shared by every mini-game screen.
import { clock } from "../core/clock";
import { h, motionReduced, setText } from "../core/dom";
import { copy } from "../core/copy";
import { avatarBadge } from "../ui/parts";
import { showReactions } from "../ui/reactions";
import { notePoints, type Player } from "../core/session";
import type { GameCtx } from "./runtime";
import { RESULTS_AUTO_ADVANCE_MS } from "./config";

/** A shrinking bar for a deadline (local clock). Turns amber for the last 5 seconds. */
export function timerBar(ctx: GameCtx<any, any>, endsAtLocal: number, totalMs: number) {
  const fill = h("span", { class: "tbar-fill" });
  const secs = h("span", { class: "tbar-secs" });
  const el = h("div", { class: "tbar", role: "timer" }, h("span", { class: "tbar-track" }, fill), secs);
  let raf = 0;
  let stopped = false;
  const tick = () => {
    if (stopped) return;
    const left = Math.max(0, endsAtLocal - clock.now());
    fill.style.transform = `scaleX(${Math.min(1, left / totalMs)})`;
    setText(secs, `${Math.ceil(left / 1000)}s`);
    el.classList.toggle("is-urgent", left <= 5000);
    if (left > 0) raf = clock.requestFrame(tick);
  };
  tick();
  const stop = () => {
    stopped = true;
    clock.cancelFrame(raf);
  };
  ctx.onCleanup(stop);
  return { el, stop };
}

/**
 * A phone's keyboard covers half the screen and doesn't change dvh. Keeps --room (what's left, in px)
 * and `is-tight` (under `tightBelow`) up to date on `wrap`, and brings the game into view. Returns a stop function.
 */
export function roomForKeyboard(root: HTMLElement, wrap: HTMLElement, tightBelow: number, scroll: () => boolean, onFit?: () => void) {
  const vv = window.visualViewport;
  const fit = () => {
    const room = vv?.height ?? window.innerHeight;
    const tight = room < tightBelow;
    wrap.style.setProperty("--room", `${room}px`);
    wrap.classList.toggle("is-tight", tight);
    root.style.scrollMarginTop = "14px";
    if (tight && scroll()) root.scrollIntoView({ block: "start" }); // not wrap: it's still popping in
    onFit?.();
  };
  fit();
  vv?.addEventListener("resize", fit);
  return () => vv?.removeEventListener("resize", fit);
}

/** Avatar + name, inline. */
export function who(p: Player | undefined, selfId: string, size: "sm" | "md" = "sm") {
  if (!p) return h("span", { class: "who" }, "???");
  return h("span", { class: `who${p.id === selfId ? " is-me" : ""}` },
    avatarBadge(p, size),
    h("span", { class: "who-name" }, p.name),
    p.id === selfId ? h("span", { class: "who-you" }, copy.game.you) : null
  );
}

/** "Points this game" list, highest first. */
export function pointsList(ctx: GameCtx<any, any>, points: Record<string, number>) {
  const rows = ctx.players
    .map((p) => ({ p, n: points[p.id] ?? 0 }))
    .sort((a, b) => b.n - a.n);
  const any = rows.some((r) => r.n > 0);
  return h("section", { class: "points" },
    h("h3", { class: "points-title" }, copy.game.pointsTitle),
    any
      ? h("ul", { class: "points-list" },
          rows.map(({ p, n }, i) =>
            h("li", { class: `points-row${n > 0 ? " is-scored" : ""}`, style: `--i:${i}` },
              who(p, ctx.selfId),
              h("span", { class: "points-n" }, copy.game.plus(n))
            )))
      : h("p", { class: "muted" }, copy.game.noPoints)
  );
}

/** Host: "Next game" (auto after a while). Guests: a waiting note. Everyone: the reactions bar. */
export function resultsFooter(ctx: GameCtx<any, any>, points: Record<string, number>) {
  notePoints(points);
  ctx.onCleanup(showReactions());
  if (!ctx.isHost) {
    return h("div", { class: "game-foot" },
      h("p", { class: "waiting-note" }, h("span", { class: "dots", "aria-hidden": "true" }, h("i"), h("i"), h("i")), copy.game.waitingHost));
  }
  const label = () => (ctx.isLastGame ? copy.game.toResults : copy.game.next);
  const btn = h("button", { class: "btn btn-primary btn-lg", type: "button" }, label());
  const auto = h("p", { class: "hint center" });
  btn.addEventListener("click", () => ctx.finish(points));
  const endsAt = clock.now() + RESULTS_AUTO_ADVANCE_MS;
  ctx.every(500, () => {
    const left = Math.ceil((endsAt - clock.now()) / 1000);
    setText(auto, left <= 10 ? copy.game.autoNext(Math.max(0, left)) : "");
    setText(btn, label()); // the games after this one can be dropped or come back while this is on screen
    if (left <= 0) ctx.finish(points);
  });
  return h("div", { class: "game-foot" }, btn, auto);
}

/** A big headline card used at the top of each game's results. */
export function verdict(title: string, sub?: Node | string | null, tone: "good" | "bad" | "neutral" = "neutral") {
  return h("div", { class: `verdict tone-${tone} pop-in` },
    h("h2", { class: "verdict-title" }, title),
    sub ? h("div", { class: "verdict-sub" }, sub) : null
  );
}

/** Tally votes: returns counts and the ids that got the most (empty if nobody voted). */
export function tally(votes: Record<string, string | null>) {
  const counts: Record<string, number> = {};
  for (const target of Object.values(votes)) if (target) counts[target] = (counts[target] ?? 0) + 1;
  const max = Math.max(0, ...Object.values(counts));
  const top = max > 0 ? Object.keys(counts).filter((id) => counts[id] === max) : [];
  return { counts, top };
}

export { shuffle } from "../core/random";

export const pick = <T,>(arr: readonly T[]): T => arr[Math.floor(Math.random() * arr.length)];

export const reduced = motionReduced;
