import { clear, h } from "../core/dom";
import { copy } from "../core/copy";
import { play } from "../core/audio";
import {
  leaveLobby, minPlayersNeeded, playableGames, session, startRound, type SessionState,
} from "../core/session";
import { icon } from "../ui/icons";
import { GAME_IDS, GAMES } from "../games/registry";
import { MAX_PLAYERS } from "../net/protocol";
import { devOptions } from "../core/devOptions";
import { addBot, removeBot } from "../bots";
import { addBotSeat, emptySeat, playerTile, wordmark } from "../ui/parts";
import { toast } from "../ui/controls";
import { mountChat } from "../ui/chat";
import { openQr } from "../ui/qr";
import { openHostSettings } from "./hostSettings";
import { openIdleGames } from "./idleGames";
import type { Screen } from "./types";

export function inviteLink(code: string) {
  return `${location.origin}${location.pathname}#join=${code}`;
}

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export const lobbyScreen: Screen = (root) => {
  const c = copy.lobby;
  const s0 = session.get();

  // --- code card ---
  const codeTiles = h(
    "div",
    { class: "code-tiles", "aria-label": `${c.code}: ${s0.code.split("").join(" ")}` },
    [...s0.code].map((ch, i) => h("span", { class: "code-tile", style: `--i:${i}`, "aria-hidden": "true" }, ch))
  );
  const copyBtn = h("button", { class: "btn btn-secondary btn-sm", type: "button" }, icon("copy"), h("span", null, c.copyCode));
  copyBtn.addEventListener("click", async () => {
    toast((await copyText(session.get().code)) ? c.copied : c.copyFailed);
  });
  const shareBtn = h("button", { class: "btn btn-secondary btn-sm", type: "button" }, icon("share"), h("span", null, c.shareLink));
  shareBtn.addEventListener("click", async () => {
    toast((await copyText(inviteLink(session.get().code))) ? c.linkCopied : c.copyFailed);
  });

  let closeQr: (() => void) | undefined;
  const qrBtn = h("button", { class: "btn btn-secondary btn-sm", type: "button" }, icon("qr"), h("span", null, c.showQr));
  qrBtn.addEventListener("click", () => (closeQr = openQr(inviteLink(session.get().code))));

  // --- host controls / guest note ---
  const settingsBtn = h("button", { class: "btn btn-secondary btn-block", type: "button" }, c.settings);
  settingsBtn.addEventListener("click", openHostSettings);
  let closeIdle: (() => void) | undefined;
  const idleBtn = h("button", { class: "btn btn-secondary btn-block", type: "button" }, c.idleGames);
  idleBtn.addEventListener("click", () => (closeIdle = openIdleGames()));
  const startBtn = h("button", { class: "btn btn-primary btn-lg btn-block", type: "button" }, c.start);
  startBtn.addEventListener("click", startRound);
  const startNote = h("p", { class: "hint center" });
  // Built once: taking a button off the page and back drops its focus, and a click that's halfway.
  const controls = h("div", { class: "lobby-controls" },
    s0.isHost
      ? [startBtn, startNote, settingsBtn, idleBtn]
      : [h("p", { class: "waiting-note" }, h("span", { class: "dots", "aria-hidden": "true" }, h("i"), h("i"), h("i")), c.waitingHost), idleBtn]);

  const statusLine = h("p", { class: "status-line", role: "status", "aria-live": "polite" });
  const countLabel = h("span", { class: "card-count" });
  const list = h("ul", { class: "player-grid" });

  const leaveBtn = h("button", { class: "btn btn-ghost btn-sm", type: "button" }, icon("back"), h("span", null, c.leave));
  leaveBtn.addEventListener("click", leaveLobby);

  root.append(
    h("div", { class: "lobby" },
      h("header", { class: "topbar" }, leaveBtn, wordmark("sm")),
      h("div", { class: "lobby-grid" },
        h("section", { class: "card code-card pop-in" },
          h("span", { class: "label" }, c.code),
          codeTiles,
          h("div", { class: "btn-row" }, qrBtn, copyBtn, shareBtn)
        ),
        h("section", { class: "card players-card pop-in", style: "--delay:60ms" },
          h("div", { class: "card-head" }, h("h2", { class: "card-title" }, "Players"), countLabel),
          list,
          statusLine
        ),
        controls
      )
    )
  );

  const seen = new Set<string>();
  let first = true;

  function render(s: SessionState) {
    // players
    const botControls = s.isHost && devOptions.get();
    const adding = !!document.activeElement?.closest(".bot-seat");
    clear(list);
    const gone = [...seen].filter((id) => !s.players.some((p) => p.id === id));
    gone.forEach((id) => seen.delete(id)); // so coming back counts as joining again
    if (gone.length) play("lobby.leave");
    s.players.forEach((p, i) => {
      const tile = playerTile(p, s.selfId, i, s.isHost ? () => removeBot(p.id) : undefined);
      if (!seen.has(p.id)) {
        tile.classList.add(first ? "pop-in" : "bounce-in");
        if (!first) play("lobby.join");
        seen.add(p.id);
      }
      list.append(tile);
    });
    const seats = Math.min(MAX_PLAYERS, Math.max(4, s.players.length + 1)) - s.players.length;
    for (let i = 0; i < seats; i++) {
      const at = s.players.length + i;
      list.append(botControls && !i ? addBotSeat(at, addBot) : emptySeat(at));
    }
    if (adding) list.querySelector<HTMLElement>(".bot-seat button")?.focus({ preventScroll: true }); // for adding the next one
    countLabel.textContent = c.players(s.players.length);

    // status
    const e = s.event;
    statusLine.textContent =
      e?.kind === "joined" ? c.status.joined(e.name)
      : e?.kind === "left" ? c.status.left(e.name)
      : e?.kind === "skipped" ? c.status.skipped(e.name, e.games.map((id) => GAMES[id].name))
      : e?.kind === "roundDone" ? c.status.roundDone
      : s.isHost ? c.status.hostEmpty : "";

    // controls
    if (s.isHost) {
      const playable = playableGames(s).length > 0;
      const need = minPlayersNeeded(s);
      startBtn.disabled = !playable;
      // Games that are on but locked until more people join: they get skipped, so say so.
      const locked = GAME_IDS.filter((id) => s.settings.enabled[id] && GAMES[id].minPlayers > s.players.length).map((id) => GAMES[id]);
      startNote.textContent =
        !Number.isFinite(need) ? c.noGames
        : !playable ? c.needMore(need - s.players.length)
        : locked.length ? c.needMoreFor(locked.map((g) => g.name), Math.max(...locked.map((g) => g.minPlayers)) - s.players.length)
        : "";
    }
    first = false;
  }

  render(s0);
  const unmountChat = mountChat();
  const unsub = session.subscribe((s) => s.phase === "lobby" && render(s));
  const unsubDev = devOptions.subscribe(() => session.get().phase === "lobby" && render(session.get()));
  return () => {
    unsub();
    unsubDev();
    unmountChat();
    closeIdle?.(); // the round is starting
    closeQr?.();
  };
};
