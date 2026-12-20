import "@fontsource/lilita-one/latin-400.css";
import "@fontsource-variable/figtree/wght.css";
import "./styles/tokens.css";
import "./styles/base.css";
import "./styles/components.css";
import "./styles/screens.css";
import "./styles/games.css";

import { h, motionReduced } from "./core/dom";
import { copy } from "./core/copy";
import { applyMotion, prefs } from "./core/prefs";
import { normalizeCode, session, setInviteCode, type Phase } from "./core/session";
import { keepScreenOn } from "./core/wakeLock";
import { GAMES } from "./games/registry";
import { mountBackground } from "./ui/background";
import { mountDock } from "./ui/dock";
import { mountFrozenScreen } from "./ui/frozen";
import { toast } from "./ui/controls";
import { disableRightClick } from "./ui/noRightClick";
import { mountSettingsButton } from "./ui/settingsPanel";
import { mountPreviewToolbar } from "./preview/toolbar";
import { jumpTo } from "./preview/jump";

import { homeScreen } from "./screens/home";
import { lobbyScreen } from "./screens/lobby";
import { waitingScreen } from "./screens/waiting";
import { introScreen } from "./screens/intro";
import { stageScreen } from "./screens/stage";
import { resultsScreen } from "./screens/results";
import { lostScreen } from "./screens/lost";
import type { Screen } from "./screens/types";

const SCREENS: Record<Phase, Screen> = {
  home: homeScreen,
  lobby: lobbyScreen,
  waiting: waitingScreen,
  intro: introScreen,
  playing: stageScreen,
  results: resultsScreen,
  lost: lostScreen,
};

applyMotion(prefs.get().motion);
disableRightClick();
mountBackground();
keepScreenOn();
mountSettingsButton();
mountPreviewToolbar();
mountDock();
mountFrozenScreen();

// Invite links look like  …/#join=ABC123
const invite = /join=([A-Za-z0-9]+)/.exec(location.hash)?.[1];
if (invite) {
  setInviteCode(normalizeCode(invite));
  history.replaceState(null, "", location.pathname + location.search);
}

// Reloaded mid-lobby as a guest? Pre-fill that code so rejoining is one tap.
if (!invite) {
  try {
    const last = JSON.parse(sessionStorage.getItem("gri.lastLobby") || "null");
    if (last?.role === "guest" && last.code) setInviteCode(last.code);
  } catch { /* ignore */ }
}

const jump = import.meta.env.DEV && /preview=([\w-]+)/.exec(location.hash)?.[1];
if (jump) {
  if (!prefs.get().name) prefs.update((p) => ({ ...p, name: "You" }));
  jumpTo(jump);
}

const app = document.getElementById("app")!;
let current: { el: HTMLElement; cleanup?: void | (() => void) } | null = null;
// Intro screens are keyed by game, so the next game's intro remounts (also when one gets skipped).
let currentKey = "";

function show(phase: Phase) {
  const s = session.get();
  const key = phase === "intro" ? `intro-${s.round?.index}-${s.round?.gameIds[s.round.index]}` : phase;
  if (key === currentKey) return;
  currentKey = key;

  const old = current;
  if (old) {
    old.cleanup?.();
    old.el.classList.add("screen-out");
    old.el.setAttribute("inert", "");
    window.setTimeout(() => old.el.remove(), motionReduced() ? 0 : 160);
  }
  const el = h("main", { class: "screen", dataset: { phase } });
  const cleanup = SCREENS[phase](el);
  app.append(el);
  current = { el, cleanup };
  window.scrollTo({ top: 0 });
}

show(session.get().phase);
session.subscribe((s) => show(s.phase));

// Someone else took over as host (or you did): say so, wherever you are.
let hosted = { code: "", host: "" };
session.subscribe((s) => {
  if (s.phase === "home") hosted = { code: "", host: "" };
  const host = s.players.find((p) => p.isHost);
  if (s.phase === "home" || s.phase === "lost" || !host) return;
  if (hosted.code === s.code && hosted.host !== host.id) toast(s.isHost ? copy.lost.youHost : copy.lost.newHost(host.name));
  hosted = { code: s.code, host: host.id };
});

// Games skipped because someone left: say why the line-up changed. Guests get a fresh copy of the
// event with every snapshot, so compare contents. (The lobby shows it in its own status line.)
let lastSkip = "";
session.subscribe(({ event, phase }) => {
  const key = event?.kind === "skipped" ? JSON.stringify(event) : "";
  if (key === lastSkip) return;
  lastSkip = key;
  if (event?.kind === "skipped" && phase !== "lobby") {
    toast(copy.lobby.status.skipped(event.name, event.games.map((id) => GAMES[id].name)));
  }
});
