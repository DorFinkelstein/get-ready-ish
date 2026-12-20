# Get Ready-ish

Serverless P2P party game for friends and family on the same sofa, each on their own device.
Remake of the owner's older game, [Broken Reception](https://github.com/DorFinkelstein/broken-reception).
Players include middle-aged people who rarely play games, so keep everything obvious and forgiving.

TypeScript + Vite, no UI framework, static hosting. PeerJS for networking.

## Commands

- `npm run dev`: dev server on http://localhost:5173
- `npm run typecheck`, `npm run build` (typechecks too). There is no test suite.
- `npm run sounds`: converts the WAVs in `sounds/` (needs ffmpeg)
- `npm run contrast`: run after changing colors in `tokens.css`

Every push to `main` goes live at https://dorfinkelstein.github.io/get-ready-ish/ (`.github/workflows/pages.yml`).
Pushing in the middle of someone's game is safe, but players with different versions may not work together until they reload.

## Trying things out

- With Developer options on, the host's first empty seat in the lobby is "Add a bot", and bots get a ✕. Switching it off
  hides both and removes the bots. Everyone else never sees a way to add one.
- Dev tools panel (bottom left) shows in a lobby you host while Settings > Advanced > Developer options is
  on (`core/devOptions.ts`): on by default with `npm run dev`, off in builds and on GitHub Pages. Anyone can switch it on
  there, but it isn't saved, so every page load goes back to the default.
  "Freeze everyone" in the panel stops the game on every device until the host unfreezes it.
- `http://localhost:5173/?x#preview=play-aim` (or `play-imposter`, `play-dumbgpt`, `play-words`, `play-flappy`, `play-clicker`, `play-taboo`, `play-trex`, `play-lines`, `play-likely`) plays one game
  against 4 bots. `#preview=lobby|intro|playing|results|lost` jumps to a screen. Dev server only. Changing only the
  hash doesn't reload the page, so change the `?x` part too.
- Real multiplayer: host in one tab, join in another. Background tabs pause `requestAnimationFrame`,
  so Aim, Flappy Bird, T-Rex Runner, Clicker Race and count-ups freeze there; that isn't a bug.

## How it works

- **The host is the authority.** `src/core/session.ts` runs the state machine
  (home → lobby → intro → playing → results) on the host and broadcasts a full snapshot after every
  change. Guests only send requests. Never let a guest decide scores or game state.
- **Single page on purpose.** A page navigation would drop the P2P connections.
- **Screens** (`src/screens/`) are functions that fill a root element and return a cleanup.
- **Times** in messages are on the host's clock. Convert them with `ctx.toLocal` / `hostToLocal`.
- **Game time** comes from `core/clock.ts`, never from `Date.now`, `performance.now`, `setTimeout`, `setInterval` or
  `requestAnimationFrame`: use `clock.now()`, `clock.perf()`, `clock.setTimeout()`, `clock.requestFrame()` and so on (or `ctx.later` /
  `ctx.every`). That's what lets the host freeze everyone (`frozen` in the shared state, `ui/frozen.ts`). Only networking,
  sound and menus use real time, so connections survive a freeze.
- Whoever (re)joins during a mini-game goes into `waiting` (screen `waiting.ts`, which offers Idle Games) and
  becomes a player when that game ends. In the lobby, intro and results they're in right away. Returning
  players keep their points, matched by tab id, or else by name and avatar.
- Each game appears at most once per round. Games that lose too many players are dropped from it
  (`skipUnplayable`) and come back if the players do (`restoreSkipped`).
- **Losing the host doesn't end the game** ("Taking over" in `session.ts`). The host's id on the PeerJS broker works as a lock: guests
  try to claim it in turn (right away if the host left, 15 seconds after losing one who dropped), and whoever gets it carries on from the last
  snapshot. A mini-game in progress starts over, because its secrets are gone, unless its results were already showing (`notePoints`).
  A host who comes back too late is refused the id and joins as a guest (`onReplaced`). Bots stay and the new host can remove them.
- A guest who loses the host retries for two minutes by itself (`rejoin`). `wakeLock.ts` keeps screens on while connected.
- Prompts (words, questions, cards) are dealt with `deck()` (`core/deck.ts`): no repeats until all are used,
  remembered on the host's device.

- **Chat** (`core/chat.ts`, `ui/chat.ts`): the host numbers each message and passes it on; newcomers get the last 100, one message at a time
  because of the 16 KB limit. It's kept through rounds and gone when you leave. Phone keyboards cover the page without CSS knowing, so
  the window follows `visualViewport`.
- **Dock** (`ui/dock.ts`): the chat and reactions buttons, on every screen except home and lost, also for people who are waiting. Bottom right, but next
  to the scores during a game, because thumbs tap the bottom (`placeDock(slot, layer)`; a dialog needs to be the `layer` itself, since it blocks
  everything outside). `showReactions()` lays out all the faces while there's nothing to play: results and watching in T-Rex Runner.
  Faces only float over the header while you play, never over the game.
- A game that wants the keyboard uses `takeFocus()` (`core/dom.ts`), so it never grabs what someone is typing in the chat.
- The invite QR code (`ui/qr.ts`) is made on the device with `uqr`, so no outside service sees the code.

### Mini-games (`src/games/`)

Each game is a `GameModule` (`runtime.ts`):
- `setup()` runs on the host and deals each player private data, plus a `secret` only the host gets.
- `run(ctx)` runs on every device. Host logic sits inside `if (ctx.isHost)`; the rest is the view.
  Players talk to the host with `ctx.toHost`, the host answers with `ctx.broadcast` / `ctx.sendTo`.
- `bot()` plays for a bot, on the host. The bots themselves are in `src/bots/`.
- If the host waits for everyone, also check with `ctx.every(500, …)` whether whoever is missing has left (`ctx.alive()`).
- Validate every guest message on the host: sender, phase and content.
- Don't broadcast secrets, such as who the imposter is or who wrote an answer, before the results.

Games where everyone plays alone against one clock and the highest number wins (Aim, Flappy Bird, T-Rex Runner) share
`race.ts`: host tally, countdown, live board and results. Flappy Bird is split into `flappyWorld.ts`
(physics, seeded so everyone gets the same gaps) and `flappyArt.ts` (canvas, colors read from tokens).
T-Rex Runner is split the same way, and `canvasPen.ts` holds the drawing helpers both use.

Keep frames cheap: `setText()` for text updated every frame, `stamp()` for icons and avatars (`core/dom.ts`), `fixed()` for
canvas shapes that never change. Flappy Bird's book piles are drawn once and moved as pictures. Full-canvas pictures cost
more than they save, so measure before adding one.

With reduced motion, `base.css` makes every animation instant. If the game depends on an animation's length (the targets in
Aim do), it needs an exception.

The canvas play area (input, loop, notes) both use is in `arcade.ts`. Presses next to the picture
count too, unless they land on a button. A keyboard game needs `holdFocus()` from there, or the settings button keeps
the focus after use and swallows space.

Right-clicking is off everywhere (`ui/noRightClick.ts`): no browser menu, and games never see the press. Only a long
press in a text field still opens the menu, for pasting on phones.

**Idle Games** is a window in the lobby with T-Rex Runner, Flappy Bird, Aim and Clicker Race to play alone: no host,
points or time limit (except Aim), only a personal best on that device (`core/bests.ts`). `solo.ts` reuses the play areas
of the real games (`flappyFlight`, `trexSolo`, `aimBoard`, `toyTrack`), so a change to physics or art shows up in both.
These take a `Life` (timers and cleanup) instead of a `GameCtx`. The window closes itself when a round starts.

`run()` can start before its container is on the page (it does on guests), so don't measure elements or
read computed styles there. Wait for a `ResizeObserver` or the first frame. Bots don't show this; test
with a real second tab.

### Bots (`src/bots/`)

Bots are real opponents for people with nobody to play with, so they should come across as average people: beatable,
with good and bad moments, never all or nothing. They run on the host only and go through the same messages and checks as guests.
- `index.ts` adds and removes them. They count as players. When a real person joins a full lobby, a bot gives up its seat.
- `mind.ts` gives each bot a character from its id (pace, skill, chaos, typing style) and has the helpers for human timing.
  Bot knowledge that takes work goes in `once()`, or it slows down the start for everybody.
  Nobody answers instantly: use `typingMs` and `between`, always through `b.later` (game time).
- Social games have hand-written knowledge: `dumbAnswers.ts`, `imposterHints.ts`, `tabooClues.ts`, `sketches.ts`, `commonWords.ts`.
  **A new question, Imposter word or Taboo card needs a line there too**, matched by exact text. Without one, bots shrug.
- Taboo: bots guess from what the clues say, so they understand people too. They're slower with clues from other bots
  (they know those by heart), and the more bots there are, the less each one catches. That leaves people room to win.
- One Line Each: every word in `linesWords.ts` has a sketch, and a new word needs one. Bots fit their sketch onto what's already drawn.
  They can't recognize a doodle: the host tells them the word (`onThePaper`) and they "get it" after a while.
- After changing numbers, simulate a few hundred rounds. Aim for: Taboo about two thirds guessed in around 14 s, One Line Each
  about 60% guessed, imposter caught in about 40% of games with 5 players, Aim 13-18 hits, Flappy Bird 6-17, T-Rex Runner around 300.

To add a game: metadata in `registry.ts`, the module in `modules.ts`, numbers in `config.ts`, text in
`copy.ts`, styles in `games.css`, a `data-game` tint in `tokens.css`, an icon in `ui/icons.ts`, a bot in `src/bots/`, and
its id in `defaultSettings` (`session.ts`).

### Scoring (numbers in `config.ts`)

- **Imposter:** 1 point for voting for the imposter, whoever wins. If the imposter alone has the most
  votes, every other player gets 3 more. Otherwise, ties included, the imposter gets 1 point per
  player who didn't vote for them. A hint can't be repeated during the game, by anyone.
- **DumbGPT:** 1 point per vote, plus 2 for the top answer.
- **Aim:** 1 point per full 10 hits, plus 2 for the most hits.
- **Connect The Words:** 1 point per full 4 words a player wrote, plus 1 for the longest word of the
  game (first to write it, on a tie). Running out of time costs a heart (3 each);
  wrong words can be retried. Turns get shorter as the chain grows (15 seconds, easing toward 9), and it ends with one player left
  or after 4 minutes. Words are checked on the host against `an-array-of-english-words`, a 3 MB file
  (750 KB gzipped) only the host downloads. Missing words go in `EXTRA` in `dictionary.ts`.
- **Flappy Bird:** 60 seconds, crash and retry freely, only your best run counts. 1 point per full 6
  gaps, plus 2 for the best run. The host refuses scores higher than the clock allows.
- **T-Rex Runner:** everyone starts at once on the same course, one life each. Crash and you watch the others; it ends
  2 seconds after the last crash, or after 90 seconds. 1 point per full 100 on the counter, plus 2 for the longest run.
  Speed, jump, cacti and counter follow Chrome's game (`trexWorld.ts`), so surviving all 90 seconds is 1175. Players only
  send button presses; the host replays them for the score and passes them on for spectating (`Playback`), so the
  physics must stay deterministic. Every screen shows equally far ahead of the dino, which keeps it fair.
- **Clicker Race:** 4, 3 and 2 points for the first three, 1 for everyone else who moved. Two players: 3 and 2. Each
  device drives its own car and reports it; the host caps the speed and orders finishes by the racer's
  own time. Anyone not over the line 20 seconds after the winner is placed by distance.
- **Taboo Trap:** everyone gives clues once, 30 seconds each. Right guess: 2 points for the guesser and the
  clue giver. First to buzz a used banned word: 1 point. Either one ends the round. Buzzing when nothing
  banned was said jams your button for 5 seconds. Clues with the secret word (or half of it) are refused,
  and so are guesses with a banned word, because the clue giver would read them. The clue giver never sees
  the banned words before the reveal, not even after using one. Cards are in `tabooDeck.ts`: the three banned
  words must not give the secret away together. `tabooMatch.ts` decides what counts as the same word.
- **One Line Each:** co-op drawing. Everyone guesses once (in pairs from 6 players up) while the others add one line each
  to the same drawing, 6 lines in all. Right guess: 2 points per guesser, 1 for everyone else. Guessers are never sent
  the word before the reveal. Lines are streamed to the host, which checks turn, length and points (`linesPen.ts`).
  Words are in `linesWords.ts`, other accepted names after a slash. One message can't be over 16 KB (PeerJS), so
  every device keeps the finished drawings for the gallery itself.
- **Most Likely To:** 5 prompts, everyone votes for a player, themselves included. 1 point for voting for the one with the
  most votes (at least 2; everyone tied for first counts). Only the number of votes is sent before the reveal, then who
  voted for whom. Prompts in `likelyPrompts.ts` tease habits, never looks, age, weight, money, brains or love life.
- Players tied for first in DumbGPT, Aim, Flappy Bird or T-Rex Runner each get the full bonus.

## Conventions

- `DESIGN.md` is the source of truth for looks. Update it and its changelog first, then `tokens.css`.
  Components use tokens, never hard-coded colors.
- All player-facing text goes in `src/core/copy.ts`: English, short, snarky but friendly.
- The owner makes all music and sounds. Don't add or generate audio. They drop WAVs in `sounds/` (not in
  git); `npm run sounds` converts them to OGG in `src/assets/sounds/` (in git), matched by name to
  `src/core/soundIds.ts`. `play("…")` is silent for a sound with no file. A new sound also needs a line in
  `sounds/README.md`.
- Must work on phones (about 375px wide) and desktop, and respect reduced motion.
- Everything runs on free public services (PeerJS broker and TURN). Don't add a backend.
