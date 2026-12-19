// Tunable numbers per game, kept apart so a settings UI can expose them later.

export const IMPOSTER = {
  hintRounds: 3,
  revealMs: 4000,
  turnSeconds: 45,
  voteSeconds: 40,
  pointsForRightVote: 1, // each player who voted for the imposter, whoever wins
  pointsIfCaught: 3, // extra for every crew member, when the imposter alone has the most votes
  pointsPerFooled: 1, // otherwise: the imposter, for every player who didn't vote for them
};

export const DUMBGPT = {
  answerSeconds: 75,
  voteSeconds: 40,
  pointsPerVote: 1, // for every vote your answer gets
  winnerBonus: 2, // extra for the top-voted answer (everyone tied for first gets it)
};

export const AIM = {
  countdownMs: 3500,
  durationSeconds: 15,
  targetLifeMs: 2000, // a target you don't hit in time vanishes and pops up elsewhere
  hitsPerPoint: 10, // one point for every full 10 hits
  winnerBonus: 2, // extra for the most hits (everyone tied for first gets it)
};

export const WORDS = {
  hearts: 3,
  startMs: 2500,
  turnSeconds: 15, // for the first word, then turns get shorter, quickly at first and ever more slowly...
  minTurnSeconds: 9, // ...closing in on this without quite reaching it
  halfwayWords: 20, // after this many words, half of the difference is gone (12 seconds left)
  missPauseMs: 1500,
  maxMinutes: 4, // whoever still has hearts by then survives
  maxLength: 30,
  wordsPerPoint: 4, // one point for every full 4 words a player wrote
  longestBonus: 1, // extra for the longest word of the game (first to write it, if there's a tie)
};

export const FLAPPY = {
  countdownMs: 3500,
  durationSeconds: 60, // crash and retry as often as you like, the best run counts
  gapsPerPoint: 6, // one point for every full 6 gaps in your best run
  winnerBonus: 2, // extra for the best run (everyone tied for first gets it)
  retryMs: 400, // long enough to ignore a flap that came just too late: how long a crashed bird lies there before a tap restarts
};

export const TREX = {
  countdownMs: 3500,
  durationSeconds: 90, // one life each; it also ends when the last dino crashes
  unitsPerPoint: 100, // one point for every full 100 on the counter
  winnerBonus: 2, // extra for the longest run (everyone tied for first gets it)
  watchAfterMs: 1700, // a moment with your own crash before you watch the others
  lastCrashMs: 2000, // pause between the last crash and the results
  retryMs: 400, // in Idle Games: how long a crashed dino sits there before a tap restarts
};

export const CLICKER = {
  countdownMs: 3500,
  trackMeters: 100, // about 20 seconds at 7 clicks a second
  push: 0.42, // speed every click adds, in meters per second...
  drag: 0.45, // ...and how quickly the car loses it again
  airDrag: 0.02, // extra drag at high speed, so a fast clicker wins without vanishing
  maxClicksPerSecond: 20, // more than this isn't a finger
  placePoints: [4, 3, 2], // first, second, third
  placePointsForTwo: [3, 2], // when only two people play
  otherPoints: 1, // everyone else, as long as they moved
  celebrateMs: 3500, // pause once every scoring place is taken
  stragglerSeconds: 20, // time everyone else gets after the winner
  maxSeconds: 90,
};

export const TABOO = {
  readMs: 4500, // everyone reads their card before the clock starts
  clueSeconds: 30,
  revealMs: 6500, // the word, the banned words and who scored, between rounds
  guessedPoints: 2, // for the guesser who gets it, and for the clue giver
  buzzPoints: 1, // for the first to buzz a banned word
  jamMs: 5000, // a false alarm jams your buzzer this long
  maxClue: 40,
  maxGuess: 24,
};

export const LINES = {
  readMs: 4500, // the drawers read the word
  linesPerDrawing: 6,
  lineSeconds: 12, // per line; lifting the finger ends it sooner
  lastGuessSeconds: 15, // after the last line
  revealMs: 6000,
  pairsFrom: 6, // with this many players, two people guess together
  ink: 2400, // longest line, on a sheet 800 wide and 600 high
  minInk: 30, // anything shorter is a stray tap and doesn't count
  guesserPoints: 2, // for a right guess
  drawerPoints: 1, // for everyone else, when it's guessed
  maxGuess: 24,
};

export const LIKELY = {
  rounds: 5,
  voteSeconds: 25, // it moves on as soon as everyone has voted
  revealMs: 9000, // long enough to protest
  minVotes: 2, // fewer than this and nobody "won" the vote
  pointsPerMatch: 1, // for voting for the one most people voted for (everyone tied for first counts)
};

/** Host auto-advances from a game's results screen if nobody presses Next. */
export const RESULTS_AUTO_ADVANCE_MS = 25000;
