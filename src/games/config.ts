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

/** Host auto-advances from a game's results screen if nobody presses Next. */
export const RESULTS_AUTO_ADVANCE_MS = 25000;
