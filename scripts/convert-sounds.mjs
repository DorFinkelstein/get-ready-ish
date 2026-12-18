#!/usr/bin/env node
// Turns the WAVs in sounds/ into small OGGs in src/assets/sounds/, where the game picks them up by name.
// Always redoes every WAV: a replaced file can carry an older date than its OGG, so dates can't be trusted.
// The same WAV always gives the same bytes, so Git only sees real changes. Needs ffmpeg.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { SOUND_IDS } from "../src/core/soundIds.ts";

const QUALITY = "5"; // Vorbis 0-10; 5 is about 160 kbit/s in stereo
const root = fileURLToPath(new URL("..", import.meta.url));
const from = join(root, "sounds");
const to = join(root, "src/assets/sounds");
const kb = (path) => `${(statSync(path).size / 1024).toFixed(1)} KB`;

const wavs = readdirSync(from).filter((f) => /\.wav$/i.test(f));
if (!wavs.length) console.log("No WAV files in sounds/ yet.");
mkdirSync(to, { recursive: true });

let failed = false;
for (const file of wavs) {
  const name = file.slice(0, -4).trim();
  const id = SOUND_IDS.find((s) => s.toLowerCase() === name.toLowerCase());
  if (!id) {
    console.warn(`skipped  ${file}: no sound is called "${name}". The names are in sounds/README.md.`);
    failed = true;
    continue;
  }
  const source = join(from, file);
  const target = join(to, `${id}.ogg`);
  const run = spawnSync("ffmpeg", ["-y", "-v", "error", "-i", source, "-vn", "-map_metadata", "-1", "-fflags", "+bitexact", "-flags:a", "+bitexact", "-c:a", "libvorbis", "-q:a", QUALITY, target], { encoding: "utf8" });
  if (run.error?.code === "ENOENT") {
    console.error("ffmpeg isn't installed. On Windows: winget install Gyan.FFmpeg, then open a new terminal.");
    process.exit(1);
  }
  if (run.status !== 0) {
    console.error(`failed   ${file}: ${run.stderr.trim()}`);
    failed = true;
    continue;
  }
  console.log(`done     ${id}: ${kb(source)} -> ${kb(target)}`);
}

const missing = SOUND_IDS.filter((id) => !existsSync(join(to, `${id}.ogg`)));
console.log(`\n${SOUND_IDS.length - missing.length} of ${SOUND_IDS.length} sounds are in.${missing.length ? ` Missing: ${missing.join(", ")}` : ""}`);
process.exitCode = failed ? 1 : 0;
