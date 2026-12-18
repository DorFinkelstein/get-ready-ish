// Aim: everyone gets their own board and the same clock. Smash targets; one you miss hops
// somewhere else. Most hits wins. (Ported from Broken Reception and redesigned.)
import { clear, h, motionReduced, replay } from "../core/dom";
import { copy } from "../core/copy";
import { play } from "../core/audio";
import { svg } from "../core/dom";
import { avatarBadge } from "../ui/parts";
import { GAMES } from "./registry";
import { AIM as CFG } from "./config";
import type { GameModule } from "./runtime";
import { pointsList, resultsFooter, verdict } from "./ui";

interface My {
  startsAt: number; // host clock
  durationMs: number;
}
interface Row {
  id: string;
  n: number;
}

const TARGET_ART = `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
  <circle class="tg-life" cx="50" cy="50" r="47" pathLength="100"/>
  <circle class="tg-ring tg-r1" cx="50" cy="50" r="38"/>
  <circle class="tg-ring tg-r2" cx="50" cy="50" r="27"/>
  <circle class="tg-ring tg-r3" cx="50" cy="50" r="16"/>
  <circle class="tg-ring tg-r4" cx="50" cy="50" r="6.5"/>
</svg>`;

const aim: GameModule<My, null> = {
  info: GAMES.aim,

  setup(ids) {
    const my: My = { startsAt: Date.now() + CFG.countdownMs, durationMs: CFG.durationSeconds * 1000 };
    return { perPlayer: Object.fromEntries(ids.map((id) => [id, my])), secret: null };
  },

  run(ctx) {
    const c = copy.aim;
    const root = ctx.container;
    const ids = ctx.players.map((p) => p.id);
    const { startsAt, durationMs } = ctx.my;

    // ---------------------------------------------------------------- host logic
    if (ctx.isHost) {
      const scores: Record<string, number> = Object.fromEntries(ids.map((id) => [id, 0]));
      let dirty = false;
      let done = false;
      ctx.on("hit", (p, from) => {
        if (done || !ids.includes(from)) return;
        const n = Number(p.n) || 0;
        if (n > scores[from]) {
          scores[from] = n;
          dirty = true;
        }
      });
      ctx.every(250, () => {
        if (!dirty || done) return;
        dirty = false;
        ctx.broadcast({ k: "scores", s: scores });
      });
      // Results a little after the end, so the last hits in flight still count.
      ctx.later(startsAt + durationMs + 1500 - Date.now(), () => {
        done = true;
        const rows: Row[] = ids.map((id) => ({ id, n: scores[id] })).sort((a, b) => b.n - a.n);
        const max = rows[0]?.n ?? 0;
        const winners = max > 0 ? rows.filter((r) => r.n === max).map((r) => r.id) : [];
        const points: Record<string, number> = {};
        for (const { id, n } of rows) {
          points[id] = Math.floor(n / CFG.hitsPerPoint) + (winners.includes(id) ? CFG.winnerBonus : 0);
        }
        ctx.broadcast({ k: "result", rows, winners, points });
      });
    }

    // ---------------------------------------------------------------- view
    const localStart = ctx.toLocal(startsAt);
    const localEnd = localStart + durationMs;
    let hits = 0;
    let playing = false;

    const scoreNum = h("span", { class: "aim-score-n" }, "0");
    const timeNum = h("span", { class: "aim-time-n" }, String(Math.round(durationMs / 1000)));
    const timeFill = h("span", { class: "aim-time-fill" });
    const hud = h("div", { class: "aim-hud" },
      h("div", { class: "aim-score" }, scoreNum, h("span", { class: "aim-score-label" }, c.hits)),
      h("div", { class: "aim-time" }, h("span", { class: "aim-time-track" }, timeFill), timeNum)
    );

    const overlay = h("div", { class: "aim-overlay" },
      h("span", { class: "aim-overlay-label" }, c.getReady),
      h("span", { class: "aim-count" }, "3")
    );
    const countEl = overlay.querySelector(".aim-count")!;
    const arena = h("div", { class: "aim-arena", "aria-label": c.tapHint }, overlay);
    const board = h("ol", { class: "aim-board" });

    root.append(
      h("div", { class: "aim pop-in" },
        h("div", { class: "aim-play" }, hud, arena, h("p", { class: "hint center" }, c.tapHint)),
        h("aside", { class: "card aim-side" }, board)
      )
    );

    // ---- leaderboard
    const counts: Record<string, number> = Object.fromEntries(ids.map((id) => [id, 0]));
    const renderBoard = () => {
      const rows = ids.map((id) => ({ id, n: counts[id] })).sort((a, b) => b.n - a.n);
      const max = Math.max(1, rows[0].n);
      board.replaceChildren(
        ...rows.map((r) => {
          const p = ctx.player(r.id);
          return h("li", { class: `aim-row${r.id === ctx.selfId ? " is-me" : ""}` },
            p ? avatarBadge(p, "sm") : null,
            h("span", { class: "aim-row-main" },
              h("span", { class: "aim-row-name" }, p?.name ?? "???"),
              h("span", { class: "aim-row-bar" }, h("span", { style: `transform:scaleX(${r.n / max})` }))
            ),
            h("span", { class: "aim-row-n" }, String(r.n))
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

    // ---- targets
    let target: HTMLButtonElement | null = null;
    let lastPos = { x: 50, y: 50 };
    const quick = motionReduced();

    const spawn = () => {
      target?.remove();
      if (!playing) return;
      // Somewhere new, not right on top of the last one.
      let x = 0, y = 0;
      for (let i = 0; i < 8; i++) {
        x = 12 + Math.random() * 76;
        y = 14 + Math.random() * 72;
        if (Math.hypot(x - lastPos.x, y - lastPos.y) > 22) break;
      }
      lastPos = { x, y };
      const t = h("button", { class: "aim-target", type: "button", "aria-label": "target", style: `left:${x}%;top:${y}%;--life:${CFG.targetLifeMs}ms` });
      t.append(svg(TARGET_ART));
      t.addEventListener("pointerdown", (e) => {
        e.stopPropagation();
        e.preventDefault();
        hit(t, x, y);
      });
      // Too slow: it hops away.
      t.querySelector(".tg-life")!.addEventListener("animationend", () => {
        if (target !== t) return;
        t.classList.add("is-gone");
        target = null;
        window.setTimeout(() => t.remove(), 160);
        spawn();
      });
      arena.append(t);
      target = t;
    };

    const burst = (x: number, y: number) => {
      const fx = h("span", { class: "aim-burst", style: `left:${x}%;top:${y}%` },
        ...Array.from({ length: 8 }, (_, i) => h("i", { style: `--a:${i * 45 + Math.random() * 20}deg` })),
        h("b", null, "+1")
      );
      arena.append(fx);
      window.setTimeout(() => fx.remove(), 700);
    };

    const hit = (t: HTMLButtonElement, x: number, y: number) => {
      if (!playing || target !== t) return;
      hits++;
      counts[ctx.selfId] = hits;
      scoreNum.textContent = String(hits);
      replay(scoreNum, "bump");
      ctx.toHost({ k: "hit", n: hits });
      play("ui.click");
      target = null;
      t.classList.add("is-hit");
      window.setTimeout(() => t.remove(), 180);
      if (!quick) burst(x, y);
      renderBoard();
      spawn();
    };

    arena.addEventListener("pointerdown", (e) => {
      if (!playing || e.target !== arena) return;
      const r = arena.getBoundingClientRect();
      const miss = h("span", { class: "aim-miss", style: `left:${e.clientX - r.left}px;top:${e.clientY - r.top}px` });
      arena.append(miss);
      window.setTimeout(() => miss.remove(), 450);
    });

    // ---- clock: countdown -> play -> time's up
    let lastCount = -1;
    let raf = 0;
    const frame = () => {
      const now = Date.now();
      if (now < localStart) {
        const n = Math.ceil((localStart - now) / 1000);
        if (n !== lastCount) {
          lastCount = n;
          countEl.textContent = n > 3 ? "3" : String(n);
          replay(countEl, "aim-tick");
          play("intro.tick");
        }
      } else if (now < localEnd) {
        if (!playing) {
          playing = true;
          overlay.classList.add("is-hidden");
          countEl.textContent = c.go;
          play("intro.go");
          spawn();
        }
        const left = localEnd - now;
        timeFill.style.transform = `scaleX(${left / durationMs})`;
        timeNum.textContent = String(Math.ceil(left / 1000));
        hud.classList.toggle("is-urgent", left <= 5000);
      } else {
        if (playing || lastCount !== -2) endPlay();
        return;
      }
      raf = requestAnimationFrame(frame);
    };
    const endPlay = () => {
      playing = false;
      lastCount = -2;
      target?.remove();
      target = null;
      timeFill.style.transform = "scaleX(0)";
      timeNum.textContent = "0";
      ctx.toHost({ k: "hit", n: hits });
      overlay.replaceChildren(
        h("span", { class: "aim-count is-done" }, c.timeUp),
        h("span", { class: "aim-overlay-label" }, c.tallying)
      );
      overlay.classList.remove("is-hidden");
    };
    raf = requestAnimationFrame(frame);
    ctx.onCleanup(() => cancelAnimationFrame(raf));

    // ---------------------------------------------------------------- results
    ctx.on("result", (p) => {
      cancelAnimationFrame(raf);
      playing = false;
      const rows = p.rows as Row[];
      const winners = p.winners as string[];
      const points = p.points as Record<string, number>;
      const top = ctx.player(winners[0]);
      const title = !winners.length ? c.nobody : winners.length > 1 ? c.tie : c.winner(top?.name ?? "Someone");
      const max = Math.max(1, rows[0]?.n ?? 0);
      play("results.winner");
      clear(root);
      root.append(
        h("div", { class: "game-results" },
          verdict(title, null, winners.length ? "good" : "neutral"),
          h("ol", { class: "aim-results card pop-in" },
            rows.map((r, i) => {
              const pl = ctx.player(r.id);
              const won = winners.includes(r.id);
              return h("li", { class: `aim-result${won ? " is-winner" : ""}${r.id === ctx.selfId ? " is-me" : ""}`, style: `--i:${i}` },
                h("span", { class: "aim-result-rank" }, String(rows.findIndex((x) => x.n === r.n) + 1)),
                pl ? avatarBadge(pl, "sm") : null,
                h("span", { class: "aim-row-main" },
                  h("span", { class: "aim-row-name" }, pl?.name ?? "???"),
                  h("span", { class: "aim-row-bar" }, h("span", { style: `--w:${r.n / max}` }))
                ),
                h("span", { class: "aim-row-n" }, c.destroyed(r.n))
              );
            })
          ),
          pointsList(ctx, points),
          resultsFooter(ctx, points)
        )
      );
    });
  },

  bot(b) {
    let n = 0;
    const start = b.my.startsAt;
    const end = start + b.my.durationMs;
    const skill = 750 + Math.random() * 600; // roughly human speed on a phone
    const tick = () => {
      const now = b.hostNow();
      if (now >= end) return;
      if (now >= start) {
        n++;
        b.toHost({ k: "hit", n });
      }
      b.later(skill + Math.random() * 300, tick);
    };
    b.later(Math.max(0, start - Date.now()), tick);
  },
};

export default aim;
