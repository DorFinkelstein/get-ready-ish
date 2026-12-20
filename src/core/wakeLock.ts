// Keeps the screen on while you're in a lobby or a game. A phone that falls asleep stops talking to the
// others and gets dropped, and if it's the host's phone, that interrupts the game for everyone.
import { session } from "./session";

let lock: WakeLockSentinel | null = null;
let asking = false;

const wanted = () => {
  const { phase } = session.get();
  return phase !== "home" && phase !== "lost" && document.visibilityState === "visible";
};

async function sync() {
  if (!("wakeLock" in navigator) || asking) return;
  if (!wanted()) {
    lock?.release().catch(() => {});
    lock = null;
    return;
  }
  if (lock && !lock.released) return;
  asking = true;
  try {
    lock = await navigator.wakeLock.request("screen");
  } catch {
    lock = null; // low battery, or the browser wants a tap first: the next one tries again
  }
  asking = false;
  if (lock && !wanted()) void sync();
}

export function keepScreenOn() {
  session.subscribe((s, prev) => s.phase !== prev.phase && void sync());
  document.addEventListener("visibilitychange", () => void sync()); // browsers let go when you switch apps
  document.addEventListener("pointerup", () => void sync());
}
