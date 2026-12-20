# Design Spec — Get Ready-ish

> Source of truth for the look of this project. `src/styles/tokens.css` is generated from it.
> Anything filled in without being told is marked **(assumed)**.
> When something changes: edit this file first, add a changelog line, then update `tokens.css` and the components.

## 1. Brief
- **What it is / who it is for:** a serverless P2P party game (remake of Broken Reception). Friends and family, including middle-aged people who don't game much, each on their own phone or laptop, usually sitting together.
- **Concept:** *A living room at night, lit by the TV.* Deep navy is the dark room, the blues are screen glow, cream is lamp light. Everything is chunky and pressable, like game pieces on the coffee table.
- **Feeling:** the "we're on the sofa with nothing to do, so anything is fun" feeling. Clean (not chaotic, not "let's eat crayons"), with small animations that give it character. Must not look like Kahoot's educational look.
- **References:** Gartic Phone (friendliness), Blooket (chunky, game-y presentation, without the classroom part). Avoid: Kahoot look, messy/chaotic collage.

## 2. Global style

### Color roles
| Token | HEX | RGB | Role | Contrast |
|---|---|---|---|---|
| `--c-bg` | `#1a1b41` | 26, 27, 65 | Page background | — |
| `--c-bg-deep` | `#12132f` | 18, 19, 47 | **(assumed)** Recessed wells: inputs, slider tracks, lobby code tiles | — |
| `--c-surface` | `#2a2d66` | 42, 45, 102 | Cards, panels, sheets | — |
| `--c-surface-raised` | `#353985` | 53, 57, 133 | **(assumed)** Hovered/selected tiles | — |
| `--c-text` | `#fff9eb` | 255, 249, 235 | All text | 15.7:1 on bg, 12.0:1 on surface |
| `--c-text-muted` | `#c9c6dc` | 201, 198, 220 | **(assumed)** Labels, hints, secondary text | 9.9:1 on bg, 7.6:1 on surface |
| `--c-accent` | `#0c51c0` | 12, 81, 192 | Primary button fill | cream on it 6.8:1 |
| `--c-accent-hover` | `#1560d6` | 21, 96, 214 | **(assumed)** Hovered primary button | cream on it 5.4:1 |
| `--c-border` | `#6fa3f6` | 111, 163, 246 | Outlines on cards, buttons, inputs; links | 6.5:1 on bg |
| `--c-focus` | `#6fa3f6` | 111, 163, 246 | Keyboard focus ring | 4.95:1 on surface |
| `--c-depth` | `#0c51c0` | 12, 81, 192 | Hard offset shadow under cards and secondary buttons | — |
| `--c-depth-btn` | `#072f73` | 7, 47, 115 | **(assumed)** Hard shadow under primary buttons (darker, so it reads under a `#0c51c0` fill) | — |
| `--c-highlight` | `#ffc145` | 255, 193, 69 | **(assumed hue)** Winner, "your turn", podium #1, the "-ish", host crown, selected avatar | navy text on it |
| `--c-danger` | `#ff7a6b` | 255, 122, 107 | **(assumed hue)** Errors, lost hearts, wrong answers | 4.9:1 on surface |
| `--c-buzzer` | `#d92f3f` | 217, 47, 63 | **(assumed)** The big red button, crosses and sprung trap in Taboo Trap | cream on it 4.5:1 |

Note: `#0c51c0` is only ~2.4:1 against the background, so it is never used as a visible outline. It fills buttons and draws shadows; `#6fa3f6` draws outlines.

### Typography
- **Display:** Lilita One 400 — titles, wordmark, buttons, big numbers. Fallback `"Arial Black", "Segoe UI Black", system-ui, sans-serif`.
- **Body:** Figtree (variable, 400–800) — everything else. Fallback `"Segoe UI", system-ui, -apple-system, Roboto, sans-serif`.
- **Loading:** self-hosted via `@fontsource` packages, bundled by Vite, latin subset only, `font-display: swap`. No third-party CDN.
- **Scale:** 13 / 15 / 17 (base) / 21 / 28–40 / 44–80 px. Line height 1.5 body, 1.05 display.

### Shape
- **Corners:** soft — 8 / 14 / 20 px. Pills only for small chips.
- **Borders:** 2.5px `--c-border`.
- **Depth:** hard offset shadow straight down (6px cards, 5px buttons). Buttons sink into their shadow on press.
- **Layout:** phone-first, one thing dominates each screen. Narrow column (30rem) for home; lobby goes two-column on wide screens.

### Spacing and sizing
- Scale 4 / 8 / 14 / 20 / 32 / 52 px. Touch targets at least 48px.

### Motion — "lively but quick"
- Easing: `--ease-standard` for moves, `--ease-pop` (small overshoot) for things appearing. Durations 110 / 220 / 380 ms; nothing blocks input.
- Used for: button press, cards popping in, players bouncing into the lobby, avatar selection bounce, ready-chip flip, countdown pulse in the last 5s, podium rising + score count-up, wordmark bounce on home.
- **Background:** 4 very slow (40–70s) drifting pools of blue light. Transform-only, no blur filter.
- **Reduced motion:** honours `prefers-reduced-motion`; the Settings panel can force it on or off (`html[data-motion]`). Background stops, pops become fades.

### Shaders / effects
- None.

## 3. Per-game themes
Same base everywhere; each game gets its own icon and one tint (`--c-game`) via `data-game`.

| Game | `data-game` | `--c-game` | Used on |
|---|---|---|---|
| Imposter | `imposter` | `#ff7a6b` | intro icon badge, title underline, stage header bar |
| DumbGPT | `dumbgpt` | `#ffc145` | same |
| Aim | `aim` | `#6fa3f6` | same |
| Connect The Words | `words` | `#6fd6b0` (assumed) | same |
| Flappy Bird | `flappy` | `#c3a6ff` (assumed) | same, plus the curtains |
| Clicker Race | `clicker` | `#bfe06a` (assumed) | same, plus the big button |
| Taboo Trap | `taboo` | `#ff9fce` (assumed) | same |
| T-Rex Runner | `trex` | `#5fd4e6` (assumed) | same, plus the cacti |
| One Line Each | `lines` | `#7edb7a` (assumed) | same, plus the notepad's edge and the pencil |
| Most Likely To | `likely` | `#df85ff` (assumed) | same, plus your pick |

**Flappy Bird scene:** *a bird got into the living room at night.* Drawn on canvas in the avatars' style: navy pen outline, flat palette fills, edges slightly uneven like a hand would draw them.
- **Bird:** amber (amber means "you"), cream belly and wing, coral beak, dot eye. The wing lifts, sweeps down and settles on every flap; the body tips up when flapping and nose-down (about 40° at most) when diving.
- **Obstacles:** stacks of books from the floor, lilac curtains with an amber fringe hanging from a ceiling rail. They carry the strongest color; they're what you must see.
- **Room:** window with moon, a framed teapot, clock, shelf, sofa, lamp. Mixed most of the way into the wall color so it never competes with the obstacles. Two parallax layers plus the floor.
- **Reduced motion:** no curtain sway, feathers or room parallax. The game itself still moves.

**Clicker Race scene:** *wind-up toy cars on the living-room floor.* Inline SVG, so it stays sharp at any size.
- **Cars:** four toys (beetle, racer, wooden crate, slipper) in eight paints (`--c-car-1` to `-8`), with sewing buttons for wheels and the player's avatar at the wheel. The key on the back turns as you click, which is why clicking makes it go. Your own name tag is amber.
- **Track:** floorboards with masking-tape lanes, chalk quarter marks, and a checked tea towel as the finish line. Above it, the bottom of the room: sofa legs, a socket, a slipper, books, all faded.
- **Camera:** follows your car; the strip on top shows everyone between start and finish.
- **Button:** one big lime button. It sits under the track, or beside it on a phone held sideways, so fingers never cover the race.

**Taboo Trap:** *a game-show buzzer on the coffee table.*
- **Card:** the cream card shows the secret word to the clue giver, or three banned words with red hand-drawn crosses to everyone else.
- **Buzzer:** `--c-buzzer` `#d92f3f` (assumed), a real red and not the coral, used only for this button, the crosses and a sprung trap. The dome sinks on press, and turns grey and stays down while jammed.
- **Chat:** clues are big cream bubbles on the left, guesses small dark ones on the right. Reveal card: amber for a right guess, red for a trap, cream for time up.
- **Layout:** card and button above the chat on phones, beside it on wide screens. When the keyboard is up, everything shrinks so card, button, chat and input stay in view together.

**T-Rex Runner scene:** *a toy dinosaur loose on the windowsill at night.* Canvas, same pen as Flappy Bird.
- **Dino:** amber (amber means "you"), cream belly, coral spikes, tiny arm. Legs step with the distance run, and the whole body waddles: up on every step, rocking about 6° each way (barely, with reduced motion). It squashes a little on landing and gets crossed-out eyes on a crash.
- **Watching others:** after a crash you see someone else's dino in their own color (`--c-car-1` to `-8`, never amber), with a bar under the scene saying who it is. On the live board, crashed players are grayed and struck through, and the one you're watching has a cyan outline.
- **Cacti:** in the cyan tint, in terracotta pots, some with a coral flower. Same sizes and groups as Chrome's. The strongest color on screen besides the dino.
- **Background:** stars, moon and two rows of rooftops outside, dim window posts sliding past. The near roofs have no lit windows, because the action is right in front of them. Nothing on the sill looks like a hurdle.
- **View:** every screen shows equally far ahead of the dino; extra width goes behind it, extra height becomes sky.
- **Reduced motion:** the town and window stand still. The sill and cacti still move.

**One Line Each:** *the notepad next to the phone.*
- **Sheet:** cream paper with a green bound edge and punched holes. Finished lines are navy ink, the one being drawn is blue. It's as large as fits with the clock and the input in view, also with the keyboard up.
- **Your turn:** the notepad gets an amber frame, and a green pencil with a coral eraser appears under it. It gets shorter as you draw, until the line ends by itself.
- **Reveal and gallery:** the word card turns amber for a right guess, cream otherwise. The results show every drawing as a small notepad, with a gray edge if nobody got it.

**Most Likely To:** *a yearbook page of everyone in the room.*
- **Photos:** one cream photo per player, avatar over name. Your pick turns orchid and lifts. 2 to 4 across on phones, depending on how many play.
- **Reveal:** the voters' small avatars drop onto the photos one after the other (yours has an orchid ring), photos without votes fade, then the winner turns amber with a rosette. The results list everyone's official titles.

**Shared parts:** the settings button and background stay constant on every screen.

## 4. Assets and content
- **Images:** none. All illustration is inline SVG drawn for this project.
- **Avatars:** 8 household objects with faces (lamp, mug, cushion, remote, houseplant, toaster, teapot, sock). Navy outline, flat fills from the palette, two-dot eyes, each with its own expression.
- **Game icons:** mask (Imposter), cracked chat bubble (DumbGPT), target (Aim), two chain links (Connect The Words), the bird (Flappy Bird), a wind-up car (Clicker Race), snapping jaws (Taboo Trap), the dinosaur (T-Rex Runner), a squiggle on paper with a pencil (One Line Each), a smiling rosette (Most Likely To).
- **Placeholder content:** game stage screens are placeholders until the mini-games are rebuilt; the bots' names are invented. All copy lives in `src/core/copy.ts`.

## 5. Assumptions
- (assumed) `--c-bg-deep`, `--c-surface-raised`, `--c-text-muted`, `--c-accent-hover`, `--c-depth-btn`, `--c-disabled` were derived from the user's palette.
- (assumed) Amber `#ffc145` and coral `#ff7a6b` hues; approved as "one warm accent + red", exact hues not confirmed.
- (assumed) Snarky copy wording.

## 6. Changelog
- 2026-12-18 — initial spec.
- 2026-12-18 — after visual review: line-only art parts (mug handle, lamp stem, teapot handle, plug cords, target ticks) drawn as outlined "tubes" so they read on dark wells; home goes two-column at ≥960px with a bobbing avatar "lineup" shelf under the tagline; lobby controls sit below the players on phones; podium heights follow place (ties share height); settings button scrolls with the page instead of floating.
- 2026-12-18 — mini-games ported. Each game screen uses its tint (`--c-game`) for borders, timer bars and key accents; amber stays "you / winner"; coral stays "danger / imposter". Imposter: cream secret card (coral when you're the imposter), chat-style hint log, avatar suspect tiles. DumbGPT: chat UI (cream user bubble, tinted AI bubble), anonymous answer cards with amber check, results ranked with crown. Aim redesigned: dark dotted arena with tint border, cream/blue/cream/coral targets with an amber lifetime ring, 3-2-1 overlay, particle burst + "+1" on hit, coral ripple on miss, big amber hit counter, live bar leaderboard.
- 2026-12-18 — added Connect The Words with a mint tint `#6fd6b0` (assumed; the other three tints were taken). The last word shows as dark letter tiles with the last letter in mint, the same mint letter leads the input, and players sit in a row with coral hearts that turn into dark outlines when lost.
- 2026-12-18 — added Flappy Bird with a lilac tint `#c3a6ff` (assumed) and its own living-room scene (section 3). Aim's score counter, clock, live board and results became shared `race-*` styles used by both games.
- 2026-12-18 — added Clicker Race with a lime tint `#bfe06a` (assumed), eight car paints and its own floor-level scene (section 3).
- 2026-12-18 — added Taboo Trap with a pink tint `#ff9fce` (assumed) and a true red `--c-buzzer` `#d92f3f` (assumed) for its button (section 3).
- 2026-12-18 — Connect The Words: turn changes are much louder. A banner above the input slides to the next player (avatar, name, "you're next" warning), the typer's seat is solid mint, and on your own turn banner, seat and card border go amber, the card hops and an amber frame surrounds the screen until you answer. The letter beside the input is gray unless it's your turn.
- 2026-12-18 — added T-Rex Runner with a cyan tint `#5fd4e6` (assumed) and its own windowsill scene (section 3).
- 2026-12-18 — T-Rex Runner: one life each, with spectating. Dinos of other players use the car paints.
- 2026-12-18 — added the Idle Games window to the lobby: three picks with a border and hard shadow in each game's tint, then the game inside the same sheet, which grows to 48rem. "Your best" is amber. On a phone held sideways the sheet's header, back button and best share one slim bar.
- 2026-12-19 — added the waiting screen for people who (re)join during a mini-game: one card with the game being played in its tint, and Idle Games as the main button. The lost screen reconnects by itself and shows that on its button.
- 2026-12-19 — added One Line Each with a green tint `#7edb7a` (assumed), halfway between the lime and the mint, and its notepad (section 3).
- 2026-12-19 — added Most Likely To with an orchid tint `#df85ff` (assumed) and its yearbook photos (section 3).
- 2026-12-19 — added Aim to Idle Games, with the same board, score and clock as in a round. The first target keeps a full amber ring until you hit it.
- 2026-12-20 — Settings: a folded, muted "Advanced" section at the bottom holds the Developer options switch, out of the way of players. It starts unfolded while that switch is on.
- 2026-12-20 — added the frozen screen (dev tools): a small sheet at the top with a lighter backdrop than other sheets, so the stopped game stays visible. Only the host sees the button to go on.
- 2026-12-20 — bots for everyone: the host's first empty seat is an "Add a bot" button (dashed `--c-border` outline and a plus, where other empty seats stay muted). Bots carry a quiet "bot" tag in `--c-surface-raised` where "you" is amber, and the host gets a small cross on their tile.
- 2026-12-20 — the "Add a bot" seat and the cross on bot tiles only show while Developer options is on.
- 2026-12-20 — added the lobby chat: a "Chat" button floating in the bottom right corner with an amber count of new messages, opening into a small window over the lobby (24rem wide at most, the full width on phones). Your messages are `--c-accent` on the right, everyone else's `--c-surface-raised` with avatar and name. With a phone keyboard up it shrinks to what is left, and drops its title when that is very little. The lobby code tiles now shrink on 320px screens instead of widening the page.
- 2026-12-20 — added the invite QR code: a window with a navy code on a cream card (dark on light, or cameras struggle), the lobby code in amber under it and a live player count.
- 2026-12-20 — added reactions: a small bar in the bottom right corner (where the lobby has Chat) with four drawn faces: laugh, gasp, heart, tomato (`--c-buzzer` with a `--c-car-3` leaf). They float up over the right edge with the sender's name on a cream tag. With reduced motion they appear in place instead.
- 2026-12-20 — the lost screen always tries to get you back in, also after the host left, because someone else takes over.
- 2026-12-20 — chat and reactions on every screen after home: two square buttons in the bottom right corner (the chat one says "Chat" in the lobby). During a game and in Idle Games they're smaller and flat, next to the scores or in the window's header, and the faces open below them. While you play, faces float small over the header only, and the chat window is at most 18rem tall.
- 2026-12-20 — home: when an invite leads nowhere, "or start your own" appears with the host button.
