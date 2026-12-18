// Shared pieces used across screens.
import { h } from "../core/dom";
import { copy } from "../core/copy";
import { avatarSvg } from "./avatars";
import { icon } from "./icons";
import type { Player } from "../core/session";

/** "GET READY" + a small tilted amber "-ish" tacked on like an afterthought. */
export function wordmark(size: "lg" | "sm" = "lg") {
  const letters = (word: string, offset: number) =>
    [...word].map((ch, i) => h("span", { class: "wm-letter", style: `--i:${offset + i}` }, ch));
  return h(
    size === "lg" ? "h1" : "div",
    { class: `wordmark wordmark-${size}`, "aria-label": copy.appName },
    h("span", { class: "wm-line", "aria-hidden": "true" },
      h("span", { class: "wm-word" }, letters("Get", 0)),
      h("span", { class: "wm-word" }, letters("Ready", 3)),
      h("span", { class: "wm-ish" }, "-ish")
    )
  );
}

export function avatarBadge(p: Pick<Player, "avatar">, size: "sm" | "md" | "lg" = "md") {
  return h("span", { class: `avatar avatar-${size}` }, avatarSvg(p.avatar));
}

export function playerTile(p: Player, selfId: string, index = 0) {
  const isMe = p.id === selfId;
  return h(
    "li",
    { class: `player-tile${isMe ? " is-me" : ""}`, style: `--i:${index}`, dataset: { id: p.id } },
    avatarBadge(p, "md"),
    p.isHost ? h("span", { class: "crown", title: copy.lobby.host }, icon("crown")) : null,
    h("span", { class: "player-name" }, p.name),
    isMe ? h("span", { class: "player-tag" }, copy.lobby.you) : null
  );
}

export function emptySeat(index = 0) {
  return h("li", { class: "player-tile is-empty", style: `--i:${index}` },
    h("span", { class: "avatar avatar-md avatar-empty" }),
    h("span", { class: "player-name" }, copy.lobby.emptySeat)
  );
}
