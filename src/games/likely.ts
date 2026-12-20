// Most Likely To: everyone votes for whoever fits the prompt best, themselves included. If you picked
// the one most people picked, you get a point. Votes stay secret until the reveal, then they're very public.
import { clock } from "../core/clock";
import { clear, h, replay } from "../core/dom";
import { copy } from "../core/copy";
import { play } from "../core/audio";
import { deck } from "../core/deck";
import { avatarBadge } from "../ui/parts";
import { icon } from "../ui/icons";
import { GAMES } from "./registry";
import { LIKELY as CFG } from "./config";
import { PROMPTS } from "./likelyPrompts";
import type { GameModule } from "./runtime";
import { pick, pointsList, reduced, resultsFooter, tally, timerBar, verdict } from "./ui";

interface Title {
  text: string;
  winners: string[]; // most votes, at least 2. Several on a tie, none if nobody agreed.
}

const dealPrompts = deck("likely", PROMPTS, (p) => p);

const likely: GameModule<null, string[]> = {
  info: GAMES.likely,

  setup(ids) {
    return { perPlayer: Object.fromEntries(ids.map((id) => [id, null])), secret: dealPrompts(CFG.rounds) };
  },

  run(ctx) {
    const c = copy.likely;
    const root = ctx.container;
    const name = (id: string) => ctx.player(id)?.name ?? "???";
    const names = (ids: string[]) => ids.map((id) => (id === ctx.selfId ? c.you : name(id))).join(" & ");

    // ---------------------------------------------------------------- host logic
    if (ctx.isHost) {
      const prompts = ctx.secret!;
      const points: Record<string, number> = Object.fromEntries(ctx.players.map((p) => [p.id, 0]));
      const titles: Title[] = [];
      let n = 0;
      let open = false;
      let candidates: string[] = [];
      let votes: Record<string, string | null> = {};
      let timer = 0;
      ctx.onCleanup(() => clock.clearTimeout(timer));

      const nextPrompt = () => {
        if (n >= prompts.length || ctx.alive().length < 2) return void ctx.broadcast({ k: "result", points, titles });
        n++;
        candidates = ctx.alive();
        votes = {};
        open = true;
        const endsAt = clock.now() + CFG.voteSeconds * 1000;
        ctx.broadcast({ k: "prompt", n, total: prompts.length, text: prompts[n - 1], candidates, endsAt });
        // A little grace for a vote already on its way when the clock hits zero.
        timer = clock.setTimeout(reveal, CFG.voteSeconds * 1000 + 400);
      };

      const reveal = () => {
        if (!open) return;
        open = false;
        clock.clearTimeout(timer);
        const { counts, top } = tally(votes);
        const winners = top.filter((id) => counts[id] >= CFG.minVotes);
        const right = Object.keys(votes).filter((id) => votes[id] && winners.includes(votes[id]));
        for (const id of right) points[id] += CFG.pointsPerMatch;
        titles.push({ text: prompts[n - 1], winners });
        ctx.broadcast({ k: "reveal", n, votes, winners });
        timer = clock.setTimeout(nextPrompt, CFG.revealMs);
      };

      const count = () => {
        const alive = ctx.alive();
        return { done: alive.filter((id) => votes[id]).length, total: alive.length };
      };
      ctx.on("vote", (p, from) => {
        if (!open || p.n !== n || !candidates.includes(from)) return;
        votes[from] = typeof p.target === "string" && candidates.includes(p.target) ? p.target : null;
        const { done, total } = count();
        ctx.broadcast({ k: "count", n, done, total });
        if (done >= total) reveal();
      });
      // The last one we were waiting for left.
      ctx.every(500, () => {
        const { done, total } = count();
        if (open && done >= total) reveal();
      });

      nextPrompt();
    }

    // ---------------------------------------------------------------- view
    let view: { n: number; count(done: number, total: number): void; reveal(votes: Record<string, string | null>, winners: string[]): void; stop(): void } | null = null;

    const showPrompt = (p: Record<string, unknown>): NonNullable<typeof view> => {
      const n = p.n as number;
      const candidates = p.candidates as string[];
      let myVote: string | null = null;
      let over = false;

      const progress = h("span", { class: "pill" }, copy.game.voted(0, ctx.alive().length));
      const bar = timerBar(ctx, ctx.toLocal(p.endsAt as number), CFG.voteSeconds * 1000);
      const line = h("p", { class: "lk-line", role: "status" }, c.hint);
      const status = h("div", { class: "lk-status" }, line, bar.el);
      const photos = new Map<string, HTMLButtonElement>();
      const grid = h("div", { class: "lk-grid", role: "radiogroup", "aria-label": c.gridLabel, style: `--cols:${candidates.length < 5 ? 2 : candidates.length < 7 ? 3 : 4}` });
      for (const id of candidates) {
        const pl = ctx.player(id);
        if (!pl) continue;
        const self = id === ctx.selfId;
        const photo = h("button", { class: "lk-photo", type: "button", role: "radio", "aria-checked": "false" },
          avatarBadge(pl, "md"),
          h("span", { class: "lk-name" }, pl.name),
          self ? h("span", { class: "who-you lk-you" }, copy.game.you) : null);
        photo.addEventListener("click", () => {
          if (over || myVote === id) return;
          myVote = id;
          for (const [other, el] of photos) {
            el.classList.toggle("is-picked", other === id);
            el.setAttribute("aria-checked", String(other === id));
          }
          replay(photo, "is-tapped");
          line.textContent = self ? c.votedSelf : c.votedFor(pl.name);
          ctx.toHost({ k: "vote", n, target: id });
          play("ui.click");
        });
        photos.set(id, photo);
        grid.append(photo);
      }

      clear(root);
      root.append(
        h("div", { class: "lk pop-in" },
          h("section", { class: "card lk-prompt" },
            h("div", { class: "lk-head" }, h("span", { class: "lk-label" }, c.label), h("span", { class: "lk-round" }, c.round(n, p.total as number)), progress),
            h("h2", { class: "lk-text" }, p.text as string, "?")),
          status,
          grid));

      return {
        n,
        count: (done, total) => (progress.textContent = copy.game.voted(done, total)),
        reveal(votes, winners) {
          over = true;
          bar.stop();
          bar.el.remove();
          progress.remove();
          line.textContent = c.counting;
          let most = 0;
          for (const [id, photo] of photos) {
            photo.disabled = true;
            photo.classList.remove("is-picked", "is-tapped");
            const voters = Object.keys(votes).filter((v) => votes[v] === id);
            most = Math.max(most, voters.length);
            photo.classList.toggle("is-empty", !voters.length);
            photo.append(h("span", { class: "lk-voters", "aria-label": c.votes(voters.length) },
              voters.map((v, i) => {
                const pl = ctx.player(v);
                return pl ? h("span", { class: `lk-voter${v === ctx.selfId ? " is-me" : ""}`, title: pl.name, style: `--i:${i}` }, avatarBadge(pl, "sm")) : null;
              })));
          }
          // On a small phone the votes make the page longer: move past the title so it all fits.
          if (document.documentElement.scrollHeight > window.innerHeight) {
            root.style.scrollMarginTop = "14px";
            root.scrollIntoView({ block: "start", behavior: reduced() ? "auto" : "smooth" });
          }
          // The votes drop in one after the other, then we name names.
          ctx.later(reduced() ? 0 : most * 260 + 300, () => {
            for (const id of winners) {
              const photo = photos.get(id);
              photo?.classList.add("is-winner");
              photo?.prepend(h("span", { class: "lk-rosette" }, icon("likely")));
            }
            const votesForTop = Object.values(votes).filter((v) => v === winners[0]).length;
            const mine = votes[ctx.selfId];
            const right = !!mine && winners.includes(mine);
            line.classList.add("is-answer");
            line.textContent = !winners.length ? c.nobody
              : winners.length > 1 ? c.tie(names(winners))
              : winners[0] === ctx.selfId ? c.itsYou(votesForTop) : c.its(name(winners[0]), votesForTop);
            status.append(h("p", { class: `lk-mine${right ? " is-right" : ""}` }, right ? c.right(CFG.pointsPerMatch) : !winners.length ? c.noPoints : mine ? c.wrong : c.noVote));
            play("results.reveal");
          });
        },
        stop: bar.stop,
      };
    };

    ctx.on("prompt", (p) => {
      view?.stop();
      view = showPrompt(p);
    });
    ctx.on("count", (p) => view?.n === p.n && view?.count(p.done as number, p.total as number));
    ctx.on("reveal", (p) => view?.n === p.n && view?.reveal(p.votes as Record<string, string | null>, p.winners as string[]));

    // ---------------------------------------------------------------- results
    ctx.on("result", (p) => {
      view?.stop();
      view = null;
      const points = p.points as Record<string, number>;
      const titles = p.titles as Title[];
      const best = Math.max(0, ...Object.values(points));
      const top = best ? Object.keys(points).filter((id) => points[id] === best) : [];
      play("results.winner");
      clear(root);
      root.append(
        h("div", { class: "game-results" },
          verdict(top.length === 1 ? c.champion(name(top[0])) : top.length ? c.champions : c.nobodyWon, null, top.length ? "good" : "neutral"),
          pointsList(ctx, points),
          h("section", { class: "card lk-titles pop-in" },
            h("h3", { class: "points-title" }, c.titles),
            h("ul", { class: "lk-title-list" },
              titles.map((t) =>
                h("li", { class: "lk-title" },
                  h("span", { class: "lk-title-who" },
                    t.winners.length
                      ? t.winners.slice(0, 2).map((id) => {
                          const pl = ctx.player(id);
                          return pl ? avatarBadge(pl, "sm") : null;
                        })
                      : h("span", { class: "avatar avatar-sm avatar-empty" })),
                  h("span", { class: "lk-title-main" },
                    h("b", null, t.winners.length ? t.winners.map(name).join(" & ") : c.undecided),
                    h("span", { class: "muted" }, c.titleLine(t.text))))))),
          resultsFooter(ctx, points)
        )
      );
    });
  },

  bot(b) {
    b.on("prompt", (p) => {
      const candidates = p.candidates as string[];
      // Bots often agree, or there would never be a winner.
      const favorite = candidates[(p.text as string).length % candidates.length];
      b.later(1500 + Math.random() * 5000, () => b.toHost({ k: "vote", n: p.n, target: Math.random() < 0.5 ? favorite : pick(candidates) }));
    });
  },
};

export default likely;
