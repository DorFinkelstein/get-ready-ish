// Wire format between guests and the host. Star topology: guests only ever talk to the host.
import type { AvatarId } from "../ui/avatars";
import type { ChatMessage } from "../core/chat";
import type { Reaction } from "../core/reactions";
import type { SharedState } from "../core/session";
import type { Envelope } from "../games/bus";

export type RejectReason = "full";

/** Guest -> host */
export type ToHost =
  | { t: "hello"; pid: string; name: string; avatar: AvatarId }
  | { t: "ready"; ready: boolean }
  | { t: "ping" }
  | { t: "leave" }
  | { t: "chat"; text: string }
  | { t: "react"; r: Reaction }
  | { t: "game"; data: Envelope };

/** Host -> guest */
export type ToGuest =
  | { t: "state"; state: SharedState; now: number }
  | { t: "reject"; reason: RejectReason }
  | { t: "pong" }
  | { t: "closed" }
  | { t: "chat"; msg: ChatMessage; old?: boolean }
  | { t: "react"; r: Reaction; from: string }
  | { t: "game"; data: Envelope };

/** PeerJS ids live in one global namespace on the public broker, so prefix ours. */
export const hostPeerId = (code: string) => `get-ready-ish-v1-${code}`;

export const PING_EVERY_MS = 3000;
export const DROP_AFTER_MS = 12000;
export const CONNECT_TIMEOUT_MS = 12000;
export const MAX_PLAYERS = 8;
