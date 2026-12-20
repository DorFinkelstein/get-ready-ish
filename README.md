# Get Ready-ish

Serverless P2P party games for the couch. Remake of [Broken Reception](https://github.com/DorFinkelstein/broken-reception).

**Play: https://dorfinkelstein.github.io/get-ready-ish/**

## Run

```
npm install
npm run dev        # http://localhost:5173
npm run build      # static site in dist/ (works on GitHub Pages)
npm run contrast   # check tokens.css colour contrast
```

## Status

Design, screens, real P2P multiplayer and ten mini-games (Imposter, DumbGPT, Aim, Connect The Words, Flappy Bird, Clicker Race, Taboo Trap, T-Rex Runner, One Line Each, Most Likely To) are in.
Sounds are added as they're composed: drop WAVs in `sounds/` and run `npm run sounds` (see `sounds/README.md`). Game timings and
points live in `src/games/config.ts`.

## Bots

With Settings > Advanced > Developer options on, the host can fill empty seats in the lobby with bots. They write answers, give clues, guess, bluff and
draw at a human pace, with human mistakes. A bot leaves when a real person needs its seat. Code and their
hand-written answers, clues and sketches are in `src/bots/`.

## Multiplayer

- **PeerJS**, host-authoritative star: the host's peer id is `get-ready-ish-v1-<CODE>`; every
  guest opens one data channel to the host. Signaling uses the free public PeerJS broker;
  PeerJS's default ICE config adds Google STUN + PeerJS's free TURN relays for strict networks.
- The host runs the state machine (`src/core/session.ts`) and broadcasts a snapshot after every
  change. Guests only send `hello` / `ready` / `leave`, lobby chat, reactions and game messages (see `src/net/protocol.ts`).
- Heartbeat every 3s; a silent peer is dropped after 12s. Closing a tab notifies immediately.
- A guest who reloads gets the code pre-filled and rejoins as the same player (points kept).
  Someone who closed the tab gets them back with the same name and avatar. Joining during a mini-game
  puts you in a waiting room until that game ends. Max 8 players.
- If the host leaves, the next player takes over within seconds with the same code and points. If the host only
  disappears, the others wait 15 seconds first, and up to a minute longer while the broker still holds the code.
  A mini-game in progress starts over. An old host who returns joins as a normal player.
- A guest who loses the host keeps trying to get back in for two minutes. Screens stay on while connected.

**Dev tools**: the bottom-left panel on the host can freeze the game for everyone. Settings > Advanced > Developer options shows or hides it:
on by default with `npm run dev`, off on the live site, and back to that default on every page load. On the dev server only,
`http://localhost:5173/?x#preview=lobby` (or `intro`, `playing`, `results`, `lost`) jumps to a
screen offline. `#preview=play-aim` (or `play-imposter`, `play-dumbgpt`, `play-words`, `play-flappy`, `play-clicker`, `play-taboo`, `play-trex`, `play-lines`, `play-likely`) plays one game against 4 bots. To test multiplayer locally, open two browser tabs: host in one, join in the other.

## Layout

- `DESIGN.md`: design spec (source of truth); `src/styles/tokens.css` follows it.
- `src/core/`: state machine (`session.ts`), saved prefs, copy (all text), audio hooks.
- `src/net/`: PeerJS transport (`peer.ts`) and message types (`protocol.ts`).
- `src/screens/`: one file per screen.
- `src/ui/`: avatars, icons, background, shared controls.
- `src/bots/`: the computer players, one file per social game plus what they know.
- `src/games/`: the mini-games.
  - `registry.ts` (names, rules), `modules.ts` (id → game), `config.ts` (timings, points).
  - `runtime.ts` + `bus.ts`: how a game runs. The host deals private setup to each player, runs
    the logic and broadcasts; everyone renders. Bots play on the host via each game's `bot()`.
  - `race.ts`: countdown, clock, live board and results shared by Aim, Flappy Bird and T-Rex Runner.
  - `flappy.ts` (game), `flappyWorld.ts` (physics, no drawing), `flappyArt.ts` (canvas art).
  - `trex.ts` (game), `trexWorld.ts` (physics), `trexArt.ts` (canvas art); `canvasPen.ts` has the shared drawing helpers.
  - `clicker.ts` (game), `clickerArt.ts` (SVG cars and track).
  - `taboo.ts` (game), `tabooDeck.ts` (secret and banned words), `tabooMatch.ts` (spots a word and its relatives).
  - `lines.ts` (One Line Each), `linesPen.ts` (the pencil: lines as points), `linesWords.ts` (things to draw).
  - `likely.ts` (Most Likely To), `likelyPrompts.ts` (what people are voted most likely to do).
  - `solo.ts`: T-Rex Runner, Flappy Bird, Aim and Clicker Race for one, in the lobby's Idle Games window
    (`screens/idleGames.ts`). `arcade.ts`: the canvas play area the first two share.
  - `ui.ts`: shared timer bar, points list, results footer. Styles are in `src/styles/games.css`.
