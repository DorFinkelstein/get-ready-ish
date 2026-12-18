// Taboo Trap: one player types clues for a secret word, the others see three banned words and either
// guess the word (2 points each for guesser and clue giver) or buzz a banned word (1 point).
// Everyone gives clues once per game. The clue giver never learns the banned words until the reveal.
import { clear, h, replay, svg } from "../core/dom";
import { copy } from "../core/copy";
import { play } from "../core/audio";
import { avatarBadge } from "../ui/parts";
import { GAMES } from "./registry";
import { TABOO as CFG } from "./config";
import { DECK, type Card } from "./tabooDeck";
import { givesAway, isRight, says } from "./tabooMatch";
import type { GameModule } from "./runtime";
import { pick, pointsList, resultsFooter, shuffle, timerBar, verdict } from "./ui";

type Ending = "guessed" | "buzzed" | "time" | "left";
interface Round {
  giver: string;
  word: string;
  banned: string[];
  how: Ending;
  by: string | null; // who guessed or buzzed
  slip: { word: string; clue: number } | null; // the first banned word the clue giver used
}

// Cards this host hasn't dealt yet, so words don't repeat until the deck runs out.
let pile: Card[] = [];
const draw = () => {
  if (!pile.length) pile = shuffle(DECK);
  return pile.pop()!;
};

const tidy = (text: unknown, max: number) => String(text ?? "").normalize("NFKC").replace(/\s+/g, " ").trim().slice(0, max);

const BUZZER = `<svg viewBox="0 0 200 150" xmlns="http://www.w3.org/2000/svg">
  <path class="ln tb-base" d="M12 101q1-17 23-18l131-1q21 2 22 19l1 22q-2 19-23 20l-132 1q-22-1-23-20z"/>
  <path class="tb-base-shade" d="M14 122q84 9 173-1-1 19-21 20l-132 1q-19-1-20-20z"/>
  <path class="ln-thin" d="M26 127l7 5M33 126l-6 7M168 126l7 6M175 125l-6 8"/>
  <ellipse class="ln tb-well" cx="100" cy="97" rx="73" ry="20"/>
  <g class="tb-dome">
    <path class="ln tb-red-dark" d="M33 70q1-6 4-9l126-1q4 5 4 10l-1 22q-9 18-66 18T34 92z"/>
    <path class="ln tb-red" d="M33 69C34 30 62 10 101 10c40 0 65 21 66 58-4 17-28 24-67 24-38 0-63-7-67-23z"/>
    <path class="tb-shine" d="M50 48q8-19 28-25"/><path class="tb-shine" d="M88 20l5-1"/>
    <text class="tb-buzz-text" x="100" y="67" text-anchor="middle">${copy.taboo.buzz}</text>
  </g>
</svg>`;

const taboo: GameModule<null, null> = {
  info: GAMES.taboo,

  setup(ids) {
    return { perPlayer: Object.fromEntries(ids.map((id) => [id, null])), secret: null };
  },

  run(ctx) {
    const c = copy.taboo;
    const root = ctx.container;
    const name = (id: string | null) => (id && ctx.player(id)?.name) || "???";

    // ---------------------------------------------------------------- host logic
    if (ctx.isHost) {
      const queue = shuffle(ctx.players.map((p) => p.id));
      const points: Record<string, number> = Object.fromEntries(queue.map((id) => [id, 0]));
      const rounds: Round[] = [];
      let n = 0;
      let now: (Round & { live: boolean; clues: number }) | null = null;
      let timer = 0;
      const jammed: Record<string, number> = {};
      const lastSaid: Record<string, number> = {};
      ctx.onCleanup(() => clearTimeout(timer));

      const nextRound = () => {
        const here = ctx.alive();
        while (queue.length && !here.includes(queue[0])) queue.shift();
        const giver = queue.shift();
        if (!giver || here.length < 2) return void ctx.broadcast({ k: "result", points, rounds });
        n++;
        const card = draw();
        now = { giver, word: card.word, banned: shuffle(card.banned), how: "time", by: null, slip: null, live: false, clues: 0 };
        for (const id of here) jammed[id] = 0;
        const startsAt = Date.now() + CFG.readMs;
        const endsAt = startsAt + CFG.clueSeconds * 1000;
        const total = n + queue.filter((id) => here.includes(id)).length;
        // Each side only ever receives its own half of the card.
        for (const id of here) {
          ctx.sendTo(id, { k: "round", n, total, giver, startsAt, endsAt, ...(id === giver ? { word: card.word } : { banned: now.banned }) });
        }
        timer = window.setTimeout(() => {
          if (!now) return;
          now.live = true;
          // A little grace for a guess already on its way when the clock hits zero.
          timer = window.setTimeout(() => endRound("time", null), CFG.clueSeconds * 1000 + 400);
        }, CFG.readMs);
      };

      const endRound = (how: Ending, by: string | null) => {
        if (!now) return;
        clearTimeout(timer);
        const { live: _live, clues: _clues, ...round } = { ...now, how, by };
        now = null;
        const gained: Record<string, number> = {};
        if (how === "guessed") gained[by!] = gained[round.giver] = CFG.guessedPoints;
        if (how === "buzzed") gained[by!] = CFG.buzzPoints;
        for (const [id, g] of Object.entries(gained)) points[id] += g;
        rounds.push(round);
        ctx.broadcast({ k: "over", n, round, gained });
        timer = window.setTimeout(nextRound, CFG.revealMs);
      };

      /** Nobody types this fast; keeps a stuck key or a script from flooding everyone. */
      const tooSoon = (id: string) => {
        if (Date.now() - (lastSaid[id] ?? 0) < 250) return true;
        lastSaid[id] = Date.now();
        return false;
      };
      const guesserHere = (id: string) => !!now && id !== now.giver && ctx.alive().includes(id);

      ctx.on("clue", (p, from) => {
        if (!now?.live || from !== now.giver || p.n !== n || tooSoon(from)) return;
        const text = tidy(p.text, CFG.maxClue);
        if (!text) return;
        if (givesAway(text, now.word)) return ctx.sendTo(from, { k: "refused", n, text });
        const hit = now.slip ? undefined : now.banned.find((b) => says(text, b));
        if (hit) now.slip = { word: hit, clue: now.clues };
        now.clues++;
        ctx.broadcast({ k: "said", n, pid: from, text });
      });

      ctx.on("guess", (p, from) => {
        if (!now?.live || !guesserHere(from) || p.n !== n || tooSoon(from)) return;
        const text = tidy(p.text, CFG.maxGuess);
        if (!text) return;
        if (isRight(text, now.word)) {
          ctx.broadcast({ k: "said", n, pid: from, text, right: true });
          return endRound("guessed", from);
        }
        // Guesses show up for everyone, so a banned word here would warn the clue giver.
        if (now.banned.some((b) => says(text, b))) return ctx.sendTo(from, { k: "refused", n, text });
        ctx.broadcast({ k: "said", n, pid: from, text });
      });

      ctx.on("buzz", (p, from) => {
        if (!now?.live || !guesserHere(from) || p.n !== n || Date.now() < jammed[from]) return;
        if (now.slip) return endRound("buzzed", from);
        jammed[from] = Date.now() + CFG.jamMs;
        ctx.broadcast({ k: "false-alarm", n, pid: from });
      });

      // The clue giver left, or there's nobody to guess.
      ctx.every(500, () => {
        if (now && (!ctx.alive().includes(now.giver) || ctx.alive().length < 2)) endRound("left", null);
      });

      nextRound();
    }

    // ---------------------------------------------------------------- view
    let view: RoundView | null = null;
    ctx.onCleanup(() => view?.stop());

    interface RoundView {
      n: number;
      giver: string;
      said(pid: string, text: string, right: boolean): void;
      refused(text: string): void;
      falseAlarm(pid: string): void;
      over(round: Round, gained: Record<string, number>): void;
      stop(): void;
    }

    const showRound = (p: Record<string, unknown>): RoundView => {
      const n = p.n as number;
      const giver = p.giver as string;
      const giving = giver === ctx.selfId;
      const startsAt = ctx.toLocal(p.startsAt as number);
      const endsAt = ctx.toLocal(p.endsAt as number);
      const giverPlayer = ctx.player(giver);
      const max = giving ? CFG.maxClue : CFG.maxGuess;
      let live = false;
      let over = false;
      let jammedUntil = 0;
      const timers: number[] = [];

      const card = giving
        ? h("div", { class: "secret-card tb-card" },
            h("span", { class: "secret-label" }, c.secretWord),
            h("span", { class: "secret-word" }, (p.word as string).toUpperCase()),
            h("span", { class: "tb-card-note" }, c.trapWarning))
        : h("div", { class: "secret-card tb-card is-banned" },
            h("span", { class: "secret-label" }, c.banned),
            h("ul", { class: "tb-banned" }, (p.banned as string[]).map((w) => h("li", null, w.toUpperCase()))),
            h("span", { class: "tb-card-note" }, c.bannedHint(name(giver))));

      const buzzArt = svg(BUZZER, "tb-buzz-art");
      const buzzer = h("button", { class: "tb-buzz", type: "button", "aria-label": c.buzzLabel, disabled: true }, buzzArt);
      const buzzText = buzzArt.querySelector(".tb-buzz-text")!;
      const press = () => {
        if (!live || over || Date.now() < jammedUntil) return;
        replay(buzzer, "is-pressed");
        play("taboo.buzz");
        ctx.toHost({ k: "buzz", n });
      };
      // On press, not release: it's a race. Keeping the focus where it is keeps the phone's keyboard open.
      buzzer.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        press();
      });
      buzzer.addEventListener("mousedown", (e) => e.preventDefault());
      buzzer.addEventListener("click", (e) => e.detail === 0 && press()); // keyboard

      const turnLine = h("p", { class: "turn-line" }, c.starts);
      const timerSlot = h("div", { class: "timer-slot" });
      const empty = h("li", { class: "tb-empty" }, giving ? c.emptyGiver : c.emptyGuesser(name(giver)));
      const log = h("ol", { class: "tb-log", "aria-live": "polite", "aria-label": c.logLabel }, empty);
      const clueRows: HTMLElement[] = [];
      const input = h("input", {
        class: "input", type: "text", maxLength: max, autocomplete: "off", autocapitalize: "off", spellcheck: false,
        enterkeyhint: "send", "aria-label": giving ? c.clueLabel : c.guessLabel, placeholder: giving ? c.cluePlaceholder : c.guessPlaceholder,
      });
      const sendBtn = h("button", { class: "btn btn-primary", type: "submit", disabled: true }, c.send);
      const form = h("form", { class: "composer" }, input, sendBtn);
      const error = h("p", { class: "form-error tb-error", role: "alert" });

      const top = h("div", { class: "tb-top" }, card, giving ? null : buzzer);
      const wrap = h("div", { class: `tb${giving ? " is-giving" : ""} pop-in` },
        h("header", { class: "tb-head" },
          giverPlayer ? avatarBadge(giverPlayer, "sm") : null,
          h("h2", { class: "tb-giver" }, giving ? c.youGive : c.giver(name(giver))),
          h("span", { class: "pill" }, c.round(n, p.total as number))),
        top,
        h("section", { class: "card tb-main" }, h("div", { class: "tb-clock" }, turnLine, timerSlot), log, form, error)
      );
      clear(root);
      root.append(wrap);
      // Type right away: nothing is sent before the clock starts, but it's fine to get a head start.
      input.focus({ preventScroll: true });

      // The phone's keyboard covers half the screen: shrink to what's left and bring it all into view.
      const vv = window.visualViewport;
      const fit = () => {
        const room = vv?.height ?? window.innerHeight;
        const tight = room < 520;
        wrap.style.setProperty("--room", `${room}px`);
        wrap.classList.toggle("is-tight", tight);
        root.style.scrollMarginTop = "14px";
        if (tight && !over) root.scrollIntoView({ block: "start" }); // not wrap: it's still popping in
        log.scrollTop = log.scrollHeight;
      };
      fit();
      vv?.addEventListener("resize", fit);

      const addRow = (row: HTMLElement) => {
        empty.remove();
        log.append(row);
        log.scrollTop = log.scrollHeight;
      };

      form.addEventListener("submit", (e) => {
        e.preventDefault();
        const text = tidy(input.value, max);
        if (!text || !live || over) return;
        error.textContent = "";
        input.value = "";
        ctx.toHost({ k: giving ? "clue" : "guess", n, text });
        play("ui.click");
      });

      timers.push(window.setTimeout(() => {
        if (over) return;
        live = true;
        sendBtn.disabled = buzzer.disabled = false;
        turnLine.textContent = giving ? c.giveNow : c.guessNow;
        turnLine.classList.add("is-mine");
        bar = timerBar(ctx, endsAt, CFG.clueSeconds * 1000);
        timerSlot.replaceChildren(bar.el);
        play("intro.go");
      }, Math.max(0, startsAt - Date.now())));
      let bar: { el: HTMLElement; stop(): void } | null = null;

      const unjam = window.setInterval(() => {
        const left = Math.ceil((jammedUntil - Date.now()) / 1000);
        buzzer.classList.toggle("is-jammed", left > 0);
        buzzText.textContent = left > 0 ? c.jammed(left) : c.buzz;
      }, 200);

      return {
        n,
        giver,
        said(pid, text, right) {
          const isClue = pid === giver;
          const player = ctx.player(pid);
          const row = h("li", { class: `tb-row ${isClue ? "is-clue" : "is-guess"}${pid === ctx.selfId ? " is-me" : ""}${right ? " is-right" : ""}` },
            isClue || !player ? null : avatarBadge(player, "sm"),
            h("span", { class: "tb-bubble" }, isClue ? null : h("b", { class: "tb-who" }, name(pid)), h("span", null, text)));
          if (isClue) clueRows.push(row);
          addRow(row);
        },
        refused(text) {
          error.textContent = giving ? c.refusedClue : c.refusedGuess;
          if (!input.value) {
            input.value = text;
            input.select();
          }
          replay(form, "shake");
          play("ui.error");
        },
        falseAlarm(pid) {
          const mine = pid === ctx.selfId;
          if (mine) {
            jammedUntil = Date.now() + CFG.jamMs;
            play("taboo.falseAlarm");
          }
          addRow(h("li", { class: "tb-note" }, mine ? c.myFalseAlarm : c.falseAlarm(name(pid))));
        },
        over(round, gained) {
          over = true;
          bar?.stop();
          input.blur(); // closes the phone keyboard, so the answer is in view
          const { how, by, slip } = round;
          const title =
            how === "guessed" ? (by === ctx.selfId ? c.youGuessed : c.guessed(name(by)))
            : how === "buzzed" ? (giving ? c.youTrapped : c.trapped(name(giver)))
            : how === "left" ? c.left(name(giver))
            : c.timeUp;
          const sub = how === "buzzed" ? c.buzzedBy(name(by)) : slip ? c.unnoticed(name(giver), slip.word) : "";
          if (slip) clueRows[slip.clue]?.classList.add("is-slip");
          play(how === "guessed" ? "taboo.guessed" : "results.reveal");
          wrap.classList.add("is-over");
          top.replaceChildren(
            h("div", { class: `secret-card tb-card tb-reveal is-${how}` },
              h("h3", { class: "tb-reveal-title" }, title),
              sub ? h("p", { class: "tb-card-note" }, sub) : null,
              h("div", { class: "tb-answer" },
                h("div", null, h("span", { class: "secret-label" }, c.wordWas), h("span", { class: "secret-word" }, round.word.toUpperCase())),
                h("div", null, h("span", { class: "secret-label" }, c.banned),
                  h("ul", { class: "tb-banned" }, round.banned.map((w) => h("li", { class: slip?.word === w ? "is-slip" : "" }, w.toUpperCase()))))),
              h("ul", { class: "tb-gains" }, Object.entries(gained).map(([id, g]) => {
                const pl = ctx.player(id);
                return h("li", { class: "tb-gain" }, pl ? avatarBadge(pl, "sm") : null, h("span", { class: "who-name" }, name(id)), h("b", null, copy.game.plus(g)));
              }))));
          form.remove();
          error.remove();
          timerSlot.parentElement?.remove();
          log.scrollTop = log.scrollHeight;
          top.scrollIntoView({ block: "nearest" });
        },
        stop() {
          bar?.stop();
          timers.forEach(clearTimeout);
          clearInterval(unjam);
          vv?.removeEventListener("resize", fit);
        },
      };
    };

    ctx.on("round", (p) => {
      view?.stop();
      view = showRound(p);
    });
    const current = (n: unknown) => (view?.n === n ? view : null);
    ctx.on("said", (p) => current(p.n)?.said(p.pid as string, p.text as string, !!p.right));
    ctx.on("refused", (p) => current(p.n)?.refused(p.text as string));
    ctx.on("false-alarm", (p) => current(p.n)?.falseAlarm(p.pid as string));
    ctx.on("over", (p) => current(p.n)?.over(p.round as Round, p.gained as Record<string, number>));

    // ---------------------------------------------------------------- results
    ctx.on("result", (p) => {
      view?.stop();
      view = null;
      const points = p.points as Record<string, number>;
      const rounds = p.rounds as Round[];
      const best = Math.max(0, ...Object.values(points));
      const top = best ? Object.keys(points).filter((id) => points[id] === best) : [];
      play("results.winner");
      clear(root);
      root.append(
        h("div", { class: "game-results" },
          verdict(top.length === 1 ? c.champion(name(top[0])) : top.length ? c.tie : c.nobody, null, top.length ? "good" : "neutral"),
          pointsList(ctx, points),
          h("section", { class: "card tb-recap pop-in" },
            h("h3", { class: "points-title" }, c.recap),
            h("ol", { class: "tb-recap-list" },
              rounds.map((r) => {
                const g = ctx.player(r.giver);
                return h("li", { class: "tb-recap-row" },
                  g ? avatarBadge(g, "sm") : null,
                  h("span", { class: "tb-recap-main" },
                    h("b", null, r.word.toUpperCase()),
                    h("span", { class: "muted" },
                      r.how === "guessed" ? c.recapGuessed(name(r.giver), name(r.by))
                      : r.how === "buzzed" ? c.recapBuzzed(name(r.giver), name(r.by))
                      : c.recapNobody(name(r.giver)))));
              }))),
          resultsFooter(ctx, points)
        )
      );
    });
  },

  bot(b) {
    const filler = ["you know this one", "everybody has seen it", "think harder", "my aunt loves it", "not what you think", "hmm, opposite of calm"];
    let banned: string[] = [];
    let n = 0;
    let giver = "";
    b.on("round", (p) => {
      n = p.n as number;
      giver = p.giver as string;
      banned = (p.banned as string[]) ?? [];
      const mine = n;
      const wait = (p.startsAt as number) - b.hostNow();
      const say = (ms: number, k: string, text: () => string) => b.later(wait + ms, () => n === mine && b.toHost({ k, n, text: text() }));
      if (giver === b.id) {
        const card = DECK.find((x) => x.word === p.word);
        for (let i = 0; i < 5; i++) {
          say(1500 + i * 5000 + Math.random() * 2000, "clue", () => (card && Math.random() < 0.12 ? `it's ${pick(card.banned)}` : pick(filler)));
        }
      } else {
        const answer = DECK.find((x) => banned.every((w) => x.banned.includes(w)))?.word;
        for (let i = 0; i < 3; i++) {
          say(5000 + i * 7000 + Math.random() * 6000, "guess", () => (answer && Math.random() < 0.12 ? answer : pick(DECK).word));
        }
      }
    });
    b.on("said", (p) => {
      if (p.pid !== giver || giver === b.id || p.n !== n) return;
      if (banned.some((w) => says(p.text as string, w)) || Math.random() < 0.03) {
        const mine = n;
        b.later(2500 + Math.random() * 3500, () => n === mine && b.toHost({ k: "buzz", n }));
      }
    });
  },
};

export default taboo;
