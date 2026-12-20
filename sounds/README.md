# Sounds

1. Drop your WAV files here, named exactly like the list below, such as `ui.click.wav`.
2. Run `npm run sounds`. It makes small OGG copies in `src/assets/sounds/`, and the game uses them by name.

Sounds without a file stay silent, so you can add them in any order. To replace one, drop in the new WAV
and run the command again. To remove one, delete its OGG too.

Git keeps the OGGs but not the WAVs (they're big), so **keep your originals backed up somewhere else**.

| File | When it plays |
|---|---|
| `ui.click.wav` | Sending a word, hint, clue, guess or answer, voting, hitting a target in Aim |
| `ui.error.wav` | Something was refused (bad code, repeated word), or a lost heart in Connect The Words |
| `lobby.join.wav` | Someone joins the lobby |
| `lobby.leave.wav` | Someone leaves the lobby |
| `lobby.chat.wav` | Someone else writes in the chat, also during games (no file yet; keep it soft) |
| `intro.ready.wav` | You press "I'm ready" |
| `intro.tick.wav` | Each second of a countdown |
| `intro.go.wav` | The countdown ends and the game starts; a Taboo Trap round or a One Line Each drawing starts |
| `flappy.flap.wav` | Every flap (plays a lot, keep it short and soft) |
| `flappy.point.wav` | Scoring a point: every 6 gaps of your best run (in Idle Games, every 6 gaps) |
| `flappy.crash.wav` | Crashing |
| `clicker.click.wav` | Every click in Clicker Race (up to 20 a second, keep it very short) |
| `clicker.finish.wav` | A car crosses the finish line |
| `taboo.buzz.wav` | Hitting the red button |
| `taboo.falseAlarm.wav` | You buzzed and nothing banned was said |
| `taboo.guessed.wav` | Someone guessed the secret word |
| `trex.jump.wav` | Every takeoff in T-Rex Runner (plays a lot, keep it short and soft; a new jump cuts off the last one) |
| `trex.point.wav` | Every 100 on the counter, when it's worth a point |
| `trex.crash.wav` | Running into a cactus |
| `lines.turn.wav` | It's your turn to draw in One Line Each |
| `lines.guessed.wav` | Someone guessed the drawing |
| `results.reveal.wav` | An answer is revealed; second and third place step onto the podium; time is up in Aim in Idle Games |
| `results.winner.wav` | A game's results, and first place on the podium |

Named but not used by the game: `ui.hover.wav`.

New sounds need a name in `src/core/soundIds.ts` and a `play("…")` call where they should be heard.
