// The lobby chat's messages on this device. The host numbers them and passes them on (session.ts); ui/chat.ts shows them.
import { Store } from "./store";
import type { AvatarId } from "../ui/avatars";

export interface ChatMessage {
  n: number; // counts up from 1 per lobby
  from: string;
  name: string; // kept with the message, for when they've left
  avatar: AvatarId;
  text: string;
}

export const CHAT_MAX_LENGTH = 200;
const KEEP = 100;
const BURST = 10; // messages per player...
const BURST_MS = 5000; // ...in this time

export const chat = new Store<{ messages: ChatMessage[]; read: number }>({ messages: [], read: 0 });

export const cleanChatText = (raw: unknown) =>
  typeof raw === "string" ? raw.replace(/\s+/g, " ").trim().slice(0, CHAT_MAX_LENGTH) : "";

/** `old`: said before you got here, so it doesn't count as unread. */
export function receiveChat(msg: ChatMessage, old = false) {
  const { messages, read } = chat.get();
  if (msg.n <= (messages.at(-1)?.n ?? 0)) return; // reconnecting sends the ones we already have again
  chat.set({ messages: [...messages, msg].slice(-KEEP), read: old ? msg.n : read });
}

export function markChatRead() {
  const { messages, read } = chat.get();
  const last = messages.at(-1)?.n ?? 0;
  if (last > read) chat.set({ messages, read: last });
}

export function clearChat() {
  sentAt.clear();
  if (chat.get().messages.length) chat.set({ messages: [], read: 0 });
}

const sentAt = new Map<string, number[]>();
/** Host only: false for someone flooding the chat. */
export function mayChat(id: string) {
  const now = Date.now();
  const recent = (sentAt.get(id) ?? []).filter((t) => now - t < BURST_MS);
  if (recent.length >= BURST) return false;
  sentAt.set(id, [...recent, now]);
  return true;
}
