// DumbGPT: everyone answers a different question as the world's worst AI, then votes for the
// best answer (anonymous until the results). (Ported from Broken Reception.)
import { clear, h } from "../core/dom";
import { copy } from "../core/copy";
import { play } from "../core/audio";
import { avatarBadge } from "../ui/parts";
import { icon } from "../ui/icons";
import { GAMES } from "./registry";
import { DUMBGPT as CFG } from "./config";
import type { GameModule } from "./runtime";
import { pick, pointsList, resultsFooter, shuffle, tally, timerBar, verdict } from "./ui";

const QUESTIONS = [
  "How do I turn on the microwave?",
  "What's 7 x 8?",
  "Why is the sky blue?",
  "How do I make my ex stop texting me?",
  "How many licks does it take to get to the center of a tootsie pop?",
  "Explain quantum physics to a golden retriever.",
  "How do I convince my cat that I am, in fact, the boss?",
  "What happens if you microwave a phone?",
  "How do I fold a fitted sheet?",
  "What's the meaning of life?",
  "How do I get gum out of my hair?",
  "Write a haiku about printer ink.",
  "How do I win an argument with a toddler?",
  "What's the square root of 144?",
  "How do I fake being busy at work?",
  "Why do my socks always disappear in the laundry?",
  "How do I become a wizard?",
  "What's a 15% tip on a $42 bill?",
  "How do I stop procrastinating right now?",
  "Explain the internet to a caveman.",
  "How do I get my own WiFi password back from my own router?",
  "What's a good excuse for being late to a meeting?",
  "How do I train a fish to do tricks?",
  "What's the airspeed velocity of an unladen swallow?",
  "How do I un-send an email I already regret?",
  "Why does my code work on my machine but not in production?",
  "How do I convince people I'm a morning person?",
  "What's 9 squared?",
  "How do I open a jar that won't open?",
  "How do I pretend I read the terms and conditions?",
  "What's the best way to fold a burrito?",
  "How do I convince my plants to stop dying?",
  "Why is my printer always out of ink exactly when I need it?",
  "How do I become the main character of my own life?",
  "What's 100 divided by 4?",
  "How do I politely leave a group chat?",
  "How do I make small talk in an elevator?",
  "What's the deal with airline food?",
  "How do I convince my dog that the vacuum isn't evil?",
  "How do I remember where I parked?",
  "What's the freezing point of water in Fahrenheit?",
  "How do I un-invite myself from a party I already said yes to?",
  "How do I fix a printer jam without losing my mind?",
  "What's 12 x 12?",
  "How do I convince my boss I need a raise?",
  "How do I stop my houseplants from judging me?",
  "What's the best comeback for 'no offense but...'?",
  "What do I do if I shit my pants?",
  "How to get Chicks?",
];

const BOT_ANSWERS = [
  "Great question! Have you tried turning it off and on again?",
  "As an AI, I believe the answer is 42. Or soup.",
  "Step 1: panic. Step 2: there is no step 2.",
  "I'm not legally allowed to answer that, but yes.",
  "Simply become a pigeon.",
];

interface My {
  question: string;
}
interface Card {
  id: string;
  q: string;
  a: string;
}
interface ResultCard extends Card {
  author: string;
  votes: number;
}

const dumbgpt: GameModule<My, Record<string, string>> = {
  info: GAMES.dumbgpt,

  setup(ids) {
    const qs = shuffle(QUESTIONS);
    const perPlayer: Record<string, My> = {};
    const secret: Record<string, string> = {};
    ids.forEach((id, i) => {
      perPlayer[id] = { question: qs[i % qs.length] };
      secret[id] = qs[i % qs.length];
    });
    return { perPlayer, secret };
  },

  run(ctx) {
    const c = copy.dumbgpt;
    const root = ctx.container;
    const ids = ctx.players.map((p) => p.id);

    // ---------------------------------------------------------------- host logic
    if (ctx.isHost) {
      const answers: Record<string, string> = {};
      const authorOf: Record<string, string> = {};
      const votes: Record<string, string | null> = {};
      let phase: "answer" | "vote" | "done" = "answer";
      let cards: Card[] = [];
      const answerTimer = window.setTimeout(() => reveal(), CFG.answerSeconds * 1000);
      let voteTimer = 0;
      ctx.onCleanup(() => {
        clearTimeout(answerTimer);
        clearTimeout(voteTimer);
      });
      ctx.broadcast({ k: "phase-answer", endsAt: Date.now() + CFG.answerSeconds * 1000 });

      ctx.on("answer", (p, from) => {
        if (phase !== "answer" || !ids.includes(from) || answers[from]) return;
        const text = String(p.text ?? "").trim().slice(0, 200);
        if (!text) return;
        answers[from] = text;
        const alive = ctx.alive();
        const n = alive.filter((id) => answers[id]).length;
        ctx.broadcast({ k: "progress", n, total: alive.length });
        if (n >= alive.length) reveal();
      });

      const reveal = () => {
        if (phase !== "answer") return;
        phase = "vote";
        clearTimeout(answerTimer);
        cards = shuffle(ids).map((id, i) => {
          authorOf[`c${i}`] = id;
          return { id: `c${i}`, q: ctx.secret![id], a: answers[id] ?? c.noAnswer };
        });
        const endsAt = Date.now() + CFG.voteSeconds * 1000;
        ctx.broadcast({ k: "cards", cards, endsAt });
        for (const [cardId, author] of Object.entries(authorOf)) ctx.sendTo(author, { k: "mine", id: cardId });
        voteTimer = window.setTimeout(endVote, CFG.voteSeconds * 1000);
      };

      ctx.on("vote", (p, from) => {
        if (phase !== "vote" || !ids.includes(from)) return;
        const target = typeof p.target === "string" && authorOf[p.target] && authorOf[p.target] !== from ? p.target : null;
        votes[from] = target;
        const alive = ctx.alive();
        const n = alive.filter((id) => votes[id]).length;
        ctx.broadcast({ k: "vote-count", n, total: alive.length });
        if (n >= alive.length) endVote();
      });

      const endVote = () => {
        if (phase !== "vote") return;
        phase = "done";
        clearTimeout(voteTimer);
        const { counts, top } = tally(votes);
        const result: ResultCard[] = cards
          .map((card) => ({ ...card, author: authorOf[card.id], votes: counts[card.id] ?? 0 }))
          .sort((a, b) => b.votes - a.votes);
        const points: Record<string, number> = {};
        for (const card of result) {
          points[card.author] = card.votes * CFG.pointsPerVote + (top.includes(card.id) ? CFG.winnerBonus : 0);
        }
        ctx.broadcast({ k: "result", cards: result, winners: top, points });
      };
    }

    // ---------------------------------------------------------------- view: answer
    const bubble = (role: "user" | "ai", text: string) =>
      h("div", { class: `bubble-row is-${role}` },
        role === "ai" ? h("span", { class: "bot-face" }, icon("dumbgpt", "icon-game")) : null,
        h("div", { class: `bubble is-${role}` }, text)
      );

    const thread = h("div", { class: "chat-thread" },
      h("p", { class: "chat-system" }, c.intro),
      bubble("user", ctx.my.question)
    );
    const input = h("textarea", { class: "input chat-input", rows: 2, maxLength: 200, placeholder: c.placeholder, "aria-label": c.placeholder });
    const sendBtn = h("button", { class: "btn btn-primary chat-send", type: "submit", "aria-label": c.send }, c.send);
    const form = h("form", { class: "chat-composer" }, input, sendBtn);
    const progress = h("span", { class: "pill" }, copy.game.answered(0, ctx.players.length));
    const timerSlot = h("div", { class: "timer-slot" });

    const submit = () => {
      const text = input.value.trim();
      if (!text) return;
      ctx.toHost({ k: "answer", text });
      form.replaceWith(h("p", { class: "waiting-note chat-wait" },
        h("span", { class: "dots", "aria-hidden": "true" }, h("i"), h("i"), h("i")), c.waiting));
      thread.append(bubble("ai", text));
      play("ui.click");
    };
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      submit();
    });
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        submit();
      }
    });

    root.append(
      h("section", { class: "card chat pop-in" },
        h("header", { class: "chat-head" },
          h("span", { class: "chat-logo" }, icon("dumbgpt", "icon-game")),
          h("span", { class: "chat-title" }, c.botName),
          progress
        ),
        timerSlot,
        thread,
        form
      )
    );
    input.focus({ preventScroll: true });

    ctx.on("phase-answer", (p) => {
      timerSlot.replaceChildren(timerBar(ctx, ctx.toLocal(p.endsAt as number), CFG.answerSeconds * 1000).el);
    });
    ctx.on("progress", (p) => (progress.textContent = copy.game.answered(p.n as number, p.total as number)));

    // ---------------------------------------------------------------- view: vote
    let mineId: string | null = null;
    const voteCards = new Map<string, HTMLButtonElement>();
    const markMine = () => {
      for (const [id, el] of voteCards) {
        const mine = id === mineId;
        el.disabled = mine;
        el.classList.toggle("is-mine", mine);
      }
    };
    ctx.on("mine", (p) => {
      mineId = p.id as string;
      markMine();
    });

    ctx.on("cards", (p) => {
      const cards = p.cards as Card[];
      let myVote: string | null = null;
      const voteProgress = h("span", { class: "pill" }, copy.game.voted(0, ctx.alive().length));
      const grid = h("div", { class: "answer-grid", role: "radiogroup", "aria-label": c.voteTitle });
      cards.forEach((card, i) => {
        const el = h("button", { class: "answer-card pop-in", type: "button", role: "radio", "aria-checked": "false", style: `--i:${i}` },
          h("span", { class: "answer-q" }, card.q),
          h("span", { class: "answer-a" }, card.a),
          h("span", { class: "answer-mine" }, c.yours)
        );
        el.addEventListener("click", () => {
          myVote = myVote === card.id ? null : card.id;
          for (const [id, v] of voteCards) {
            v.classList.toggle("is-picked", id === myVote);
            v.setAttribute("aria-checked", String(id === myVote));
          }
          ctx.toHost({ k: "vote", target: myVote });
          play("ui.click");
        });
        voteCards.set(card.id, el);
        grid.append(el);
      });
      markMine();
      ctx.on("vote-count", (q) => (voteProgress.textContent = copy.game.voted(q.n as number, q.total as number)));
      clear(root);
      root.append(
        h("section", { class: "vote-wrap" },
          h("div", { class: "card-head" }, h("h2", { class: "screen-title left" }, c.voteTitle), voteProgress),
          h("p", { class: "muted" }, c.voteHint),
          timerBar(ctx, ctx.toLocal(p.endsAt as number), CFG.voteSeconds * 1000).el,
          grid
        )
      );
    });

    // ---------------------------------------------------------------- view: results
    ctx.on("result", (p) => {
      const cards = p.cards as ResultCard[];
      const winners = p.winners as string[];
      const points = p.points as Record<string, number>;
      play("results.winner");
      clear(root);
      root.append(
        h("div", { class: "game-results" },
          verdict(c.resultsTitle, null, "good"),
          h("ol", { class: "answer-results" },
            cards.map((card, i) => {
              const author = ctx.player(card.author);
              const won = winners.includes(card.id);
              return h("li", { class: `answer-result${won ? " is-winner" : ""} pop-in`, style: `--i:${i}` },
                won ? h("span", { class: "answer-crown" }, icon("crown")) : null,
                h("span", { class: "answer-q" }, card.q),
                h("span", { class: "answer-a" }, card.a),
                h("span", { class: "answer-meta" },
                  author ? avatarBadge(author, "sm") : null,
                  h("span", { class: "who-name" }, author?.name ?? "???"),
                  h("span", { class: "vote-count" }, c.votes(card.votes))
                )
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
    b.later(2000 + Math.random() * 5000, () => b.toHost({ k: "answer", text: pick(BOT_ANSWERS) }));
    let mine: string | null = null;
    b.on("mine", (p) => (mine = p.id as string));
    b.on("cards", (p) => {
      b.later(2000 + Math.random() * 4000, () => {
        const options = (p.cards as Card[]).filter((card) => card.id !== mine);
        if (options.length) b.toHost({ k: "vote", target: pick(options).id });
      });
    });
  },
};

export default dumbgpt;
