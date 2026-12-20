// One Line Each: the drawers know the word and add one line each to the same drawing, the guessers
// type what they think it is. A right guess scores for everyone. Everyone guesses once per game,
// in pairs when there are many players.
import { clock } from "../core/clock";
import { clear, h, replay, svg } from "../core/dom";
import { copy } from "../core/copy";
import { play } from "../core/audio";
import { deck } from "../core/deck";
import { avatarBadge } from "../ui/parts";
import { GAMES } from "./registry";
import { LINES as CFG } from "./config";
import { THINGS } from "./linesWords";
import { SHEET, cleanPoints, inkUsed, toPath, type Stroke } from "./linesPen";
import { isRight } from "./tabooMatch";
import type { GameModule } from "./runtime";
import { pick, pointsList, resultsFooter, roomForKeyboard, shuffle, timerBar, verdict } from "./ui";

type Ending = "guessed" | "time" | "left";
interface Drawing {
  guessers: string[];
  word: string;
  how: Ending;
  by: string | null; // who guessed it
}

const dealWord = deck("lines", THINGS, (w) => w);
const tidy = (text: unknown) => String(text ?? "").normalize("NFKC").replace(/\s+/g, " ").trim().slice(0, CFG.maxGuess);
const path = (className: string, s: Stroke = []) => {
  const el = document.createElementNS("http://www.w3.org/2000/svg", "path");
  el.setAttribute("class", className);
  el.setAttribute("d", toPath(s));
  return el;
};
const sheet = () => svg(`<svg viewBox="0 0 ${SHEET.w} ${SHEET.h}" xmlns="http://www.w3.org/2000/svg"></svg>`, "ol-sheet");

const PENCIL_TIP = `<svg viewBox="0 0 54 18" xmlns="http://www.w3.org/2000/svg">
  <path class="ln-thin f-cream" d="M3 9L26 2v14z"/><path class="f-ink" d="M2 9l9-3v6z"/><path class="ln-thin f-game" d="M26 2h30v14H26q4-7 0-14z"/>
</svg>`;

/** Dev bots all live on the host, so the guessing ones can peek and sometimes be right. */
let botsKnow = "";

const lines: GameModule<null, null> = {
  info: GAMES.lines,

  setup(ids) {
    return { perPlayer: Object.fromEntries(ids.map((id) => [id, null])), secret: null };
  },

  run(ctx) {
    const c = copy.lines;
    const root = ctx.container;
    const name = (id: string | null) => (id && ctx.player(id)?.name) || "???";
    const names = (ids: string[]) => ids.map(name).join(" & ");

    // ---------------------------------------------------------------- host logic
    if (ctx.isHost) {
      const ids = shuffle(ctx.players.map((p) => p.id));
      const size = ids.length >= CFG.pairsFrom ? 2 : 1;
      const teams: string[][] = [];
      while (ids.length) teams.push(ids.splice(0, size));
      const points: Record<string, number> = Object.fromEntries(ctx.players.map((p) => [p.id, 0]));
      const drawn: Record<string, number> = {}; // lines per player, so everyone gets about as many
      const lastSaid: Record<string, number> = {};
      let n = 0;
      let i = 0; // which line of this drawing
      let now: { guessers: string[]; order: string[]; names: string[] } | null = null;
      let pen: { pid: string; ink: Stroke; used: number } | null = null;
      let timer = 0;
      const wait = (ms: number, fn: () => void) => {
        clock.clearTimeout(timer);
        timer = clock.setTimeout(fn, ms);
      };
      ctx.onCleanup(() => clock.clearTimeout(timer));
      const here = (id: string) => ctx.alive().includes(id);

      const nextDrawing = () => {
        while (teams.length && !teams[0].some(here)) teams.shift();
        const guessers = teams.shift()?.filter(here);
        if (!guessers || ctx.alive().length < 2) return void ctx.broadcast({ k: "result", points });
        n++;
        i = 0;
        const order = shuffle(ctx.alive().filter((id) => !guessers.includes(id))).sort((a, b) => (drawn[a] ?? 0) - (drawn[b] ?? 0));
        now = { guessers, order, names: dealWord(1)[0].split("/") };
        const total = n + teams.filter((t) => t.some(here)).length;
        // The guessers are never sent the word before it's over.
        for (const id of ctx.alive()) {
          ctx.sendTo(id, { k: "drawing", n, total, guessers, first: order[0], ...(guessers.includes(id) ? {} : { word: now.names[0] }) });
        }
        wait(CFG.readMs, nextLine);
      };

      const nextLine = () => {
        if (!now) return;
        now.order = now.order.filter(here);
        if (!now.order.length) return endDrawing("left", null);
        if (i >= CFG.linesPerDrawing) {
          ctx.broadcast({ k: "last-guess", n, endsAt: clock.now() + CFG.lastGuessSeconds * 1000 });
          return wait(CFG.lastGuessSeconds * 1000 + 400, () => endDrawing("time", null));
        }
        const pid = now.order.shift()!;
        now.order.push(pid);
        pen = { pid, ink: [], used: 0 };
        const next = i + 1 < CFG.linesPerDrawing ? now.order[0] : null;
        ctx.broadcast({ k: "turn", n, i, pid, next, endsAt: clock.now() + CFG.lineSeconds * 1000 });
        // A little grace for a line still on its way when the clock hits zero.
        wait(CFG.lineSeconds * 1000 + 500, endLine);
      };

      const endLine = () => {
        if (!pen) return;
        const { pid, ink, used } = pen;
        pen = null;
        const kept = used >= CFG.minInk;
        if (kept) drawn[pid] = (drawn[pid] ?? 0) + 1;
        ctx.broadcast({ k: "line", n, ink: kept ? ink : [] });
        i++;
        nextLine();
      };

      const endDrawing = (how: Ending, by: string | null) => {
        if (!now) return;
        clock.clearTimeout(timer);
        if (pen && pen.used >= CFG.minInk) ctx.broadcast({ k: "line", n, ink: pen.ink });
        pen = null;
        const { guessers, names: [word] } = now;
        now = null;
        const gained: Record<string, number> = {};
        if (how === "guessed") {
          for (const id of ctx.alive()) gained[id] = guessers.includes(id) ? CFG.guesserPoints : CFG.drawerPoints;
          for (const [id, g] of Object.entries(gained)) points[id] += g;
        }
        ctx.broadcast({ k: "over", n, drawing: { guessers, word, how, by } satisfies Drawing, gained });
        wait(CFG.revealMs, nextDrawing);
      };

      const holding = (p: Record<string, unknown>, from: string) => pen?.pid === from && p.n === n && p.i === i;

      ctx.on("ink", (p, from) => {
        if (!pen || !holding(p, from)) return;
        const pts = cleanPoints(p.pts, 800);
        if (!pts) return;
        pen.used += inkUsed(pen.ink, pts);
        pen.ink.push(...pts);
        ctx.broadcast({ k: "ink", n, pid: from, pts });
        if (pen.used > CFG.ink * 1.05 || pen.ink.length > 1600) endLine();
      });
      ctx.on("lift", (p, from) => {
        if (!pen || !holding(p, from)) return;
        if (pen.used >= CFG.minInk) return endLine();
        pen.ink = []; // a stray tap: they can try again
        pen.used = 0;
        ctx.broadcast({ k: "wipe", n, pid: from });
      });

      ctx.on("guess", (p, from) => {
        if (!now || p.n !== n || !now.guessers.includes(from) || !here(from)) return;
        if (clock.now() - (lastSaid[from] ?? 0) < 250) return;
        lastSaid[from] = clock.now();
        const text = tidy(p.text);
        if (!text) return;
        const right = now.names.some((w) => isRight(text, w));
        ctx.broadcast({ k: "said", n, pid: from, text, right });
        if (right) endDrawing("guessed", from);
      });

      ctx.every(500, () => {
        if (!now) return;
        const { guessers } = now;
        if (!guessers.some(here) || ctx.alive().every((id) => guessers.includes(id))) endDrawing("left", null);
        else if (pen && !here(pen.pid)) endLine(); // left with the pencil in hand
      });

      nextDrawing();
    }

    // ---------------------------------------------------------------- view
    const gallery: (Drawing & { ink: Stroke[] })[] = [];
    let view: View | null = null;
    ctx.onCleanup(() => view?.stop());

    interface View {
      n: number;
      ink: Stroke[];
      turn(i: number, pid: string, next: string | null, endsAt: number): void;
      addInk(pid: string, pts: Stroke): void;
      wipe(pid: string): void;
      line(ink: Stroke): void;
      lastGuess(endsAt: number): void;
      said(pid: string, text: string, right: boolean): void;
      over(d: Drawing, gained: Record<string, number>): void;
      stop(): void;
    }

    const showDrawing = (p: Record<string, unknown>): View => {
      const n = p.n as number;
      const guessers = p.guessers as string[];
      const guessing = guessers.includes(ctx.selfId);
      const done: Stroke[] = [];
      let over = false;
      let bar: { el: HTMLElement; stop(): void } | null = null;

      const paper = sheet();
      const live = path("ol-line is-live");
      paper.append(live);
      let liveInk: Stroke = [];
      const pad = h("div", { class: "ol-pad" }, paper);
      const pencil = h("div", { class: "ol-pencil", "aria-hidden": "true" }, svg(PENCIL_TIP, "ol-pencil-tip"));

      const turnLine = h("p", { class: "turn-line", role: "status" }, p.first === ctx.selfId ? c.youStart : c.starts);
      const count = h("span", { class: "ol-count" });
      const timerSlot = h("div", { class: "timer-slot" });
      const status = h("div", { class: "ol-status" }, h("div", { class: "ol-status-row" }, turnLine, count), timerSlot);
      const note = h("p", { class: "ol-note" }, guessing ? c.guessHint : c.drawHint);
      const said = h("ul", { class: "ol-said", "aria-live": "polite", "aria-label": c.guessesLabel });

      const input = h("input", {
        class: "input", type: "text", maxLength: CFG.maxGuess, autocomplete: "off", autocapitalize: "off", spellcheck: false,
        enterkeyhint: "send", "aria-label": c.guessLabel, placeholder: c.guessPlaceholder,
      });
      const form = h("form", { class: "composer" }, input, h("button", { class: "btn btn-primary", type: "submit" }, c.send));
      form.addEventListener("submit", (e) => {
        e.preventDefault();
        const text = tidy(input.value);
        if (!text || over) return;
        input.value = "";
        ctx.toHost({ k: "guess", n, text });
        play("ui.click");
      });

      const top = h("div", { class: "ol-top" },
        guessing
          ? h("p", { class: "ol-ask" }, c.whatIsIt)
          : h("div", { class: "secret-card ol-word" },
              h("span", { class: "secret-label" }, c.draw),
              h("span", { class: "secret-word" }, (p.word as string).toUpperCase())));
      const title = !guessing ? c.guesses(names(guessers), guessers.length)
        : guessers.length > 1 ? c.youGuessWith(names(guessers.filter((id) => id !== ctx.selfId)))
        : c.youGuess;
      const wrap = h("div", { class: `ol${guessing ? " is-guessing" : ""} pop-in` },
        h("header", { class: "ol-head" },
          guessers.map((id) => {
            const pl = ctx.player(id);
            return pl ? avatarBadge(pl, "sm") : null;
          }),
          h("h2", { class: "tb-giver" }, title),
          h("span", { class: "pill" }, c.drawing(n, p.total as number))),
        h("div", { class: "ol-info" }, top, status),
        h("div", { class: "ol-board" }, pad, guessing ? null : pencil),
        h("div", { class: "ol-talk" }, guessing ? form : null, said, note));
      clear(root);
      root.append(wrap);
      // With a mouse you can type right away. On a phone the keyboard would hide half of the fun.
      if (guessing && window.matchMedia("(pointer: fine)").matches) input.focus({ preventScroll: true });
      const stopFit = roomForKeyboard(root, wrap, 620, () => !over);

      const setBar = (endsAt: number, seconds: number) => {
        bar?.stop();
        bar = timerBar(ctx, ctx.toLocal(endsAt), seconds * 1000);
        timerSlot.replaceChildren(bar.el);
      };

      // ---- my own line
      let mine: { i: number } | null = null; // it's my turn and my line isn't finished
      let finger: number | null = null;
      let used = 0;
      let unsent: Stroke = [];
      const flush = () => {
        if (!mine || !unsent.length) return;
        const pts = unsent;
        unsent = [];
        ctx.toHost({ k: "ink", n, i: mine.i, pts });
      };
      const sender = clock.setInterval(flush, 70);
      const showInk = () => pencil.style.setProperty("--ink", String(Math.max(0, 1 - used / CFG.ink)));

      /** Adds a point to my line. Returns false once the pencil is used up. */
      const addPoint = (e: PointerEvent) => {
        const box = paper.getBoundingClientRect();
        let x = Math.max(0, Math.min(SHEET.w, ((e.clientX - box.left) / box.width) * SHEET.w));
        let y = Math.max(0, Math.min(SHEET.h, ((e.clientY - box.top) / box.height) * SHEET.h));
        if (liveInk.length) {
          const [px, py] = liveInk.slice(-2);
          const step = Math.hypot(x - px, y - py);
          if (step < 5) return true;
          const left = CFG.ink - used;
          if (step > left) [x, y] = [px + ((x - px) * left) / step, py + ((y - py) * left) / step];
        }
        const pt = [Math.round(x), Math.round(y)];
        used += inkUsed(liveInk, pt);
        liveInk.push(...pt);
        unsent.push(...pt);
        return used < CFG.ink - 2;
      };
      const lift = () => {
        if (!mine || finger === null) return;
        finger = null;
        flush();
        const { i } = mine;
        if (used >= CFG.minInk) {
          mine = null;
          pad.classList.remove("is-mine");
        } else {
          liveInk = [];
          used = 0;
          live.setAttribute("d", "");
          showInk();
          note.textContent = c.tooShort;
          replay(note, "shake");
        }
        ctx.toHost({ k: "lift", n, i });
      };
      paper.addEventListener("pointerdown", (e) => {
        if (!mine || finger !== null || e.button > 0) return;
        e.preventDefault();
        finger = e.pointerId;
        paper.setPointerCapture(e.pointerId);
        addPoint(e);
        live.setAttribute("d", toPath(liveInk));
      });
      paper.addEventListener("pointermove", (e) => {
        if (!mine || e.pointerId !== finger) return;
        const steps = e.getCoalescedEvents?.() ?? [];
        const more = (steps.length ? steps : [e]).every(addPoint);
        live.setAttribute("d", toPath(liveInk));
        showInk();
        if (!more) lift();
      });
      for (const end of ["pointerup", "pointercancel"] as const) {
        paper.addEventListener(end, (e) => e.pointerId === finger && lift());
      }

      return {
        n,
        ink: done,
        turn(i, pid, next, endsAt) {
          const me = pid === ctx.selfId;
          liveInk = [];
          unsent = [];
          used = 0;
          finger = null;
          mine = me ? { i } : null;
          live.setAttribute("d", "");
          showInk();
          pad.classList.toggle("is-mine", me);
          pencil.classList.toggle("is-on", me);
          turnLine.classList.toggle("is-mine", me);
          turnLine.textContent = me ? c.yourLine : next === ctx.selfId ? c.youreNext(name(pid)) : c.draws(name(pid));
          count.textContent = c.line(i + 1, CFG.linesPerDrawing);
          if (!guessing) note.textContent = c.drawHint;
          setBar(endsAt, CFG.lineSeconds);
          if (me) play("lines.turn");
          else if (i === 0) play("intro.go");
        },
        addInk(pid, pts) {
          if (pid === ctx.selfId) return; // already on my sheet
          liveInk.push(...pts);
          live.setAttribute("d", toPath(liveInk));
        },
        wipe(pid) {
          if (pid === ctx.selfId) return;
          liveInk = [];
          live.setAttribute("d", "");
        },
        line(ink) {
          mine = null;
          pad.classList.remove("is-mine");
          live.setAttribute("d", "");
          liveInk = [];
          if (!ink.length) return;
          done.push(ink);
          paper.insertBefore(path("ol-line", ink), live);
        },
        lastGuess(endsAt) {
          pencil.classList.remove("is-on");
          turnLine.classList.toggle("is-mine", guessing);
          turnLine.textContent = guessing ? c.lastGuess : c.lastGuessOther(names(guessers));
          count.textContent = "";
          setBar(endsAt, CFG.lastGuessSeconds);
        },
        said(pid, text, right) {
          const pl = ctx.player(pid);
          said.prepend(h("li", { class: `ol-guess${right ? " is-right" : ""}` }, guessers.length > 1 && pl ? avatarBadge(pl, "sm") : null, text));
        },
        over(d, gained) {
          over = true;
          mine = null;
          bar?.stop();
          input.blur(); // closes the phone keyboard, so the answer is in view
          const right = d.how === "guessed";
          wrap.classList.add("is-over");
          pad.classList.remove("is-mine");
          pencil.classList.remove("is-on");
          top.replaceChildren(
            h("div", { class: `secret-card ol-word ol-reveal${right ? " is-guessed" : ""}` },
              h("span", { class: "secret-label" }, right ? (d.by === ctx.selfId ? c.youGotIt : c.gotIt(name(d.by))) : d.how === "left" ? c.left : c.timeUp),
              h("span", { class: "secret-word" }, d.word.toUpperCase()),
              h("span", { class: "secret-sub" }, right ? c.gained(gained[ctx.selfId] ?? 0) : c.noPoints)));
          status.remove();
          form.remove();
          note.remove();
          play(right ? "lines.guessed" : "results.reveal");
        },
        stop() {
          bar?.stop();
          clock.clearInterval(sender);
          stopFit();
        },
      };
    };

    ctx.on("drawing", (p) => {
      view?.stop();
      view = showDrawing(p);
    });
    const current = (n: unknown) => (view?.n === n ? view : null);
    ctx.on("turn", (p) => current(p.n)?.turn(p.i as number, p.pid as string, p.next as string | null, p.endsAt as number));
    // On the host's device the drawers' own messages come by here too; only the checked copy has a pid.
    ctx.on("ink", (p) => p.pid && current(p.n)?.addInk(p.pid as string, p.pts as Stroke));
    ctx.on("wipe", (p) => current(p.n)?.wipe(p.pid as string));
    ctx.on("line", (p) => current(p.n)?.line(p.ink as Stroke));
    ctx.on("last-guess", (p) => current(p.n)?.lastGuess(p.endsAt as number));
    ctx.on("said", (p) => current(p.n)?.said(p.pid as string, p.text as string, !!p.right));
    ctx.on("over", (p) => {
      const v = current(p.n);
      if (!v) return;
      const d = p.drawing as Drawing;
      gallery.push({ ...d, ink: v.ink }); // kept here: all drawings in one message would be too big to send
      v.over(d, p.gained as Record<string, number>);
    });

    // ---------------------------------------------------------------- results
    ctx.on("result", (p) => {
      view?.stop();
      view = null;
      const points = p.points as Record<string, number>;
      const right = gallery.filter((d) => d.how === "guessed").length;
      const total = gallery.length;
      play("results.winner");
      clear(root);
      root.append(
        h("div", { class: "game-results" },
          verdict(right === 0 ? c.none : right === total ? c.all : right * 2 >= total ? c.most : c.few, c.score(right, total), right ? "good" : "neutral"),
          h("section", { class: "ol-gallery", "aria-label": c.galleryLabel },
            gallery.map((d, k) => {
              const paper = sheet();
              paper.append(...d.ink.map((s) => path("ol-line", s)));
              return h("figure", { class: `ol-piece${d.how === "guessed" ? " is-guessed" : ""} pop-in`, style: `animation-delay: ${k * 90}ms` },
                h("div", { class: "ol-pad" }, paper),
                h("figcaption", null,
                  h("b", null, d.word.toUpperCase()),
                  h("span", null, d.how === "guessed" ? c.pieceRight(name(d.by)) : c.pieceWrong(names(d.guessers)))));
            })),
          pointsList(ctx, points),
          resultsFooter(ctx, points)
        )
      );
    });
  },

  bot(b) {
    let n = 0;
    b.on("drawing", (p) => {
      const at = (n = p.n as number);
      if (p.word) botsKnow = p.word as string;
      if (!(p.guessers as string[]).includes(b.id)) return;
      for (let k = 0; k < 12; k++) {
        b.later(9000 + k * 5000 + Math.random() * 3000, () => {
          if (n === at) b.toHost({ k: "guess", n, text: botsKnow && Math.random() < 0.12 ? botsKnow : pick(THINGS).split("/")[0] });
        });
      }
    });
    b.on("over", () => void (n = 0));
    b.on("turn", (p) => {
      if (p.pid !== b.id) return;
      // A wobbly loop somewhere on the sheet. It's not art, but neither is yours.
      const { i } = p;
      const at = n;
      const [cx, cy, rx, ry] = [200 + Math.random() * 400, 170 + Math.random() * 260, 40 + Math.random() * 130, 30 + Math.random() * 110];
      const turns = 0.5 + Math.random() * 0.6;
      for (let s = 0; s < 10; s++) {
        b.later(1200 + s * 130, () => {
          if (n !== at) return;
          const pts = [0, 1, 2, 3].flatMap((q) => {
            const a = ((s * 4 + q) / 40) * Math.PI * 2 * turns;
            return [Math.round(cx + Math.cos(a) * rx), Math.round(cy + Math.sin(a) * ry + (q % 2) * 4)];
          });
          b.toHost({ k: "ink", n, i, pts });
          if (s === 9) b.toHost({ k: "lift", n, i });
        });
      }
    });
  },
};

export default lines;
