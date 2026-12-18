// The in-game message inbox. Everything a mini-game sends or receives passes through here,
// whether it came over the network or from this same device (host, bots).
//
// Messages are buffered, and listeners get the backlog replayed first, so a message that
// arrives before the game screen has mounted (network races) is never lost.

export interface Payload {
  k: string;
  [field: string]: unknown;
}

export interface Envelope {
  /** Game instance key: one per mini-game played. */
  g: string;
  /** Player id of the sender. */
  from: string;
  /** "host", a player id, or undefined for a broadcast to everyone. */
  to?: string;
  p: Payload;
}

type Listener = (e: Envelope) => void;

let inbox: Envelope[] = [];
const listeners = new Set<Listener>();

export function post(e: Envelope) {
  inbox.push(e);
  if (inbox.length > 600) inbox = inbox.slice(-400);
  for (const fn of [...listeners]) fn(e);
}

/** Subscribe; the backlog is replayed synchronously first. */
export function listen(fn: Listener): () => void {
  for (const e of inbox.slice()) fn(e);
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Forget everything not belonging to game `key` (called when a new mini-game starts). */
export function pruneInbox(key: string) {
  inbox = inbox.filter((e) => e.g === key);
}
