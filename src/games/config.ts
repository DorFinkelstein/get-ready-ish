// Tunable numbers per game (from Broken Reception), kept apart so a settings UI can expose them later.

export const IMPOSTER = {
  hintRounds: 3,
  revealMs: 4000,
  turnSeconds: 45,
  voteSeconds: 40,
  pointsIfCaught: 1, // each crew member, when the vote lands squarely on the imposter
  pointsIfEscaped: 3, // the imposter, when the vote misses
};

export const DUMBGPT = {
  answerSeconds: 75,
  voteSeconds: 40,
  pointsForBestAnswer: 1, // author(s) of the top-voted answer
};

export const AIM = {
  countdownMs: 3500,
  durationSeconds: 15,
  targetLifeMs: 2000, // a target you don't hit in time vanishes and pops up elsewhere
  pointsForWinner: 1, // split on a tie (everyone tied for first gets it)
};

/** Host auto-advances from a game's results screen if nobody presses Next. */
export const RESULTS_AUTO_ADVANCE_MS = 25000;
