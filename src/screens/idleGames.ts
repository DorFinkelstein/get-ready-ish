// The lobby's Idle Games window: pick a game and play it alone while you wait for the round.
import { h } from "../core/dom";
import { copy } from "../core/copy";
import { bestOf, saveBest } from "../core/bests";
import { GAMES } from "../games/registry";
import { newLife } from "../games/runtime";
import { SOLO, SOLO_IDS, type SoloId } from "../games/solo";
import { icon } from "../ui/icons";
import { openSheet } from "../ui/controls";
import { placeDock } from "../ui/dock";

/** Returns a function that closes the window. */
export function openIdleGames() {
  const c = copy.idle;
  const body = h("div");
  let life: ReturnType<typeof newLife> | null = null;
  const leaveGame = () => {
    life?.end();
    life = null;
  };
  const bestText = (id: SoloId) => {
    const best = bestOf(id);
    return best === undefined ? c.noBest : SOLO[id].format(best);
  };

  const sheet = openSheet(c.title, body, {
    className: "idle",
    onClose() {
      leaveGame();
      undock();
    },
  });
  const dockSlot = h("div", { class: "dock-slot" });
  sheet.dialog.querySelector(".sheet-title")!.after(dockSlot);
  const undock = placeDock(dockSlot, sheet.dialog);

  function menu(focus?: SoloId) {
    leaveGame();
    sheet.setTitle(c.title);
    delete sheet.dialog.dataset.game;
    sheet.dialog.classList.remove("is-playing");
    const picks = SOLO_IDS.map((id) => {
      const btn = h("button", { class: "idle-pick", type: "button", dataset: { game: id } },
        h("span", { class: "game-chip-icon" }, icon(GAMES[id].icon, "icon-game")),
        h("span", { class: "idle-pick-text" },
          h("span", { class: "idle-pick-name" }, GAMES[id].name),
          h("span", { class: "switch-hint" }, c.blurbs[id]),
          h("span", { class: "idle-pick-best" }, `${c.best}: ${bestText(id)}`))
      );
      btn.addEventListener("click", () => start(id));
      return btn;
    });
    body.replaceChildren(h("div", { class: "stack" }, h("p", { class: "muted" }, c.intro), h("div", { class: "idle-picks" }, picks)));
    if (focus) picks[SOLO_IDS.indexOf(focus)].focus();
  }

  function start(id: SoloId) {
    const game = SOLO[id];
    sheet.setTitle(GAMES[id].name);
    sheet.dialog.dataset.game = id;
    sheet.dialog.classList.add("is-playing");
    const back = h("button", { class: "btn btn-ghost btn-sm", type: "button" }, icon("back"), h("span", null, c.back));
    back.addEventListener("click", () => menu(id));
    const best = h("strong", null, bestText(id));
    // Holds the focus while you play: on a button, the space bar would press that instead.
    const root = h("div", { class: "idle-game", tabindex: "-1" });
    body.replaceChildren(
      h("div", { class: "idle-bar" }, back, h("span", { class: "idle-best", role: "status" }, `${c.best}: `, best)),
      root
    );
    life = newLife();
    game.play(life, {
      root,
      report(result) {
        const old = bestOf(id);
        const better = old === undefined ? result > 0 : "lowerIsBetter" in game ? result < old : result > old;
        if (!better) return false;
        saveBest(id, result);
        best.textContent = bestText(id);
        return true;
      },
    });
    sheet.dialog.scrollTop = 0;
    root.focus({ preventScroll: true });
  }

  menu();
  return sheet.close;
}
