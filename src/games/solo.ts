// The games in the lobby's Idle Games window: the same play areas as in a round, but alone, without a
// host, a clock or points. They only report how it went.
import { clock } from "../core/clock";
import { h, replay, setText } from "../core/dom";
import { copy } from "../core/copy";
import { play } from "../core/audio";
import { prefs } from "../core/prefs";
import { AIM, FLAPPY } from "./config";
import { aimBoard } from "./aim";
import { flappyFlight } from "./flappy";
import { trexSolo } from "./trex";
import { toyTrack } from "./clicker";
import type { GameId } from "./registry";
import { newLife, type Life } from "./runtime";

interface SoloOptions {
  root: HTMLElement;
  /** Tells how it went, and returns true if that's a new best. */
  report(result: number): boolean;
}
interface SoloGame {
  lowerIsBetter?: boolean;
  format(result: number): string;
  play(life: Life, o: SoloOptions): void;
}

const idle = copy.idle;

const trex: SoloGame = {
  format: String,
  play(life, { root, report }) {
    let best = false;
    const arena = trexSolo(life, {
      onCrash: (units) => (best = report(units)),
      again: () => (best ? idle.newBest : idle.crashedAgain),
    });
    root.append(arena, h("p", { class: "hint center" }, copy.trex.hint));
  },
};

const flappy: SoloGame = {
  format: copy.flappy.gaps,
  play(life, { root, report }) {
    let best = false;
    const flight = flappyFlight(life, {
      seed: Math.floor(Math.random() * 1e9),
      onScore(gaps) {
        if (gaps % FLAPPY.gapsPerPoint === 0) play("flappy.point"); // no points here, but the same rhythm
      },
      onCrash: (gaps) => (best = report(gaps)),
      again: () => (best ? idle.newBest : idle.crashedAgain),
    });
    root.append(flight.arena, h("p", { class: "hint center" }, copy.flappy.hint));
    flight.begin();
  },
};

/** A separate button, so a finger that's still hammering doesn't start the next go. */
function againButton(text: string, root: HTMLElement, restart: () => void) {
  const again = h("button", { class: "btn btn-primary btn-block", type: "button" }, text);
  again.addEventListener("click", () => {
    restart();
    root.focus();
  });
  return again;
}

/** As long as in a round, so your best means something there. The first target waits for you and starts the clock. */
const aim: SoloGame = {
  format: copy.aim.destroyed,
  play(life, { root, report }) {
    const c = copy.aim;
    const durationMs = AIM.durationSeconds * 1000;
    let raf = 0;
    life.onCleanup(() => clock.cancelFrame(raf));
    const round = () => {
      const score = h("span", { class: "race-score-n" }, "0");
      const time = h("span", { class: "race-time-n" }, String(AIM.durationSeconds));
      const fill = h("span", { class: "race-time-fill" });
      const hud = h("div", { class: "race-hud" },
        h("div", { class: "race-score" }, score, h("span", { class: "race-score-label" }, c.hits)),
        h("div", { class: "race-time" }, h("span", { class: "race-time-track" }, fill), time));
      const hint = h("p", { class: "hint center" }, idle.firstTarget);
      let total = 0;
      let endsAt = 0;
      const board = aimBoard((hits) => {
        total = hits;
        score.textContent = String(hits);
        replay(score, "bump");
        if (endsAt) return;
        endsAt = clock.now() + durationMs;
        hint.textContent = c.tapHint;
        frame();
      });
      const frame = () => {
        const left = endsAt - clock.now();
        if (left <= 0) return finish();
        fill.style.transform = `scaleX(${left / durationMs})`;
        setText(time, String(Math.ceil(left / 1000)));
        hud.classList.toggle("is-urgent", left <= 5000);
        raf = clock.requestFrame(frame);
      };
      const finish = () => {
        board.end();
        hud.classList.remove("is-urgent");
        fill.style.transform = "scaleX(0)";
        time.textContent = "0";
        const result = c.destroyed(total);
        board.arena.append(h("div", { class: "race-overlay" },
          h("span", { class: "race-count is-done" }, c.timeUp),
          h("span", { class: "race-overlay-label", role: "status" }, report(total) ? idle.finishedBest(result) : idle.finished(result))));
        play("results.reveal");
        hint.replaceWith(againButton(idle.goAgain, root, round));
      };
      root.replaceChildren(h("div", { class: "aim-solo" }, hud, board.arena, hint));
      board.begin(true);
    };
    round();
  },
};

/** A time trial. The first click starts the clock, so there's no countdown to sit through. */
const clicker: SoloGame = {
  lowerIsBetter: true,
  format: copy.clicker.time,
  play(life, { root, report }) {
    const { name, avatar } = prefs.get();
    let current = newLife();
    life.onCleanup(() => current.end());
    const race = () => {
      current.end();
      current = newLife();
      const seconds = h("span", { class: "race-score-n" }, "0.0");
      let startedAt = 0;
      const track = toyTrack(current, {
        players: [{ id: "me", name: name || copy.lobby.you, avatar }],
        selfId: "me",
        hud: h("div", { class: "race-score" }, seconds, h("span", { class: "race-score-label" }, idle.seconds)),
        onEarlyClick() {
          startedAt = clock.now();
          track.start(startedAt);
          track.say(copy.clicker.go, 900);
        },
        onFinish(ms) {
          seconds.textContent = (ms / 1000).toFixed(2);
          const time = copy.clicker.time(ms);
          track.say(report(ms) ? idle.finishedBest(time) : idle.finished(time));
          track.hint.replaceWith(againButton(idle.raceAgain, root, race));
        },
      });
      track.go.classList.add("is-live");
      track.say(idle.clickToStart);
      root.replaceChildren(track.el);
      current.every(100, () => {
        if (track.racing()) seconds.textContent = ((clock.now() - startedAt) / 1000).toFixed(1);
      });
    };
    race();
  },
};

export const SOLO = { trex, flappy, aim, clicker } satisfies Partial<Record<GameId, SoloGame>>;
export type SoloId = keyof typeof SOLO;
export const SOLO_IDS = Object.keys(SOLO) as SoloId[];
