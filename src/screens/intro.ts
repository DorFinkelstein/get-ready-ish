import { clock } from "../core/clock";
import { clear, h, replay } from "../core/dom";
import { copy } from "../core/copy";
import { play } from "../core/audio";
import { session, toggleReady, type SessionState } from "../core/session";
import { GAMES } from "../games/registry";
import { icon } from "../ui/icons";
import { avatarBadge } from "../ui/parts";
import type { Screen } from "./types";

const RING_R = 26;
const RING_LEN = 2 * Math.PI * RING_R;

export const introScreen: Screen = (root) => {
  const c = copy.intro;
  const s0 = session.get();
  const round = s0.round!;
  const game = GAMES[round.gameIds[round.index]];

  const ring = h("div", { class: "countdown", role: "timer", "aria-label": c.startsIn });
  ring.innerHTML = `<svg viewBox="0 0 64 64" aria-hidden="true"><circle class="cd-track" cx="32" cy="32" r="${RING_R}"/><circle class="cd-fill" cx="32" cy="32" r="${RING_R}" stroke-dasharray="${RING_LEN}" stroke-dashoffset="0"/></svg>`;
  const fill = ring.querySelector<SVGCircleElement>(".cd-fill")!;
  const secs = h("span", { class: "cd-secs" });
  ring.append(secs);

  const gameOf = h("span", { class: "pill" });
  const chips = h("ul", { class: "ready-chips" });
  const readyCount = h("span", { class: "ready-count" });
  const readyBtn = h("button", { class: "btn btn-primary btn-lg btn-block", type: "button" });
  readyBtn.addEventListener("click", () => {
    toggleReady();
    play("intro.ready");
  });

  root.append(
    h("div", { class: "intro", dataset: { game: game.id } },
      h("section", { class: "card intro-card pop-in" },
        gameOf,
        h("div", { class: "game-badge" }, icon(game.icon, "icon-game")),
        h("h1", { class: "game-title" }, game.name),
        h("p", { class: "rules" }, game.rules),
        h("div", { class: "intro-foot" },
          h("div", { class: "ready-block" }, readyCount, chips),
          ring
        ),
        readyBtn
      )
    )
  );

  const readyState = new Map<string, boolean>();
  function render(s: SessionState) {
    if (s.round) gameOf.textContent = c.gameOf(s.round.index + 1, s.round.gameIds.length);
    clear(chips);
    s.players.forEach((p) => {
      const chip = h("li", { class: `ready-chip${p.ready ? " is-ready" : ""}`, title: p.name },
        avatarBadge(p, "sm"),
        h("span", { class: "ready-check" }, icon("check"))
      );
      if (p.ready && readyState.get(p.id) === false) replay(chip, "bounce");
      readyState.set(p.id, p.ready);
      chips.append(chip);
    });
    const ready = s.players.filter((p) => p.ready).length;
    readyCount.textContent = c.readyCount(ready, s.players.length);
    const mine = s.players.find((p) => p.id === s.selfId);
    readyBtn.textContent = mine?.ready ? c.notReady : c.ready;
    readyBtn.classList.toggle("btn-secondary", !!mine?.ready);
    readyBtn.classList.toggle("btn-primary", !mine?.ready);
  }

  const total = s0.settings.readySeconds * 1000;
  let lastSec = -1;
  let raf = 0;
  const tick = () => {
    const r = session.get().round;
    if (!r) return;
    const left = Math.max(0, r.introEndsAt - clock.now());
    fill.setAttribute("stroke-dashoffset", String(RING_LEN * (1 - left / total)));
    const sec = Math.ceil(left / 1000);
    if (sec !== lastSec) {
      secs.textContent = String(sec);
      if (sec <= 5 && sec > 0) {
        ring.classList.add("is-urgent");
        replay(secs, "tick");
        play("intro.tick");
      }
      lastSec = sec;
    }
    raf = clock.requestFrame(tick);
  };

  render(s0);
  tick();
  const unsub = session.subscribe((s) => s.phase === "intro" && render(s));
  return () => {
    unsub();
    clock.cancelFrame(raf);
  };
};
