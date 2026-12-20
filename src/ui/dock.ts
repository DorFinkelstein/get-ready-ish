// The chat and reactions buttons, on every screen while you're in a lobby. Normally in the bottom right corner.
// During a game that's where thumbs tap, so there they sit next to the scores instead (placeDock).
import { h } from "../core/dom";
import { copy } from "../core/copy";
import { session, type Phase } from "../core/session";
import { createChat } from "./chat";
import { createReactions } from "./reactions";
import { icon } from "./icons";

const FACES_OPEN_MS = 5000; // they fold away again when you don't use them

interface Place {
  slot: HTMLElement; // the buttons go in here
  layer: HTMLElement; // and what they open in here: <body>, or a dialog, which blocks everything outside of it
}
const places: Place[] = [];
let idleScreens = 0;
let sync = () => {};

/** Puts the buttons in `slot` until the returned function is called. */
export function placeDock(slot: HTMLElement, layer: HTMLElement = document.body): () => void {
  const place = { slot, layer };
  places.push(place);
  sync();
  return () => {
    places.splice(places.indexOf(place), 1);
    sync();
  };
}

/** Nothing to play right now (results, or watching the others): all the faces are out, until the returned function is called. */
export function showReactions(): () => void {
  idleScreens++;
  sync();
  let done = false;
  return () => {
    if (done) return;
    done = true;
    idleScreens--;
    sync();
  };
}

export function mountDock() {
  const c = copy.reactions;
  let facesOpen = false;
  let folding = 0;
  const setFaces = (open: boolean) => {
    facesOpen = open;
    window.clearTimeout(folding);
    if (open) folding = window.setTimeout(() => setFaces(false), FACES_OPEN_MS);
    sync();
  };
  const chat = createChat();
  const { bar, air } = createReactions(() => facesOpen && setFaces(true));
  const facesBtn = h("button", { class: "btn btn-secondary dock-btn", type: "button", "aria-label": c.title, title: c.title }, icon("laugh"));
  facesBtn.addEventListener("click", () => setFaces(!facesOpen));
  const dock = h("div", { class: "dock" }, bar, facesBtn, chat.button);
  // Pressing these leaves the focus with the game, or else the space bar would press them again.
  dock.addEventListener("pointerdown", (e) => e.preventDefault());

  let phase: Phase | null = null;
  sync = () => {
    const now = session.get().phase;
    if (now !== phase) {
      if (now === "playing" || now === "home" || now === "lost") chat.close(); // what you typed stays
      facesOpen = false;
      phase = now;
    }
    const place = places.at(-1);
    const layer = place?.layer ?? document.body;
    const faces = idleScreens > 0 && layer === document.body;
    const inline = !!place && !faces;
    const home = inline ? place.slot : document.body;
    if (dock.parentElement !== home) home.append(dock);
    if (air.parentElement !== layer) layer.append(chat.panel, air);

    dock.hidden = air.hidden = now === "home" || now === "lost";
    dock.classList.toggle("is-inline", inline);
    dock.classList.toggle("has-label", !inline && now === "lobby");
    bar.hidden = !faces && !facesOpen;
    bar.classList.toggle("is-popover", !faces);
    facesBtn.hidden = faces;
    facesBtn.setAttribute("aria-expanded", String(facesOpen));
    air.classList.toggle("is-quiet", inline);
    chat.panel.classList.toggle("is-small", inline && now === "playing");
    document.body.classList.toggle("has-dock", !dock.hidden && !inline);
  };
  sync();
  session.subscribe((s) => s.phase !== phase && sync());
}
