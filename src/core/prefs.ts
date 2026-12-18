// Things that persist on this device: your profile, volume, motion preference.
import { Store } from "./store";
import type { AvatarId } from "../ui/avatars";

const KEY = "gri.prefs.v1";

export type MotionPref = "system" | "full" | "reduced";

export interface Prefs {
  name: string;
  avatar: AvatarId;
  volume: number; // 0..1
  muted: boolean;
  motion: MotionPref;
}

const defaults: Prefs = { name: "", avatar: "lamp", volume: 0.7, muted: false, motion: "system" };

function load(): Prefs {
  try {
    return { ...defaults, ...JSON.parse(localStorage.getItem(KEY) || "{}") };
  } catch {
    return { ...defaults };
  }
}

export const prefs = new Store<Prefs>(load());

prefs.subscribe((p) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    /* private mode: fine, just don't persist */
  }
  applyMotion(p.motion);
});

export function applyMotion(motion: MotionPref) {
  if (motion === "system") delete document.documentElement.dataset.motion;
  else document.documentElement.dataset.motion = motion;
}

export function setPref<K extends keyof Prefs>(key: K, value: Prefs[K]) {
  prefs.update((p) => ({ ...p, [key]: value }));
}
