// Shared by the "everyone plays alone against the same clock, highest number wins" games
// (Aim, Flappy Bird, T-Rex Runner): host tally, countdown and clock, live board, results.
import { clock } from "../core/clock";
import { clear, h, replay, setText } from "../core/dom";
import { play } from "../core/audio";
import { avatarBadge } from "../ui/parts";
import type { GameCtx, Life } from "./runtime";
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
  const my: RaceMy = { startsAt: clock.now() + cfg.countdownMs, durationMs: cfg.durationSeconds * 1000 };
  return { perPlayer: Object.fromEntries(ids.map((id) => [id, my])), secret: null };
}

interface HostOptions {
  perPoint: number; // one point for every full `perPoint`
  winnerBonus: number;
  /** The highest number anyone could have by now; anything above is refused. */
  maxAt?(msSinceStart: number): number;
  /** Scores come from the host's own calculations through `report`, not from the players. */
  countedByHost?: boolean;
  beforeResults?(): void;
}

/** Host only: collects {k:"score", n}, shares the standings, then sends the results. */
export function raceHost(ctx: GameCtx<RaceMy, null>, opts: HostOptions) {
  const ids = ctx.players.map((p) => p.id);
  const { startsAt, durationMs } = ctx.my;
  const scores: Record<string, number> = Object.fromEntries(ids.map((id) => [id, 0]));
  let dirty = false;
  let done = false;
  const report = (id: string, n: number) => {
    if (done || n <= scores[id]) return;
    scores[id] = n;
    dirty = true;
  };
  ctx.on("score", (p, from) => {
    if (opts.countedByHost || done || !ids.includes(from)) return;
    const n = Number(p.n);
    if (!Number.isInteger(n) || n <= scores[from]) return;
    if (opts.maxAt && n > opts.maxAt(clock.now() - startsAt)) return;
    report(from, n);
  });
  ctx.every(250, () => {
    if (!dirty || done) return;
    dirty = false;
    ctx.broadcast({ k: "scores", s: scores });
  });
  const finish = () => {
    if (done) return;
    opts.beforeResults?.();
    done = true;
    const rows: Row[] = ids.map((id) => ({ id, n: scores[id] })).sort((a, b) => b.n - a.n);
    const max = rows[0]?.n ?? 0;
    const winners = max > 0 ? rows.filter((r) => r.n === max).map((r) => r.id) : [];
    const points: Record<string, number> = {};
    for (const { id, n } of rows) {
      points[id] = Math.floor(n / opts.perPoint) + (winners.includes(id) ? opts.winnerBonus : 0);
    }
    ctx.broadcast({ k: "result", rows, winners, points });
  };
  ctx.later(startsAt + durationMs + GRACE_MS - clock.now(), finish);
  return { report, finish };
}

/** "Get ready, 3, 2, 1" over the play area, then out of the way. */
export function countdownOverlay(
  life: Life,
  opts: { arena: HTMLElement; localStart: number; getReady: string; go: string; onGo(): void }
) {
  const countEl = h("span", { class: "race-count" }, "3");
  const overlay = h("div", { class: "race-overlay" }, h("span", { class: "race-overlay-label" }, opts.getReady), countEl);
  opts.arena.append(overlay);
  let lastCount = -1;
  let raf = 0;
  const frame = () => {
    const left = opts.localStart - clock.now();
    if (left <= 0) {
      overlay.classList.add("is-hidden");
      countEl.textContent = opts.go;
      play("intro.go");
      return opts.onGo();
    }
    const n = Math.min(3, Math.ceil(left / 1000));
    if (n !== lastCount) {
      lastCount = n;
      countEl.textContent = String(n);
      replay(countEl, "race-tick");
      play("intro.tick");
    }
    raf = clock.requestFrame(frame);
  };
  raf = clock.requestFrame(frame);
  const stop = () => clock.cancelFrame(raf);
  life.onCleanup(stop);
  return { overlay, stop };
}

interface RankedRow {
  id: string;
  rank: number;
  won: boolean;
  share: number; // length of the bar, 0 to 1
  text: string;
}

/** Results: everyone in order, with a bar each. */
export function rankedList(ctx: GameCtx<any, any>, rows: RankedRow[]) {
  return h("ol", { class: "race-results card pop-in" },
    rows.map((r, i) => {
      const p = ctx.player(r.id);
      return h("li", { class: `race-result${r.won ? " is-winner" : ""}${r.id === ctx.selfId ? " is-me" : ""}`, style: `--i:${i}` },
        h("span", { class: "race-result-rank" }, String(r.rank)),
        p ? avatarBadge(p, "sm") : null,
        h("span", { class: "race-row-main" },
          h("span", { class: "race-row-name" }, p?.name ?? "???"),
          h("span", { class: "race-row-bar" }, h("span", { style: `--w:${r.share}` }))
        ),
        h("span", { class: "race-row-n" }, r.text)
      );
    })
  );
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
  countedByHost?: boolean; // as in HostOptions: setScore only updates my own screen
  rowClass?(id: string): string; // extra class for someone's row on the live board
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
  const board = h("ol", { class: "race-board" });
  root.append(
    h("div", { class: "race pop-in" },
      h("div", { class: "race-play" }, hud, opts.arena, h("p", { class: "hint center" }, opts.hint)),
      h("aside", { class: "card race-side" }, board)
    )
  );

  // ---- live board
  const counts: Record<string, number> = Object.fromEntries(ids.map((id) => [id, 0]));
  const seats = new Map(ids.map((id) => {
    const p = ctx.player(id);
    const bar = h("span");
    const n = h("span", { class: "race-row-n" });
    const el = h("li", null,
      p ? avatarBadge(p, "sm") : null,
      h("span", { class: "race-row-main" },
        h("span", { class: "race-row-name" }, p?.name ?? "???"),
        h("span", { class: "race-row-bar" }, bar)
      ),
      n
    );
    return [id, { el, bar, n }];
  }));
  let shownOrder = "";
  /** Runs on every hit, so it only touches what changed. */
  const renderBoard = () => {
    const rows = ids.map((id) => ({ id, n: counts[id] })).sort((a, b) => b.n - a.n);
    const max = Math.max(1, rows[0].n);
    for (const r of rows) {
      const { el, bar, n } = seats.get(r.id)!;
      const look = `race-row${r.id === ctx.selfId ? " is-me" : ""} ${opts.rowClass?.(r.id) ?? ""}`;
      if (el.className !== look) el.className = look;
      bar.style.transform = `scaleX(${r.n / max})`;
      setText(n, String(r.n));
    }
    const order = rows.map((r) => r.id).join();
    if (order === shownOrder) return;
    shownOrder = order;
    board.replaceChildren(...rows.map((r) => seats.get(r.id)!.el));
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
    if (!opts.countedByHost) ctx.toHost({ k: "score", n });
    renderBoard();
  };

  // ---- clock: countdown -> play -> time's up
  let over = false;
  let raf = 0;
  const frame = () => {
    const left = localEnd - clock.now();
    if (left <= 0) return end();
    timeFill.style.transform = `scaleX(${left / durationMs})`;
    setText(timeNum, String(Math.ceil(left / 1000)));
    hud.classList.toggle("is-urgent", left <= 5000);
    raf = clock.requestFrame(frame);
  };
  const countdown = countdownOverlay(ctx, {
    arena: opts.arena, localStart, getReady: c.getReady, go: c.go,
    onGo() {
      opts.onStart();
      frame();
    },
  });
  const end = () => {
    if (over) return;
    over = true;
    opts.onEnd();
    timeFill.style.transform = "scaleX(0)";
    timeNum.textContent = "0";
    if (!opts.countedByHost) ctx.toHost({ k: "score", n: counts[ctx.selfId] });
    countdown.overlay.replaceChildren(
      h("span", { class: "race-count is-done" }, c.timeUp),
      h("span", { class: "race-overlay-label" }, c.tallying)
    );
    countdown.overlay.classList.remove("is-hidden");
  };
  ctx.onCleanup(() => clock.cancelFrame(raf));

  // ---- results
  ctx.on("result", (p) => {
    clock.cancelFrame(raf);
    countdown.stop();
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
        rankedList(ctx, rows.map((r) => ({
          id: r.id, rank: rows.findIndex((x) => x.n === r.n) + 1, won: winners.includes(r.id), share: r.n / max, text: opts.amount(r.n),
        }))),
        pointsList(ctx, points),
        resultsFooter(ctx, points)
      )
    );
  });

  return { setScore, refresh: renderBoard };
}
