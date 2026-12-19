// Plays the sounds in src/assets/sounds, made from the WAVs in sounds/ by `npm run sounds`.
// A sound with no file yet is silent, so screens can call play() before it exists.
// Web Audio rather than <audio>: no delay on rapid clicks, and iPhones ignore <audio> volume.
import { prefs } from "./prefs";
import type { SoundId } from "./soundIds";

export type { SoundId };

const LATE_MS = 250; // a sound that can't start by now is worse than none

const files = import.meta.glob<string>("../assets/sounds/*.ogg", { eager: true, query: "?url", import: "default" });
const urls = new Map(Object.entries(files).map(([path, url]) => [path.split("/").pop()!.slice(0, -4).toLowerCase(), url]));

const bytes = new Map([...urls].map(([name, url]) => [name, fetch(url).then((r) => r.arrayBuffer()).catch(() => null)]));
const buffers = new Map<string, Promise<AudioBuffer | null>>();
let ctx: AudioContext | null = null;
let out: GainNode | null = null;
const latest = new Map<string, { source: AudioBufferSourceNode; gain: GainNode }>(); // per sound played with `restart`

/** Browsers only allow sound after a tap or key press, and phones pause it again in the background. */
function wake() {
  if (!urls.size) return;
  if (!ctx) {
    const made = (ctx = new AudioContext({ latencyHint: "interactive" }));
    out = made.createGain();
    out.connect(made.destination);
    for (const [name, data] of bytes) {
      buffers.set(name, data.then((d) => d && made.decodeAudioData(d)).catch(() => {
        console.warn(`Couldn't play ${name}.ogg in this browser`);
        return null;
      }));
    }
  }
  if (ctx.state !== "running") ctx.resume().catch(() => {});
}
for (const event of ["pointerdown", "pointerup", "keydown"]) window.addEventListener(event, wake, { capture: true, passive: true });

/** `restart` cuts off this same sound if it is still playing, instead of playing both at once. */
export function play(id: SoundId, { restart = false } = {}) {
  const name = id.toLowerCase();
  const { muted, volume } = prefs.get();
  if (!urls.has(name) || muted || volume <= 0) return;
  wake();
  const asked = performance.now();
  void Promise.all([buffers.get(name), ctx!.state === "running" ? null : ctx!.resume()]).then(([buffer]) => {
    if (!buffer || performance.now() - asked > LATE_MS) return;
    out!.gain.value = volume;
    const source = ctx!.createBufferSource();
    source.buffer = buffer;
    if (restart) {
      const old = latest.get(name);
      if (old) {
        old.gain.gain.setTargetAtTime(0, ctx!.currentTime, 0.004); // a hard stop would click
        old.source.stop(ctx!.currentTime + 0.03);
      }
      const gain = ctx!.createGain();
      source.connect(gain).connect(out!);
      latest.set(name, { source, gain });
    } else source.connect(out!);
    source.start();
  }).catch(() => {});
}
