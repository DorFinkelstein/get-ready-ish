// Imposter: everyone shares a secret word except one player. Hints go round in turns,
// then everyone votes on who was bluffing. (Ported from Broken Reception.)
import { clear, h, replay } from "../core/dom";
import { copy } from "../core/copy";
import { play } from "../core/audio";
import { avatarBadge } from "../ui/parts";
import { GAMES } from "./registry";
import { IMPOSTER as CFG } from "./config";
import type { GameModule } from "./runtime";
import { pick, pointsList, resultsFooter, shuffle, tally, timerBar, verdict } from "./ui";

const WORDS = [
  "banana", "quicksand", "wifi password", "haunted toaster", "expired yogurt",
  "group project", "gym socks", "in-laws", "capitalism", "Monday",
  "flat earth", "chicken nugget", "tax return", "houseplant", "landlord",
  "group chat", "static electricity", "cursed mirror", "printer", "seagull",
  "moon landing", "escape room", "used car salesman",
  "conspiracy theory", "vending machine", "roommate", "dial-up internet",
  "self-checkout", "traffic jam", "spam email", "reality TV", "packing peanuts",
  "public restroom", "airplane food", "group hug", "wet socks", "elevator music",
  "fortune cookie", "karaoke", "office chair", "microwave beep", "cult",
  "garden gnome", "expired coupon", "loading screen", "bureaucracy", "junk drawer",
  "clown", "seance",
];

const BOT_HINTS = ["hmm", "yellow-ish", "my uncle has one", "smelly", "classic", "loud", "not again", "sticky", "it's complicated", "weekend vibes"];

/** Two hints count as the same if they only differ in case, spacing or punctuation. */
const hintKey = (text: string) => {
  const t = text.normalize("NFKC").toLowerCase();
  return t.replace(/[^\p{L}\p{N}]/gu, "") || t.trim(); // emoji-only hints compare as they are
};

interface My {
  isImposter: boolean;
  word: string | null;
  order: string[];
}
interface Secret {
  imposterId: string;
  word: string;
}
type Outcome = "caught" | "escaped" | "tie";

const imposter: GameModule<My, Secret> = {
  info: GAMES.imposter,

  setup(ids) {
    const word = pick(WORDS);
    const imposterId = pick(ids);
    const order = shuffle(ids);
    const perPlayer: Record<string, My> = {};
    for (const id of ids) perPlayer[id] = { isImposter: id === imposterId, word: id === imposterId ? null : word, order };
    return { perPlayer, secret: { imposterId, word } };
  },

  run(ctx) {
    const c = copy.imposter;
    const { isImposter, word, order } = ctx.my;
    const totalTurns = order.length * CFG.hintRounds;
    const root = ctx.container;

    // ---------------------------------------------------------------- host logic
    if (ctx.isHost) {
      let turn = 0;
      let turnTimer = 0;
      let phase: "hints" | "vote" | "done" = "hints";
      const used = new Set<string>(); // every hint said this game, by anyone
      const votes: Record<string, string | null> = {};
      let voteTimer = 0;
      ctx.onCleanup(() => {
        clearTimeout(turnTimer);
        clearTimeout(voteTimer);
      });

      const current = () => order[turn % order.length];
      const nextTurn = () => {
        // Skip anyone who has left.
        while (turn < totalTurns && !ctx.alive().includes(current())) {
          ctx.broadcast({ k: "hint", i: turn, pid: current(), text: null });
          turn++;
        }
        if (turn >= totalTurns) return startVote();
        const endsAt = Date.now() + CFG.turnSeconds * 1000;
        ctx.broadcast({ k: "turn", i: turn, pid: current(), endsAt });
        clearTimeout(turnTimer);
        turnTimer = window.setTimeout(() => submitHint(null), CFG.turnSeconds * 1000);
      };
      const submitHint = (text: string | null) => {
        if (phase !== "hints") return;
        clearTimeout(turnTimer);
        ctx.broadcast({ k: "hint", i: turn, pid: current(), text });
        turn++;
        nextTurn();
      };
      ctx.on("hint-submit", (p, from) => {
        if (phase !== "hints" || from !== current()) return;
        const text = String(p.text ?? "").trim().slice(0, 60);
        if (!text) return;
        const key = hintKey(text);
        if (used.has(key)) return ctx.sendTo(from, { k: "hint-repeated", text });
        used.add(key);
        submitHint(text);
      });

      const startVote = () => {
        phase = "vote";
        const endsAt = Date.now() + CFG.voteSeconds * 1000;
        ctx.broadcast({ k: "vote-start", endsAt });
        voteTimer = window.setTimeout(endVote, CFG.voteSeconds * 1000);
      };
      ctx.on("vote-submit", (p, from) => {
        if (phase !== "vote" || !order.includes(from)) return;
        const target = typeof p.target === "string" && order.includes(p.target) && p.target !== from ? p.target : null;
        votes[from] = target;
        const alive = ctx.alive();
        const voted = alive.filter((id) => votes[id]).length;
        ctx.broadcast({ k: "vote-count", n: voted, total: alive.length });
        if (voted >= alive.length) endVote();
      });
      const endVote = () => {
        if (phase !== "vote") return;
        phase = "done";
        clearTimeout(voteTimer);
        const { imposterId, word: secretWord } = ctx.secret!;
        const { counts, top } = tally(votes);
        // caught: the imposter alone has the most votes.
        // tie: the imposter is tied for most votes with someone innocent, so they get away too.
        // escaped: everything else (including nobody voting).
        const outcome: Outcome =
          top.length === 1 && top[0] === imposterId ? "caught" : top.includes(imposterId) ? "tie" : "escaped";
        const points: Record<string, number> = {};
        const caught = outcome === "caught";
        for (const id of order) {
          if (id === imposterId) continue;
          points[id] = (votes[id] === imposterId ? CFG.pointsForRightVote : 0) + (caught ? CFG.pointsIfCaught : 0);
        }
        // Not voting at all counts as fooled; players who left don't count.
        const fooled = ctx.alive().filter((id) => id !== imposterId && votes[id] !== imposterId).length;
        points[imposterId] = caught ? 0 : fooled * CFG.pointsPerFooled;
        ctx.broadcast({ k: "result", imposterId, word: secretWord, outcome, counts, points });
      };

      ctx.later(CFG.revealMs, nextTurn);
    }

    // ---------------------------------------------------------------- view
    const secretCard = h("div", { class: `secret-card${isImposter ? " is-imposter" : ""}` },
      h("span", { class: "secret-label" }, isImposter ? c.youreImposter : c.yourWord),
      isImposter ? h("span", { class: "secret-sub" }, c.imposterHint) : h("span", { class: "secret-word" }, word)
    );

    // Big reveal first, then it shrinks into a header card when the first turn starts.
    const reveal = h("div", { class: "reveal pop-in" },
      h("div", { class: `secret-card is-big${isImposter ? " is-imposter" : ""}` },
        h("span", { class: "secret-label" }, isImposter ? c.youreImposter : c.yourWord),
        isImposter ? h("span", { class: "secret-sub" }, c.imposterHint) : h("span", { class: "secret-word" }, word)
      ),
      h("p", { class: "muted center" }, isImposter ? "" : c.revealCrew)
    );
    root.append(reveal);

    // Hints phase
    const roundPill = h("span", { class: "pill" });
    const log = h("ol", { class: "hint-log", "aria-live": "polite" });
    const input = h("input", { class: "input", type: "text", maxLength: 60, autocomplete: "off", "aria-label": c.yourTurn });
    const sendBtn = h("button", { class: "btn btn-primary", type: "submit" }, c.send);
    const form = h("form", { class: "composer" }, input, sendBtn);
    const turnLine = h("p", { class: "turn-line" });
    const timerSlot = h("div", { class: "timer-slot" });
    const hintError = h("p", { class: "form-error", role: "alert" });
    let myTurn = false;
    let turnTimerBar: { stop(): void } | null = null;

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const text = input.value.trim();
      if (!text || input.disabled) return;
      hintError.textContent = "";
      ctx.toHost({ k: "hint-submit", text });
      input.value = "";
      input.disabled = sendBtn.disabled = true;
      play("ui.click");
    });

    // The host says someone already used that hint: hand it back to edit.
    ctx.on("hint-repeated", (p) => {
      if (!myTurn) return;
      hintError.textContent = c.repeated;
      input.disabled = sendBtn.disabled = false;
      input.value = p.text as string;
      input.select();
      replay(form, "shake");
      play("ui.error");
    });

    let hintsShown = false;
    const showHints = () => {
      if (hintsShown) return;
      hintsShown = true;
      clear(root);
      root.append(
        h("div", { class: "imp-layout" },
          h("div", { class: "imp-side" }, secretCard),
          h("section", { class: "card imp-main pop-in" },
            h("div", { class: "card-head" }, h("h2", { class: "card-title" }, "Hints"), roundPill),
            log,
            h("div", { class: "turn-box" }, turnLine, timerSlot, form, hintError)
          )
        )
      );
    };

    let lastRound = 0;
    ctx.on("turn", (p) => {
      showHints();
      const i = p.i as number;
      const round = Math.floor(i / order.length) + 1;
      roundPill.textContent = c.round(round, CFG.hintRounds);
      const mine = p.pid === ctx.selfId;
      myTurn = mine;
      hintError.textContent = "";
      const name = ctx.player(p.pid as string)?.name ?? "???";
      turnLine.textContent = mine ? c.yourTurn : c.waitingFor(name);
      turnLine.classList.toggle("is-mine", mine);
      input.disabled = sendBtn.disabled = !mine;
      input.placeholder = mine ? c.placeholderTurn : c.placeholderWait;
      if (mine) input.focus({ preventScroll: true });
      turnTimerBar?.stop();
      const bar = timerBar(ctx, ctx.toLocal(p.endsAt as number), CFG.turnSeconds * 1000);
      turnTimerBar = bar;
      timerSlot.replaceChildren(bar.el);
    });

    ctx.on("hint", (p) => {
      showHints();
      const i = p.i as number;
      const round = Math.floor(i / order.length) + 1;
      if (round !== lastRound) {
        lastRound = round;
        log.append(h("li", { class: "hint-divider" }, c.round(round, CFG.hintRounds)));
      }
      const author = ctx.player(p.pid as string);
      const text = p.text as string | null;
      log.append(
        h("li", { class: `hint-row${p.pid === ctx.selfId ? " is-me" : ""}${text ? "" : " is-skipped"} pop-in` },
          author ? avatarBadge(author, "sm") : null,
          h("div", { class: "hint-body" },
            h("span", { class: "hint-name" }, author?.name ?? "???"),
            h("span", { class: "hint-bubble" }, text ?? c.skipped)
          )
        )
      );
      log.scrollTop = log.scrollHeight;
      log.lastElementChild?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    });

    // Vote phase
    ctx.on("vote-start", (p) => {
      showHints();
      turnTimerBar?.stop();
      myTurn = false;
      let myVote: string | null = null;
      const progress = h("span", { class: "pill" }, copy.game.voted(0, ctx.alive().length));
      const grid = h("div", { class: "suspect-grid", role: "radiogroup", "aria-label": c.voteTitle });
      const tiles = new Map<string, HTMLButtonElement>();
      for (const id of order) {
        const pl = ctx.player(id);
        if (!pl) continue;
        const self = id === ctx.selfId;
        const tile = h("button", { class: "suspect", type: "button", role: "radio", "aria-checked": "false", disabled: self },
          avatarBadge(pl, "md"),
          h("span", { class: "suspect-name" }, pl.name),
          self ? h("span", { class: "player-tag" }, c.cantVoteSelf) : null
        );
        tile.addEventListener("click", () => {
          myVote = myVote === id ? null : id;
          for (const [tid, t] of tiles) {
            t.classList.toggle("is-picked", tid === myVote);
            t.setAttribute("aria-checked", String(tid === myVote));
          }
          ctx.toHost({ k: "vote-submit", target: myVote });
          play("ui.click");
        });
        tiles.set(id, tile);
        grid.append(tile);
      }
      ctx.on("vote-count", (q) => (progress.textContent = copy.game.voted(q.n as number, q.total as number)));
      clear(root);
      root.append(
        h("div", { class: "imp-layout" },
          h("div", { class: "imp-side" }, secretCard, h("details", { class: "card hint-recap" }, h("summary", null, "Hints so far"), log)),
          h("section", { class: "card imp-main pop-in" },
            h("div", { class: "card-head" }, h("h2", { class: "card-title" }, c.voteTitle), progress),
            h("p", { class: "muted" }, c.voteHint),
            timerBar(ctx, ctx.toLocal(p.endsAt as number), CFG.voteSeconds * 1000).el,
            grid
          )
        )
      );
    });

    // Results
    ctx.on("result", (p) => {
      const outcome = p.outcome as Outcome;
      const counts = p.counts as Record<string, number>;
      const points = p.points as Record<string, number>;
      const imp = ctx.player(p.imposterId as string);
      const title = outcome === "caught" ? c.caught : outcome === "escaped" ? c.escaped : c.tie;
      play(outcome === "caught" ? "results.winner" : "results.reveal");
      const suspects = h("ul", { class: "suspect-results" },
        [...order].sort((a, b) => (counts[b] ?? 0) - (counts[a] ?? 0)).map((id) => {
          const pl = ctx.player(id);
          return h("li", { class: `suspect-result${id === p.imposterId ? " is-imposter" : ""}` },
            pl ? avatarBadge(pl, "sm") : null,
            h("span", { class: "who-name" }, pl?.name ?? "???"),
            h("span", { class: "vote-count" }, c.votes(counts[id] ?? 0))
          );
        })
      );
      clear(root);
      root.append(
        h("div", { class: "game-results" },
          verdict(title, null, (outcome !== "caught") === isImposter ? "good" : "bad"),
          h("section", { class: "card unmask pop-in", style: "--delay:150ms" },
            h("div", { class: "unmask-who" }, imp ? avatarBadge(imp, "lg") : null),
            h("p", { class: "unmask-line" }, c.wasImposter(imp?.name ?? "Someone")),
            h("p", { class: "unmask-word" }, c.wordWas(p.word as string)),
            suspects
          ),
          pointsList(ctx, points),
          resultsFooter(ctx, points)
        )
      );
    });
  },

  bot(b) {
    const used = new Set<string>();
    b.on("hint", (p) => p.text && used.add(hintKey(p.text as string)));
    b.on("turn", (p) => {
      if (p.pid !== b.id) return;
      b.later(1200 + Math.random() * 2000, () => {
        const fresh = BOT_HINTS.filter((t) => !used.has(hintKey(t)));
        b.toHost({ k: "hint-submit", text: fresh.length ? pick(fresh) : `hint no. ${(p.i as number) + 1}` });
      });
    });
    b.on("vote-start", () => {
      const others = b.my.order.filter((id) => id !== b.id);
      b.later(1500 + Math.random() * 4000, () => b.toHost({ k: "vote-submit", target: pick(others) }));
    });
  },
};

export default imposter;
