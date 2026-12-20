// Every sound the game can play. A file named after one of these (ui.click.wav) is picked up by name.
// Plain data: scripts/convert-sounds.mjs reads it too. When each one plays is listed in sounds/README.md.
export const SOUND_IDS = [
  "ui.hover", "ui.click", "ui.error",
  "lobby.join", "lobby.leave", "lobby.chat",
  "intro.ready", "intro.tick", "intro.go",
  "flappy.flap", "flappy.point", "flappy.crash",
  "clicker.click", "clicker.finish",
  "taboo.buzz", "taboo.falseAlarm", "taboo.guessed",
  "trex.jump", "trex.point", "trex.crash",
  "lines.turn", "lines.guessed",
  "results.reveal", "results.winner",
] as const;

export type SoundId = (typeof SOUND_IDS)[number];
