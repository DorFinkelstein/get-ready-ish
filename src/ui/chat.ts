// The chat: a button that opens into a small window in the bottom right corner. It isn't modal, so the screen
// stays usable beside it. Where the button goes: ui/dock.ts.
import { clear, h, replay } from "../core/dom";
import { copy } from "../core/copy";
import { play } from "../core/audio";
import { chat, CHAT_MAX_LENGTH, markChatRead, type ChatMessage } from "../core/chat";
import { sendChat, session } from "../core/session";
import { avatarBadge } from "./parts";
import { icon } from "./icons";

const NEAR_END = 60; // px from the bottom that still counts as following along

export function createChat() {
  const c = copy.chat;

  const badge = h("span", { class: "chat-badge", "aria-hidden": "true", hidden: true });
  const openBtn = h("button", { class: "btn btn-secondary dock-btn", type: "button", "aria-expanded": "false" },
    icon("chat"), h("span", { class: "dock-label" }, c.title), badge);

  const log = h("ul", { class: "chat-log", role: "log", "aria-label": c.title, tabindex: "0" });
  const empty = h("p", { class: "chat-empty muted" }, c.empty);
  const input = h("input", {
    class: "input", type: "text", maxlength: String(CHAT_MAX_LENGTH), placeholder: c.placeholder, "aria-label": c.placeholder,
    autocomplete: "off", enterkeyhint: "send", dir: "auto",
  });
  const sendBtn = h("button", { class: "btn btn-primary chat-send", type: "submit", "aria-label": c.send, title: c.send }, icon("send"));
  const form = h("form", { class: "chat-form" }, input, sendBtn);
  const closeBtn = h("button", { class: "icon-btn chat-close", type: "button", "aria-label": c.close }, icon("close"));
  const panel = h("section", { class: "chat-panel", "aria-label": c.title, hidden: true },
    h("h2", { class: "card-title chat-title" }, c.title), closeBtn, h("div", { class: "chat-main" }, empty, log), form);

  // ---------- fitting beside an on-screen keyboard ----------
  // Phones lay a keyboard over the page without telling CSS, so follow the part that's really visible.
  const view = window.visualViewport;
  function fit() {
    const zoomed = !view || view.scale > 1.01;
    const height = zoomed ? window.innerHeight : view.height;
    panel.style.setProperty("--view-height", `${height}px`);
    panel.style.setProperty("--view-bottom", `${zoomed ? height : view.offsetTop + height}px`);
    panel.classList.toggle("is-tight", height < 300);
  }

  // ---------- messages ----------
  let following = true; // reading the newest, rather than scrolled up to older ones
  const toEnd = () => (log.scrollTop = log.scrollHeight);
  log.addEventListener("scroll", () => (following = log.scrollHeight - log.scrollTop - log.clientHeight < NEAR_END));
  new ResizeObserver(() => following && toEnd()).observe(log); // a keyboard came up
  let shown: ChatMessage[] = [];

  function row(m: ChatMessage, before?: ChatMessage) {
    const mine = m.from === session.get().selfId;
    const more = before?.from === m.from; // same person again: no need to repeat who
    return h("li", { class: `chat-row${mine ? " is-mine" : ""}${more ? " is-more" : ""}` },
      mine || more ? null : avatarBadge(m, "sm"),
      mine || more ? null : h("span", { class: "chat-name", dir: "auto" }, m.name),
      h("span", { class: "chat-bubble", dir: "auto" }, m.text));
  }

  function render() {
    const { messages, read } = chat.get();
    const last = shown.at(-1)?.n ?? 0;
    const fresh = messages.filter((m) => m.n > last);
    const self = session.get().selfId;
    if (messages[0]?.n !== shown[0]?.n) {
      // The first time, or the oldest ones were dropped: start over, staying where the reader is.
      const fromEnd = log.scrollHeight - log.scrollTop;
      const follow = following;
      clear(log);
      messages.forEach((m, i) => log.append(row(m, messages[i - 1])));
      if (follow) toEnd();
      else log.scrollTop = log.scrollHeight - fromEnd;
    } else if (fresh.length) {
      const follow = following || fresh.some((m) => m.from === self);
      let before = shown.at(-1);
      for (const m of fresh) {
        log.append(row(m, before));
        before = m;
      }
      if (follow) toEnd();
    }
    shown = messages;
    empty.hidden = messages.length > 0;

    if (!panel.hidden) return markChatRead();
    const unread = messages.filter((m) => m.n > read && m.from !== self).length;
    badge.hidden = !unread;
    badge.textContent = unread > 9 ? "9+" : String(unread);
    openBtn.setAttribute("aria-label", c.open(unread));
  }

  // ---------- opening and closing ----------
  let cameFrom: Element | null = null;
  function open() {
    cameFrom = document.activeElement;
    panel.hidden = false;
    openBtn.setAttribute("aria-expanded", "true");
    fit();
    render();
    toEnd();
    // On a phone this would throw the keyboard over the messages you came to read.
    if (window.matchMedia("(hover: hover) and (pointer: fine)").matches) input.focus({ preventScroll: true });
    else closeBtn.focus({ preventScroll: true });
  }
  function close() {
    if (panel.hidden) return;
    const focused = panel.contains(document.activeElement);
    panel.hidden = true;
    openBtn.setAttribute("aria-expanded", "false");
    render();
    if (!focused) return;
    // Back to the game, if that's where you were.
    const back = cameFrom instanceof HTMLElement && cameFrom.isConnected && cameFrom !== document.body ? cameFrom : openBtn;
    back.focus({ preventScroll: true });
  }
  openBtn.addEventListener("click", () => (panel.hidden ? open() : close()));
  closeBtn.addEventListener("click", close);
  panel.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    e.preventDefault(); // it would close the window around it as well
    close();
  });

  sendBtn.addEventListener("pointerdown", (e) => e.preventDefault()); // keeps the keyboard up
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    sendChat(input.value);
    input.value = "";
  });

  render();
  view?.addEventListener("resize", fit);
  view?.addEventListener("scroll", fit);

  let newest = 0;
  chat.subscribe(({ messages, read }) => {
    render();
    const m = messages.at(-1);
    if (!m) newest = 0; // left the lobby
    if (!m || m.n <= newest) return;
    newest = m.n;
    if (m.from === session.get().selfId || (panel.hidden && m.n <= read)) return; // mine, or from before I got here
    play("lobby.chat");
    if (panel.hidden) replay(badge, "bounce");
  });

  return { button: openBtn, panel, close };
}
