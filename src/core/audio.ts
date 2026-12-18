// Sound hooks. No audio files exist yet (they'll be composed by hand), so play() is a
// no-op for any sound that isn't registered. Screens already call it at the right moments.
import { prefs } from "./prefs";

export type SoundId =
  | "ui.hover" | "ui.click" | "ui.error"
  | "lobby.join" | "lobby.leave"
  | "intro.ready" | "intro.tick" | "intro.go"
  | "flappy.flap" | "flappy.point" | "flappy.crash"
  | "clicker.click" | "clicker.finish"
  | "taboo.buzz" | "taboo.falseAlarm" | "taboo.guessed"
  | "results.reveal" | "results.winner";

const registry: Partial<Record<SoundId, string>> = {
  // e.g. "ui.click": new URL("../../audio/ui/click.mp3", import.meta.url).href,
};

const cache = new Map<SoundId, HTMLAudioElement>();

export function play(id: SoundId) {
  const src = registry[id];
  const { muted, volume } = prefs.get();
  if (!src || muted || volume <= 0) return;
  let base = cache.get(id);
  if (!base) {
    base = new Audio(src);
    cache.set(id, base);
  }
  const node = base.cloneNode() as HTMLAudioElement;
  node.volume = volume;
  node.play().catch(() => {});
}
