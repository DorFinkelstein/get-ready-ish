import { h, replay } from "../core/dom";
import { copy } from "../core/copy";
import { prefs, setPref } from "../core/prefs";
import { play } from "../core/audio";
import { hostLobby, joinLobby, normalizeCode, session, type SessionState } from "../core/session";
import { AVATAR_IDS, AVATAR_NAMES, avatarSvg } from "../ui/avatars";
import { wordmark } from "../ui/parts";
import type { Screen } from "./types";

export const homeScreen: Screen = (root) => {
  const c = copy.home;
  const p = prefs.get();
  const invite = session.get().inviteCode;

  const nameInput = h("input", {
    id: "name", class: "input", type: "text", maxLength: 16, autocomplete: "off",
    placeholder: c.namePlaceholder, value: p.name, spellcheck: false,
  });
  nameInput.addEventListener("input", () => setPref("name", nameInput.value.trim()));

  const codeInput = h("input", {
    id: "code", class: "input input-code", type: "text", maxLength: 6, autocomplete: "off",
    placeholder: c.codePlaceholder, value: invite ?? "", spellcheck: false, autocapitalize: "characters",
    "aria-label": c.codeLabel,
  });
  codeInput.addEventListener("input", () => (codeInput.value = normalizeCode(codeInput.value)));

  const hint = h("p", { class: "form-error", role: "alert" });
  const fail = (msg: string, field: HTMLElement) => {
    hint.textContent = msg;
    replay(hint, "shake");
    play("ui.error");
    field.focus();
  };

  // Avatar picker: a radio group of 8 objects.
  const picker = h(
    "div",
    { class: "avatar-picker", role: "radiogroup", "aria-label": c.avatarLabel },
    AVATAR_IDS.map((id, i) => {
      const input = h("input", { type: "radio", name: "avatar", value: id, checked: p.avatar === id, class: "avatar-input", "aria-label": AVATAR_NAMES[id] });
      const art = h("span", { class: "avatar-choice", style: `--i:${i}` }, avatarSvg(id));
      input.addEventListener("change", () => {
        setPref("avatar", id);
        replay(art, "bounce");
      });
      return h("label", { class: "avatar-option", title: AVATAR_NAMES[id] }, input, art);
    })
  );

  const validName = () => {
    if (nameInput.value.trim()) return true;
    fail(c.errNoName, nameInput);
    return false;
  };

  const hostBtn = h("button", { class: "btn btn-primary btn-lg btn-block", type: "button" }, c.host);
  hostBtn.addEventListener("click", () => validName() && hostLobby());

  const joinBtn = h("button", { class: invite ? "btn btn-primary" : "btn btn-secondary", type: "submit" }, c.join);
  const joinForm = h(
    "form",
    { class: "join-row", novalidate: true },
    codeInput,
    joinBtn
  );
  joinForm.addEventListener("submit", (e) => {
    e.preventDefault();
    if (!validName()) return;
    const code = normalizeCode(codeInput.value);
    if (code.length < 4) return fail(c.errBadCode, codeInput);
    joinLobby(code);
  });

  // Invited to a lobby that isn't there any more: don't leave them stuck with it.
  const hostInstead = h("div", { class: "stack-sm", hidden: true });

  const card = h(
    "section",
    { class: "card home-card pop-in" },
    invite ? h("p", { class: "invite-note" }, c.joiningFromLink(invite)) : null,
    h("h2", { class: "card-title" }, c.whoAreYou),
    h("div", { class: "field" }, h("label", { class: "label", for: "name" }, c.nameLabel), nameInput),
    h("div", { class: "field" }, h("span", { class: "label" }, c.avatarLabel), picker),
    hint,
    invite ? null : hostBtn,
    invite ? null : h("div", { class: "divider" }, h("span", null, c.orJoin)),
    joinForm,
    hostInstead
  );

  root.append(
    h("div", { class: "home" },
      h("header", { class: "home-head" },
        wordmark("lg"),
        h("p", { class: "tagline" }, copy.tagline),
        h("div", { class: "lineup", "aria-hidden": "true" },
          AVATAR_IDS.map((id, i) => h("span", { class: "lineup-item", style: `--i:${i}` }, avatarSvg(id))))
      ),
      card
    )
  );

  (invite || !p.name ? nameInput : null)?.focus({ preventScroll: true });

  // Reflect an in-flight host/join attempt and any network error from the session.
  let lastError: string | null = null;
  const sync = (s: SessionState) => {
    hostBtn.disabled = joinBtn.disabled = !!s.busy;
    hostBtn.textContent = s.busy === "host" ? c.hosting : c.host;
    joinBtn.textContent = s.busy === "join" ? c.joining : c.join;
    root.querySelector(".home-card")?.setAttribute("aria-busy", String(!!s.busy));
    if (s.error && invite && hostInstead.hidden) {
      hostInstead.append(h("div", { class: "divider" }, h("span", null, c.orHost)), hostBtn);
      hostInstead.hidden = false;
    }
    if (s.error && s.error !== lastError) {
      hint.textContent = s.error;
      replay(hint, "shake");
      play("ui.error");
    }
    lastError = s.error;
  };
  sync(session.get());
  return session.subscribe((s) => s.phase === "home" && sync(s));
};
