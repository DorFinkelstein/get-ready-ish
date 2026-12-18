// Shared by the "everyone plays alone against the same clock, highest number wins" games
// (Aim, Flappy Bird): host tally, countdown and clock, live board, results.
import { clear, h, replay } from "../core/dom";
import { play } from "../core/audio";
import { avatarBadge } from "../ui/parts";
import type { GameCtx } from "./runtime";
import { pointsList, resultsFooter, verdict } from "./ui";

export interface RaceMy {
  startsAt: number; // host clock
  durationMs: number;
}
interface Row {
  id: string;
  n: number;
}

/** Results come a little after the end, so the last scores in flight still count. */
const GRACE_MS = 1500;

export function dealRace(ids: string[], cfg: { countdownMs: number; durationSeconds: number }) {
  const my: RaceMy = { startsAt: Date.now() + cfg.countdownMs, durationMs: cfg.durationSeconds * 1000 };
  return { perPlayer: Object.fromEntries(ids.map((id) => [id, my])), secret: null };
}

interface HostOptions {
  perPoint: number; // one point for every full `perPoint`
  winnerBonus: number;
  /** The highest number anyone could have by now; anything above is refused. */
  maxAt?(msSinceStart: number): number;
}

/** Host only: collects {k:"score", n}, shares the standings, then sends the results. */
export function raceHost(ctx: GameCtx<RaceMy, null>, opts: HostOptions) {
  const ids = ctx.players.map((p) => p.id);
  const { startsAt, durationMs } = ctx.my;
  const scores: Record<string, number> = Object.fromEntries(ids.map((id) => [id, 0]));
  let dirty = false;
  let done = false;
  ctx.on("score", (p, from) => {
    if (done || !ids.includes(from)) return;
    const n = Number(p.n);
    if (!Number.isInteger(n) || n <= scores[from]) return;
    if (opts.maxAt && n > opts.maxAt(Date.now() - startsAt)) return;
    scores[from] = n;
    dirty = true;
  });
  ctx.every(250, () => {
    if (!dirty || done) return;
    dirty = false;
    ctx.broadcast({ k: "scores", s: scores });
  });
  ctx.later(startsAt + durationMs + GRACE_MS - Date.now(), () => {
    done = true;
    const rows: Row[] = ids.map((id) => ({ id, n: scores[id] })).sort((a, b) => b.n - a.n);
    const max = rows[0]?.n ?? 0;
    const winners = max > 0 ? rows.filter((r) => r.n === max).map((r) => r.id) : [];
    const points: Record<string, number> = {};
    for (const { id, n } of rows) {
      points[id] = Math.floor(n / opts.perPoint) + (winners.includes(id) ? opts.winnerBonus : 0);
    }
    ctx.broadcast({ k: "result", rows, winners, points });
  });
}

interface ViewOptions {
  arena: HTMLElement; // the play area; the countdown is laid over it
  copy: {
    getReady: string; go: string; timeUp: string; tallying: string;
    winner(name: string): string; tie: string; nobody: string;
  };
  label: string; // next to the big number
  hint: string;
  amount(n: number): string; // "12 hits"
  onStart(): void;
  onEnd(): void;
}

/** Everyone: builds the screen and runs the clock. `setScore` updates my number everywhere. */
export function raceView(ctx: GameCtx<RaceMy, null>, opts: ViewOptions) {
  const c = opts.copy;
  const root = ctx.container;
  const ids = ctx.players.map((p) => p.id);
  const { startsAt, durationMs } = ctx.my;
  const localStart = ctx.toLocal(startsAt);
  const localEnd = localStart + durationMs;

  const scoreNum = h("span", { class: "race-score-n" }, "0");
  const timeNum = h("span", { class: "race-time-n" }, String(Math.round(durationMs / 1000)));
  const timeFill = h("span", { class: "race-time-fill" });
  const hud = h("div", { class: "race-hud" },
    h("div", { class: "race-score" }, scoreNum, h("span", { class: "race-score-label" }, opts.label)),
    h("div", { class: "race-time" }, h("span", { class: "race-time-track" }, timeFill), timeNum)
  );
  const countEl = h("span", { class: "race-count" }, "3");
  const overlay = h("div", { class: "race-overlay" }, h("span", { class: "race-overlay-label" }, c.getReady), countEl);
  opts.arena.append(overlay);
  const board = h("ol", { class: "race-board" });
  root.append(
    h("div", { class: "race pop-in" },
      h("div", { class: "race-play" }, hud, opts.arena, h("p", { class: "hint center" }, opts.hint)),
      h("aside", { class: "card race-side" }, board)
    )
  );

  // ---- live board
  const counts: Record<string, number> = Object.fromEntries(ids.map((id) => [id, 0]));
  const renderBoard = () => {
    const rows = ids.map((id) => ({ id, n: counts[id] })).sort((a, b) => b.n - a.n);
    const max = Math.max(1, rows[0].n);
    board.replaceChildren(
      ...rows.map((r) => {
        const p = ctx.player(r.id);
        return h("li", { class: `race-row${r.id === ctx.selfId ? " is-me" : ""}` },
          p ? avatarBadge(p, "sm") : null,
          h("span", { class: "race-row-main" },
            h("span", { class: "race-row-name" }, p?.name ?? "???"),
            h("span", { class: "race-row-bar" }, h("span", { style: `transform:scaleX(${r.n / max})` }))
          ),
          h("span", { class: "race-row-n" }, String(r.n))
        );
      })
    );
  };
  renderBoard();
  ctx.on("scores", (p) => {
    const s = p.s as Record<string, number>;
    for (const id of ids) if (id !== ctx.selfId) counts[id] = s[id] ?? counts[id];
    renderBoard();
  });

  const setScore = (n: number) => {
    counts[ctx.selfId] = n;
    scoreNum.textContent = String(n);
    replay(scoreNum, "bump");
    ctx.toHost({ k: "score", n });
    renderBoard();
  };

  // ---- clock: countdown -> play -> time's up
  let phase: "countdown" | "playing" | "over" = "countdown";
  let lastCount = -1;
  let raf = 0;
  const end = () => {
    if (phase === "over") return;
    phase = "over";
    opts.onEnd();
    timeFill.style.transform = "scaleX(0)";
    timeNum.textContent = "0";
    ctx.toHost({ k: "score", n: counts[ctx.selfId] });
    overlay.replaceChildren(
      h("span", { class: "race-count is-done" }, c.timeUp),
      h("span", { class: "race-overlay-label" }, c.tallying)
    );
    overlay.classList.remove("is-hidden");
  };
  const frame = () => {
    const now = Date.now();
    if (now >= localEnd) return end();
    if (now < localStart) {
      const n = Math.min(3, Math.ceil((localStart - now) / 1000));
      if (n !== lastCount) {
        lastCount = n;
        countEl.textContent = String(n);
        replay(countEl, "race-tick");
        play("intro.tick");
      }
    } else {
      if (phase === "countdown") {
        phase = "playing";
        overlay.classList.add("is-hidden");
        countEl.textContent = c.go;
        play("intro.go");
        opts.onStart();
      }
      const left = localEnd - now;
      timeFill.style.transform = `scaleX(${left / durationMs})`;
      timeNum.textContent = String(Math.ceil(left / 1000));
      hud.classList.toggle("is-urgent", left <= 5000);
    }
    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);
  ctx.onCleanup(() => cancelAnimationFrame(raf));

  // ---- results
  ctx.on("result", (p) => {
    cancelAnimationFrame(raf);
    end();
    const rows = p.rows as Row[];
    const winners = p.winners as string[];
    const points = p.points as Record<string, number>;
    const title = !winners.length ? c.nobody : winners.length > 1 ? c.tie : c.winner(ctx.player(winners[0])?.name ?? "Someone");
    const max = Math.max(1, rows[0]?.n ?? 0);
    play("results.winner");
    clear(root);
    root.append(
      h("div", { class: "game-results" },
        verdict(title, null, winners.length ? "good" : "neutral"),
        h("ol", { class: "race-results card pop-in" },
          rows.map((r, i) => {
            const pl = ctx.player(r.id);
            const won = winners.includes(r.id);
            return h("li", { class: `race-result${won ? " is-winner" : ""}${r.id === ctx.selfId ? " is-me" : ""}`, style: `--i:${i}` },
              h("span", { class: "race-result-rank" }, String(rows.findIndex((x) => x.n === r.n) + 1)),
              pl ? avatarBadge(pl, "sm") : null,
              h("span", { class: "race-row-main" },
                h("span", { class: "race-row-name" }, pl?.name ?? "???"),
                h("span", { class: "race-row-bar" }, h("span", { style: `--w:${r.n / max}` }))
              ),
              h("span", { class: "race-row-n" }, opts.amount(r.n))
            );
          })
        ),
        pointsList(ctx, points),
        resultsFooter(ctx, points)
      )
    );
  });

  return { setScore };
}
