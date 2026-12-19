// The games in the lobby's Idle Games window: the same play areas as in a round, but alone, without a
// host, a clock or points. They only report how it went.
import { h } from "../core/dom";
import { copy } from "../core/copy";
import { play } from "../core/audio";
import { prefs } from "../core/prefs";
import { FLAPPY } from "./config";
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
          startedAt = Date.now();
          track.start(startedAt);
          track.say(copy.clicker.go, 900);
        },
        onFinish(ms) {
          seconds.textContent = (ms / 1000).toFixed(2);
          const time = copy.clicker.time(ms);
          track.say(report(ms) ? idle.finishedBest(time) : idle.finished(time));
          // A separate button, so a finger that's still hammering doesn't start the next race.
          const again = h("button", { class: "btn btn-primary btn-block", type: "button" }, idle.raceAgain);
          again.addEventListener("click", () => {
            race();
            root.focus();
          });
          track.hint.replaceWith(again);
        },
      });
      track.go.classList.add("is-live");
      track.say(idle.clickToStart);
      root.replaceChildren(track.el);
      current.every(100, () => {
        if (track.racing()) seconds.textContent = ((Date.now() - startedAt) / 1000).toFixed(1);
      });
    };
    race();
  },
};

export const SOLO = { trex, flappy, clicker } satisfies Partial<Record<GameId, SoloGame>>;
export type SoloId = keyof typeof SOLO;
export const SOLO_IDS = Object.keys(SOLO) as SoloId[];
