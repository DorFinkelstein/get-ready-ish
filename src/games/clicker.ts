// Clicker Race: everyone drives a wind-up toy car. Every click winds it a bit more, and without
// clicks it runs down. First three over the line score. Each device drives its own car, so clicks
// feel instant; the host checks the reports, decides the places and shares everyone's position.
import { clear, h, motionReduced, replay, svg } from "../core/dom";
import { copy } from "../core/copy";
import { play } from "../core/audio";
import { avatarBadge } from "../ui/parts";
import { GAMES } from "./registry";
import { CLICKER as CFG } from "./config";
import { countdownOverlay, rankedList } from "./race";
import { carArt, FLOOR, SKIRTING, trackArt } from "./clickerArt";
import { pointsList, resultsFooter, verdict } from "./ui";
import type { GameModule } from "./runtime";

interface My {
  startsAt: number; // host clock
}
/** Where a car is and how fast it goes, in meters and meters per second. */
interface Car {
  d: number;
  v: number;
}
interface Place {
  id: string;
  ms: number | null; // null: never got there
  d: number;
}

const FINISH = CFG.trackMeters;
const REPORT_MS = 100;
/** Covers network delay and clocks that don't quite agree. */
const SLACK_MS = 3000;
/** Nobody can click fast enough to beat this. */
const TOP_SPEED = speedAt(CFG.maxClicksPerSecond);

/** The speed a steady click rate settles at. */
function speedAt(clicksPerSecond: number) {
  const { drag: a, airDrag: b, push } = CFG;
  return (Math.sqrt(a * a + 4 * b * push * clicksPerSecond) - a) / (2 * b);
}

/** In small steps, so a phone that drops frames drives as fast as one that doesn't. */
function roll(car: Car, seconds: number) {
  for (let left = seconds; left > 0; left -= 0.02) {
    const dt = Math.min(0.02, left);
    car.v -= (CFG.drag * car.v + CFG.airDrag * car.v * car.v) * dt;
    car.d += car.v * dt;
  }
}

const clicker: GameModule<My, null> = {
  info: GAMES.clicker,

  setup(ids) {
    const my: My = { startsAt: Date.now() + CFG.countdownMs };
    return { perPlayer: Object.fromEntries(ids.map((id) => [id, my])), secret: null };
  },

  run(ctx) {
    const c = copy.clicker;
    const root = ctx.container;
    const ids = ctx.players.map((p) => p.id);
    const { startsAt } = ctx.my;

    // ---------------------------------------------------------------- host logic
    if (ctx.isHost) {
      const cars: Record<string, Car> = Object.fromEntries(ids.map((id) => [id, { d: 0, v: 0 }]));
      const finished: { id: string; ms: number }[] = [];
      const scoringPlaces = Math.min(CFG.placePoints.length, ids.length);
      const placePoints = ids.length === 2 ? CFG.placePointsForTwo : CFG.placePoints;
      let endsAt = startsAt + CFG.maxSeconds * 1000;
      let done = false;

      ctx.on("car", (p, from) => {
        const car = cars[from];
        const d = Number(p.d), v = Number(p.v);
        if (!car || done || !Number.isFinite(d) || !Number.isFinite(v)) return;
        const furthest = (TOP_SPEED * Math.max(0, Date.now() - startsAt + SLACK_MS)) / 1000;
        car.d = Math.max(car.d, Math.min(d, furthest, FINISH));
        car.v = Math.max(0, Math.min(v, TOP_SPEED));
      });

      ctx.on("finish", (p, from) => {
        const ms = Number(p.ms);
        const now = Date.now() - startsAt;
        if (!cars[from] || done || !Number.isFinite(ms) || finished.some((f) => f.id === from)) return;
        // Their own clock decides a photo finish, not who has the better Wi-Fi. Within reason.
        if (ms < (FINISH / TOP_SPEED) * 1000 || ms > now + SLACK_MS || ms < now - SLACK_MS) return;
        cars[from].d = FINISH;
        finished.push({ id: from, ms });
        finished.sort((a, b) => a.ms - b.ms);
        ctx.broadcast({ k: "places", ids: finished.map((f) => f.id) });
        if (finished.length === 1) endsAt = Math.min(endsAt, Date.now() + CFG.stragglerSeconds * 1000);
      });

      const end = () => {
        done = true;
        const rest = ids
          .filter((id) => !finished.some((f) => f.id === id))
          .map((id) => ({ id, ms: null, d: cars[id].d }))
          .sort((a, b) => b.d - a.d);
        const places: Place[] = [...finished.map((f) => ({ ...f, d: FINISH })), ...rest];
        const points: Record<string, number> = {};
        // Whoever never moved gets nothing, whatever place that is.
        places.forEach((p, i) => (points[p.id] = p.d > 0 ? placePoints[i] ?? CFG.otherPoints : 0));
        ctx.broadcast({ k: "result", places, points });
      };

      let closing = false;
      ctx.every(REPORT_MS, () => {
        if (done) return;
        ctx.broadcast({ k: "cars", c: cars });
        const racing = ctx.alive().some((id) => !finished.some((f) => f.id === id));
        if (!closing && finished.length && (finished.length >= scoringPlaces || !racing)) {
          closing = true; // the places are settled; a moment to enjoy it
          endsAt = Math.min(endsAt, Date.now() + CFG.celebrateMs);
        }
        if (Date.now() >= endsAt) end();
      });
    }

    // ---------------------------------------------------------------- view
    const calm = motionReduced();
    const localStart = ctx.toLocal(startsAt);
    const touch = window.matchMedia("(pointer: coarse)").matches;

    const placeNum = h("span", { class: "race-score-n" }, "–");
    const strip = h("div", { class: "ck-strip", "aria-hidden": "true" }, h("span", { class: "ck-strip-line" }), h("span", { class: "ck-strip-flag" }));
    const hud = h("div", { class: "race-hud" },
      h("div", { class: "race-score" }, placeNum, h("span", { class: "race-score-label" }, c.place)), strip);

    const skirting = h("div", { class: "ck-tiles ck-tiles-wall" });
    const floor = h("div", { class: "ck-tiles ck-tiles-floor" });
    for (let i = 0; i < 4; i++) {
      skirting.append(svg(SKIRTING));
      floor.append(svg(FLOOR));
    }
    const ground = h("div", { class: "ck-ground" });
    const note = h("div", { class: "flappy-note ck-note is-hidden" });
    const arena = h("div", { class: "ck-arena", role: "img", "aria-label": c.board, style: `--lanes:${ids.length}` }, floor, skirting, ground, note);

    const cps = h("span", { class: "ck-go-cps" }, c.cps(0));
    const goLabel = h("span", { class: "ck-go-label" }, touch ? c.tap : c.click);
    const go = h("button", { class: "ck-go", type: "button" }, goLabel, cps);
    const playArea = h("div", { class: "ck pop-in" }, hud, arena, go, h("p", { class: "hint center" }, touch ? c.hintTouch : c.hint));
    root.append(playArea);

    const racers = ctx.players.map((p, i) => {
      const art = carArt(p.avatar, i);
      const badge = h("span", { class: "ck-badge is-hidden" });
      const el = h("div", { class: `ck-car${p.id === ctx.selfId ? " is-me" : ""}`, style: `--lane:${i};--paint:var(--c-car-${(i % 8) + 1})` },
        h("span", { class: "ck-tag" }, p.name), art.el, badge);
      const pip = h("span", { class: `ck-pip${p.id === ctx.selfId ? " is-me" : ""}` }, avatarBadge(p, "sm"));
      ground.append(el);
      strip.append(pip);
      return { id: p.id, art, el, pip, badge, d: 0, v: 0, seenAt: 0, shown: 0, wind: 0 };
    });
    const mine = racers.find((r) => r.id === ctx.selfId)!;
    let places: string[] = [];

    // ---- sizes: the arena decides, everything else follows
    const view = { width: 0, meter: 40, carW: 100, front: 100, wallTile: 600 };
    let track: SVGSVGElement | null = null;
    const measure = () => {
      const width = arena.clientWidth;
      if (!width) return;
      const band = skirting.offsetHeight;
      const laneH = (arena.clientHeight - band) / ids.length;
      const carH = Math.min(laneH * 1.22, 112, width * 0.18);
      view.width = width;
      view.carW = (carH * 140) / 90;
      view.meter = Math.max(24, width / 15);
      view.front = Math.min(width * 0.5, Math.max(width * 0.32, view.carW + 64));
      view.wallTile = band * 9;
      arena.style.setProperty("--band", `${band}px`);
      arena.style.setProperty("--lane-h", `${laneH}px`);
      arena.style.setProperty("--car-w", `${view.carW}px`);
      const next = trackArt({ length: FINISH * view.meter, lanes: ids.length, laneH, band });
      track?.remove();
      ground.prepend((track = next));
      playArea.scrollIntoView({ block: "nearest" });
    };
    const resizer = new ResizeObserver(measure);
    resizer.observe(arena);

    // ---- clicking
    let racing = false;
    let clicks: number[] = []; // times within the last second
    const press = () => {
      if (!racing) return;
      const now = performance.now();
      clicks = clicks.filter((t) => now - t < 1000);
      if (clicks.length >= CFG.maxClicksPerSecond) return;
      clicks.push(now);
      mine.v += CFG.push;
      mine.wind += 0.22;
      play("clicker.click");
      if (!calm) replay(mine.el, "is-wound");
      replay(go, "is-pressed");
    };
    for (const el of [go, arena] as HTMLElement[]) {
      el.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        if (e.button === 0) press();
      });
      el.addEventListener("contextmenu", (e) => e.preventDefault()); // long presses on phones
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== "Space" && e.code !== "ArrowRight") return;
      const other = (e.target as Element).closest?.("button, input, a");
      if (document.querySelector("dialog[open]") || (other && other !== go)) return;
      e.preventDefault(); // don't scroll the page
      if (!e.repeat) press();
    };
    window.addEventListener("keydown", onKey);
    ctx.onCleanup(() => window.removeEventListener("keydown", onKey));

    const start = countdownOverlay(ctx, { arena, localStart, getReady: c.getReady, go: c.go, onGo: () => {
      racing = true;
      go.classList.add("is-live");
    } });

    // ---- news from the host
    ctx.on("cars", (p) => {
      const cars = p.c as Record<string, Car>;
      for (const r of racers) {
        if (r === mine || !cars[r.id]) continue;
        r.d = cars[r.id].d;
        r.v = cars[r.id].v;
        r.seenAt = performance.now();
      }
    });
    ctx.on("places", (p) => {
      const before = places.length;
      places = p.ids as string[];
      places.forEach((id, i) => {
        const r = racers.find((x) => x.id === id)!;
        r.badge.textContent = c.ordinal(i + 1);
        r.badge.classList.remove("is-hidden");
        r.badge.classList.toggle("is-first", i === 0);
      });
      if (places.length > before) play("clicker.finish");
      const at = places.indexOf(ctx.selfId);
      if (at >= 0) say(c.finished(at + 1));
      else if (before === 0) ctx.later(1200, () => !places.includes(ctx.selfId) && say(c.keepGoing, 1600));
    });
    const say = (text: string, ms = 0) => {
      note.replaceChildren(h("span", { class: "flappy-note-title" }, text));
      note.classList.remove("is-hidden");
      if (ms) ctx.later(ms, () => note.textContent === text && note.classList.add("is-hidden"));
    };

    ctx.every(REPORT_MS, () => {
      if (racing) ctx.toHost({ k: "car", d: mine.d, v: mine.v });
      const now = performance.now();
      clicks = clicks.filter((t) => now - t < 1000);
      if (mine.d < FINISH) cps.textContent = c.cps(clicks.length);
      // Standing: finished first (in order), then by distance.
      if (!mine.shown) return;
      const at = places.indexOf(ctx.selfId);
      const rank = at >= 0 ? at + 1 : 1 + racers.filter((r) => r !== mine && (places.includes(r.id) || r.shown > mine.shown)).length;
      placeNum.textContent = c.ordinal(rank);
    });

    // ---- every frame: drive my car, glide the others towards their last report, move the room
    let last = performance.now();
    let raf = 0;
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(1000, Math.max(0, now - last)) / 1000;
      last = now;
      if (racing) {
        roll(mine, dt);
        if (mine.d >= FINISH) {
          racing = false;
          go.classList.remove("is-live");
          goLabel.textContent = c.parked;
          cps.textContent = c.phew;
          // Take off the bit driven past the line this frame, so frame rate doesn't decide close races.
          const ms = Math.round(Date.now() - localStart - ((mine.d - FINISH) / mine.v) * 1000);
          mine.d = FINISH;
          ctx.toHost({ k: "finish", ms });
          if (!calm) confetti();
        }
      }
      if (!view.width) return;
      // Parked cars stand clear of the towel.
      const parked = FINISH + (view.carW * 0.95) / view.meter;
      for (const r of racers) {
        const before = r.shown;
        if (r.d >= FINISH) r.shown += (parked - r.shown) * Math.min(1, dt * 2.5);
        else if (r === mine) r.shown = r.d;
        else {
          const guess = Math.min(FINISH, r.d + r.v * Math.min(0.5, (now - r.seenAt) / 1000));
          r.shown = Math.max(r.shown, r.shown + r.v * dt * 0.5 + (guess - r.shown) * Math.min(1, dt * 8));
        }
        const moved = r.shown - before;
        if (r !== mine) r.wind += moved * 0.25;
        r.art.turn((r.shown * view.meter) / view.carW, r.wind);
        r.el.style.transform = `translate3d(${(r.shown * view.meter - view.carW * 0.93).toFixed(1)}px,0,0)`;
        r.el.classList.toggle("is-rolling", moved > dt * 0.4);
        r.pip.style.left = `${Math.min(1, r.shown / FINISH) * 100}%`;
      }
      const end = FINISH * view.meter - view.width * 0.6;
      const camera = Math.min(mine.shown * view.meter - view.front, Math.max(end, -view.front));
      ground.style.transform = `translate3d(${(-camera).toFixed(1)}px,0,0)`;
      const wrap = (x: number, size: number) => ((x % size) + size) % size;
      floor.style.transform = `translate3d(${(-wrap(camera, 600)).toFixed(1)}px,0,0)`;
      skirting.style.transform = `translate3d(${(-wrap(camera * 0.6, view.wallTile)).toFixed(1)}px,0,0)`;
    };
    raf = requestAnimationFrame(frame);

    const confetti = () => {
      const fx = h("span", { class: "aim-burst ck-burst" }, ...Array.from({ length: 14 }, (_, i) => h("i", { style: `--a:${i * 26 + Math.random() * 14}deg` })));
      mine.el.append(fx);
      ctx.later(700, () => fx.remove());
    };

    const stop = () => {
      cancelAnimationFrame(raf);
      resizer.disconnect();
      start.stop();
    };
    ctx.onCleanup(stop);

    // ---------------------------------------------------------------- results
    ctx.on("result", (p) => {
      stop();
      racing = false;
      const order = p.places as Place[];
      const points = p.points as Record<string, number>;
      const first = order[0];
      const won = first && first.d > 0;
      play("results.winner");
      clear(root);
      root.append(
        h("div", { class: "game-results" },
          verdict(won ? c.winner(ctx.player(first.id)?.name ?? "Someone") : c.nobody, null, won ? "good" : "neutral"),
          rankedList(ctx, order.map((o, i) => ({
            id: o.id, rank: i + 1, won: won && i === 0, share: o.d / FINISH,
            text: o.ms !== null ? c.time(o.ms) : c.gotTo(Math.floor((o.d / FINISH) * 100)),
          }))),
          pointsList(ctx, points),
          resultsFooter(ctx, points)
        )
      );
    });
  },

  bot(b) {
    const car: Car = { d: 0, v: 0 };
    const pace = 4 + Math.random() * 3; // clicks a second
    const step = REPORT_MS / 1000;
    const tick = () => {
      // Arms get tired, then remember it's a race.
      const rate = pace + Math.sin(car.d / 12 + pace * 9) * 1.2;
      car.v += CFG.push * rate * step;
      roll(car, step);
      if (car.d >= FINISH) return b.toHost({ k: "finish", ms: b.hostNow() - b.my.startsAt });
      b.toHost({ k: "car", d: car.d, v: car.v });
      b.later(REPORT_MS, tick);
    };
    b.later(b.my.startsAt - b.hostNow() + 250, tick);
  },
};

export default clicker;
