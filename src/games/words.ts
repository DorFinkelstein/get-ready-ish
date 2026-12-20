// Connect The Words: take turns writing a word that starts with the last letter of the one before.
// A point per 4 words, plus one for the longest word. Run out of time and you lose a heart; lose all three and you only watch.
import { clock } from "../core/clock";
import { clear, h, replay } from "../core/dom";
import { copy } from "../core/copy";
import { play } from "../core/audio";
import { avatarBadge } from "../ui/parts";
import { icon } from "../ui/icons";
import { GAMES } from "./registry";
import { WORDS as CFG } from "./config";
import { loadDictionary } from "./dictionary";
import type { GameModule } from "./runtime";
import { pick, pointsList, reduced, resultsFooter, shuffle, timerBar, verdict } from "./ui";

interface My {
  order: string[];
}
type Refusal = "letters" | "start" | "used" | "unknown";

const clean = (text: unknown) => String(text ?? "").normalize("NFKC").trim().toLowerCase().slice(0, CFG.maxLength);
const lastLetter = (word: string) => word[word.length - 1];

const words: GameModule<My, null> = {
  info: GAMES.words,

  setup(ids) {
    const order = shuffle(ids);
    return { perPlayer: Object.fromEntries(ids.map((id) => [id, { order }])), secret: null };
  },

  run(ctx) {
    const c = copy.words;
    const { order } = ctx.my;
    const root = ctx.container;

    // ---------------------------------------------------------------- host logic
    if (ctx.isHost) {
      const hearts: Record<string, number> = Object.fromEntries(order.map((id) => [id, CFG.hearts]));
      const wrote: Record<string, number> = Object.fromEntries(order.map((id) => [id, 0]));
      const used = new Set<string>();
      let dictionary: Set<string> | null = null;
      let letter = ""; // what the next word must start with; empty for the very first word
      let longest: { word: string; pid: string } | null = null;
      let seat = -1;
      let turn = 0;
      let current: string | null = null; // whose turn it is, null between turns
      let turnTimer = 0;
      let gameEndsAt = 0;
      let done = false;
      ctx.onCleanup(() => {
        done = true;
        clock.clearTimeout(turnTimer);
      });

      const playing = () => {
        const here = ctx.alive();
        return order.filter((id) => hearts[id] > 0 && here.includes(id));
      };

      const nextTurn = () => {
        if (done) return;
        const left = playing();
        if (left.length < 2 || clock.now() >= gameEndsAt) return end(left);
        do seat = (seat + 1) % order.length;
        while (!left.includes(order[seat]));
        current = order[seat];
        turn++;
        const extra = (CFG.turnSeconds - CFG.minTurnSeconds) * 0.5 ** (used.size / CFG.halfwayWords);
        const ms = Math.round(1000 * (CFG.minTurnSeconds + extra));
        // With two players you're always next, so there's nothing to announce.
        const next = left.length > 2 ? left[(left.indexOf(current) + 1) % left.length] : null;
        ctx.broadcast({ k: "turn", n: turn, pid: current, next, letter, ms, endsAt: clock.now() + ms });
        clock.clearTimeout(turnTimer);
        // A little grace for words already on their way when the clock hits zero.
        turnTimer = clock.setTimeout(miss, ms + 400);
      };

      const miss = () => {
        if (!current || done) return;
        const pid = current;
        current = null;
        hearts[pid]--;
        ctx.broadcast({ k: "miss", pid, hearts: hearts[pid] });
        ctx.later(CFG.missPauseMs, nextTurn);
      };

      const refusal = (word: string): Refusal | null => {
        if (!/^[a-z]+$/.test(word)) return "letters";
        if (letter && word[0] !== letter) return "start";
        if (used.has(word)) return "used";
        if (word.length < 2 || (dictionary && !dictionary.has(word))) return "unknown";
        return null;
      };

      ctx.on("word-submit", (p, from) => {
        if (from !== current || p.n !== turn) return;
        const word = clean(p.word);
        const reason = refusal(word);
        if (reason) return ctx.sendTo(from, { k: "refused", n: turn, word, reason, letter });
        current = null;
        clock.clearTimeout(turnTimer);
        used.add(word);
        letter = lastLetter(word);
        wrote[from]++;
        if (!longest || word.length > longest.word.length) longest = { word, pid: from };
        ctx.broadcast({ k: "word", pid: from, word, wrote: wrote[from] });
        nextTurn();
      });

      // Someone left: don't sit through their turn, and stop if nobody's left to play against.
      ctx.every(500, () => {
        if (!current || done) return;
        if (playing().includes(current) && playing().length > 1) return;
        current = null;
        clock.clearTimeout(turnTimer);
        nextTurn();
      });

      const end = (survivors: string[]) => {
        done = true;
        const points: Record<string, number> = {};
        for (const id of order) {
          points[id] = Math.floor(wrote[id] / CFG.wordsPerPoint) + (longest?.pid === id ? CFG.longestBonus : 0);
        }
        ctx.broadcast({ k: "result", survivors, points, wrote, hearts, count: used.size, longest });
      };

      const ready = Promise.race([loadDictionary(), new Promise<null>((r) => clock.setTimeout(() => r(null), 8000))]);
      ctx.later(CFG.startMs, () => {
        void ready.then((list) => {
          if (done) return;
          dictionary = list;
          gameEndsAt = clock.now() + CFG.maxMinutes * 60_000;
          nextTurn();
        });
      });
    }

    // ---------------------------------------------------------------- view: players
    const seats = new Map<string, { el: HTMLElement; hearts: HTMLElement; score: HTMLElement }>();
    const rail = h("ol", { class: "chain-players" },
      order.map((id) => {
        const p = ctx.player(id);
        const heartsEl = h("span", { class: "hearts" }, Array.from({ length: CFG.hearts }, () => icon("heart", "heart")));
        const scoreEl = h("span", { class: "chain-score" }, "0");
        const el = h("li", { class: `chain-player${id === ctx.selfId ? " is-me" : ""}` },
          p ? avatarBadge(p, "sm") : null,
          h("span", { class: "chain-player-main" }, h("span", { class: "chain-name" }, p?.name ?? "???"), heartsEl),
          scoreEl
        );
        seats.set(id, { el, hearts: heartsEl, score: scoreEl });
        return el;
      })
    );
    const showHearts = (id: string, n: number) => {
      const s = seats.get(id);
      if (!s) return;
      [...s.hearts.children].forEach((heart, i) => heart.classList.toggle("is-lost", i >= n));
      s.hearts.setAttribute("aria-label", c.hearts(n));
      s.el.classList.toggle("is-out", n <= 0);
    };
    order.forEach((id) => showHearts(id, CFG.hearts));

    // ---------------------------------------------------------------- view: the word and my input
    const wordEl = h("div", { class: "chain-word", "aria-live": "polite" }, h("span", { class: "chain-start" }, c.firstWord));
    const by = h("p", { class: "chain-by" });
    const banner = h("div", { class: "chain-turn" });
    const timerSlot = h("div", { class: "timer-slot" });
    const letterChip = h("span", { class: "chain-letter", "aria-hidden": "true" });
    // Never disabled while I'm in: on phones that would close the keyboard after every turn.
    const input = h("input", {
      class: "input", type: "text", maxLength: CFG.maxLength, autocomplete: "off", autocapitalize: "off",
      spellcheck: false, enterkeyhint: "send", "aria-label": c.inputLabel, placeholder: c.placeholderWait,
    });
    const sendBtn = h("button", { class: "btn btn-primary", type: "submit", disabled: true }, c.send);
    const form = h("form", { class: "composer chain-composer" }, letterChip, input, sendBtn);
    const error = h("p", { class: "form-error", role: "alert" });
    const log = h("ol", { class: "chain-log", "aria-label": c.chainSoFar });

    const main = h("section", { class: "card chain-main" }, wordEl, by, banner, timerSlot, form, error);

    root.append(h("div", { class: "chain pop-in" }, rail, main, log));

    // An amber frame around the whole screen while it's my turn, to catch the eye of someone deep in thought.
    // On the body, because an animated ancestor would trap its fixed position.
    const frame = h("div", { class: "chain-frame", "aria-hidden": "true" });
    document.body.append(frame);
    ctx.onCleanup(() => frame.remove());

    /** Swaps the banner: the old one slides out to the left while the new one comes in from the right. */
    const showBanner = (tone: "idle" | "other" | "mine" | "miss", pid: string | null, title: string, sub = "") => {
      const p = pid ? ctx.player(pid) : undefined;
      banner.querySelector(".is-leaving")?.remove();
      const old = banner.firstElementChild;
      if (old) {
        old.classList.add("is-leaving");
        old.setAttribute("aria-hidden", "true");
        ctx.later(400, () => old.remove());
      }
      banner.append(
        h("div", { class: `chain-turn-in is-${tone}` },
          p ? avatarBadge(p, "sm") : null,
          h("div", { class: "chain-turn-text" },
            h("span", { class: "chain-turn-title" }, title),
            sub ? h("span", { class: "chain-turn-sub" }, sub) : null))
      );
      const mine = tone === "mine";
      main.classList.toggle("is-mine", mine);
      frame.classList.toggle("is-on", mine);
    };
    showBanner("idle", null, c.getReady);

    let turnN = 0;
    let myTurn = false;
    let out = false;
    let bar: { el: HTMLElement; stop(): void } | null = null;

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const word = clean(input.value);
      if (!myTurn || !word) return;
      error.textContent = "";
      ctx.toHost({ k: "word-submit", n: turnN, word });
      play("ui.click");
    });

    ctx.on("turn", (p) => {
      turnN = p.n as number;
      const pid = p.pid as string;
      const letter = (p.letter as string).toUpperCase();
      myTurn = pid === ctx.selfId;
      for (const [id, s] of seats) s.el.classList.toggle("is-turn", id === pid);
      const seat = seats.get(pid)?.el;
      if (seat) {
        // Only sideways: scrollIntoView would also pull the page away from the input when the keyboard is up.
        const a = seat.getBoundingClientRect();
        const b = rail.getBoundingClientRect();
        rail.scrollBy({ left: a.left + a.width / 2 - b.left - b.width / 2, behavior: reduced() ? "auto" : "smooth" });
        if (seat.firstElementChild) replay(seat.firstElementChild, "bounce");
      }
      if (myTurn) {
        showBanner("mine", pid, c.yourTurn, letter ? c.startWith(letter) : c.startFirst);
        replay(main, "chain-nudge");
        if (!reduced()) navigator.vibrate?.(80); // Android only, iPhones ignore it
      } else {
        showBanner("other", pid, ctx.player(pid)?.name ?? "???", p.next === ctx.selfId ? c.thinkingYouNext : c.thinking);
      }
      letterChip.textContent = letter || "?";
      error.textContent = "";
      sendBtn.disabled = !myTurn;
      if (!out) {
        input.placeholder = !myTurn ? c.placeholderWait : letter ? c.placeholderTurn(letter) : c.placeholderFirst;
        if (myTurn) input.focus({ preventScroll: true });
      }
      bar?.stop();
      bar = timerBar(ctx, ctx.toLocal(p.endsAt as number), p.ms as number);
      timerSlot.replaceChildren(bar.el);
    });

    ctx.on("refused", (p) => {
      if (!myTurn || p.n !== turnN) return;
      const word = p.word as string;
      const reason = p.reason as Refusal;
      error.textContent =
        reason === "letters" ? c.refused.letters
        : reason === "start" ? c.refused.start((p.letter as string).toUpperCase())
        : reason === "used" ? c.refused.used(word)
        : c.refused.unknown(word);
      input.select();
      replay(form, "shake");
      play("ui.error");
    });

    ctx.on("word", (p) => {
      const word = p.word as string;
      const pid = p.pid as string;
      const mine = pid === ctx.selfId;
      if (mine) {
        myTurn = false;
        input.value = "";
      }
      wordEl.replaceChildren(
        h("span", { class: "chain-tiles", role: "img", "aria-label": word, style: `--n:${word.length}` },
          [...word].map((ch, i) =>
            h("span", { class: `chain-tile${i === word.length - 1 ? " is-link" : ""}`, style: `--i:${i}` }, ch.toUpperCase())))
      );
      by.textContent = c.by(ctx.player(pid)?.name ?? "???");
      const s = seats.get(pid);
      if (s) {
        s.score.textContent = String(p.wrote);
        replay(s.score, "bump");
      }
      log.prepend(
        h("li", { class: `chain-chip${mine ? " is-mine" : ""}` }, word.slice(0, -1), h("b", null, lastLetter(word)))
      );
    });

    ctx.on("miss", (p) => {
      const pid = p.pid as string;
      const left = p.hearts as number;
      const name = ctx.player(pid)?.name ?? "???";
      const mine = pid === ctx.selfId;
      showHearts(pid, left);
      const s = seats.get(pid);
      if (s) replay(s.el, "shake");
      play("ui.error");
      bar?.stop();
      showBanner("miss", pid, left > 0 ? (mine ? c.youMissed(left) : c.missed(name)) : mine ? c.youreOut : c.out(name));
      if (!mine) return;
      myTurn = false;
      sendBtn.disabled = true;
      input.value = "";
      if (left > 0) return;
      out = true;
      form.replaceWith(h("p", { class: "chain-spectate" }, c.spectating));
      error.remove();
    });

    // ---------------------------------------------------------------- results
    ctx.on("result", (p) => {
      bar?.stop();
      const survivors = p.survivors as string[];
      const points = p.points as Record<string, number>;
      const wrote = p.wrote as Record<string, number>;
      const hearts = p.hearts as Record<string, number>;
      const longest = p.longest as { word: string; pid: string } | null;
      const name = (id: string) => ctx.player(id)?.name ?? "???";
      const title = survivors.length === 1 ? c.winner(name(survivors[0])) : survivors.length ? c.timeUp : c.nobody;
      const rows = [...order].sort((a, b) => wrote[b] - wrote[a]);
      play("results.winner");
      frame.remove();
      clear(root);
      root.append(
        h("div", { class: "game-results" },
          verdict(title, h("p", { class: "muted" }, c.chainLength(p.count as number)), survivors.length ? "good" : "neutral"),
          longest
            ? h("section", { class: "card chain-best pop-in" },
                h("span", { class: "label" }, c.longest(CFG.longestBonus)),
                h("span", { class: "chain-best-word" }, longest.word),
                h("span", { class: "muted" }, c.by(name(longest.pid))))
            : null,
          h("ol", { class: "card chain-results pop-in" },
            rows.map((id) => {
              const pl = ctx.player(id);
              const left = hearts[id];
              return h("li", { class: `chain-result${survivors.includes(id) ? " is-winner" : ""}` },
                pl ? avatarBadge(pl, "sm") : null,
                h("span", { class: "who-name" }, name(id)),
                h("span", { class: "hearts", "aria-label": c.hearts(left) },
                  Array.from({ length: CFG.hearts }, (_, i) => icon("heart", `heart${i >= left ? " is-lost" : ""}`))),
                h("span", { class: "vote-count" }, c.words(wrote[id]))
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
    const used = new Set<string>();
    b.on("word", (p) => used.add(p.word as string));
    const answer = async (n: number, letter: string) => {
      const list = await loadDictionary();
      const options = [...(list ?? [])].filter((w) => w.length > 2 && w.length < 7 && (!letter || w[0] === letter) && !used.has(w));
      if (options.length) b.toHost({ k: "word-submit", n, word: pick(options) });
    };
    b.on("turn", (p) => {
      if (p.pid !== b.id || Math.random() < 0.2) return; // sometimes it just blanks
      b.later(1200 + Math.random() * 3000, () => void answer(p.n as number, p.letter as string));
    });
  },
};

export default words;
