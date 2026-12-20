// Aim: everyone gets their own board and the same clock. Smash targets; one you miss hops
// somewhere else. Most hits wins. (Ported from Broken Reception and redesigned.)
import { clock } from "../core/clock";
import { h, motionReduced, svg } from "../core/dom";
import { copy } from "../core/copy";
import { play } from "../core/audio";
import { GAMES } from "./registry";
import { AIM as CFG } from "./config";
import { dealRace, raceHost, raceView, type RaceMy } from "./race";
import type { GameModule } from "./runtime";

const TARGET_ART = `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
  <circle class="tg-life" cx="50" cy="50" r="47" pathLength="100"/>
  <circle class="tg-ring tg-r1" cx="50" cy="50" r="38"/>
  <circle class="tg-ring tg-r2" cx="50" cy="50" r="27"/>
  <circle class="tg-ring tg-r3" cx="50" cy="50" r="16"/>
  <circle class="tg-ring tg-r4" cx="50" cy="50" r="6.5"/>
</svg>`;

/** The board and its targets, without a clock. Also used by Idle Games. */
export function aimBoard(onHit: (hits: number) => void) {
  const arena = h("div", { class: "aim-arena", "aria-label": copy.aim.tapHint });

  // ---- targets
  let hits = 0;
  let playing = false;
  let target: HTMLButtonElement | null = null;
  let lastPos = { x: 50, y: 50 };
  const quick = motionReduced();

  const spawn = (waiting = false) => {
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
    const t = h("button", { class: `aim-target${waiting ? " is-waiting" : ""}`, type: "button", "aria-label": "target", style: `left:${x}%;top:${y}%;--life:${CFG.targetLifeMs}ms` });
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
      clock.setTimeout(() => t.remove(), 160);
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
    clock.setTimeout(() => fx.remove(), 700);
  };

  const hit = (t: HTMLButtonElement, x: number, y: number) => {
    if (!playing || target !== t) return;
    hits++;
    onHit(hits);
    play("ui.click");
    target = null;
    t.classList.add("is-hit");
    clock.setTimeout(() => t.remove(), 180);
    if (!quick) burst(x, y);
    spawn();
  };

  arena.addEventListener("pointerdown", (e) => {
    if (!playing || e.target !== arena) return;
    const r = arena.getBoundingClientRect();
    const miss = h("span", { class: "aim-miss", style: `left:${e.clientX - r.left}px;top:${e.clientY - r.top}px` });
    arena.append(miss);
    clock.setTimeout(() => miss.remove(), 450);
  });

  return {
    arena,
    /** `waiting`: the first target stays put until it's hit. */
    begin(waiting = false) {
      playing = true;
      spawn(waiting);
    },
    end() {
      playing = false;
      target?.remove();
      target = null;
    },
  };
}

const aim: GameModule<RaceMy, null> = {
  info: GAMES.aim,

  setup: (ids) => dealRace(ids, CFG),

  run(ctx) {
    const c = copy.aim;
    if (ctx.isHost) raceHost(ctx, { perPoint: CFG.hitsPerPoint, winnerBonus: CFG.winnerBonus });

    const board = aimBoard((hits) => race.setScore(hits));
    const race = raceView(ctx, {
      arena: board.arena, copy: c, label: c.hits, hint: c.tapHint, amount: c.destroyed,
      onStart: () => board.begin(),
      onEnd: board.end,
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
        b.toHost({ k: "score", n });
      }
      b.later(skill + Math.random() * 300, tick);
    };
    b.later(Math.max(0, start - clock.now()), tick);
  },
};

export default aim;
