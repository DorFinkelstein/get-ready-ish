// Quick reactions: faces that float up on everybody's screen. session.ts passes them on, ui/reactions.ts shows them.
export const REACTIONS = ["laugh", "wow", "love", "tomato"] as const;
export type Reaction = (typeof REACTIONS)[number];
export const isReaction = (x: unknown): x is Reaction => REACTIONS.includes(x as Reaction);

type Listener = (r: Reaction, from: string) => void;
const listeners = new Set<Listener>();

export function onReaction(fn: Listener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
export function receiveReaction(r: Reaction, from: string) {
  for (const fn of [...listeners]) fn(r, from);
}
