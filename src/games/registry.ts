// Game metadata only. Gameplay modules from Broken Reception get ported in the next build;
// each will add hostSetup()/run() to its entry here.
import type { IconId } from "../ui/icons";

export type GameId = "imposter" | "dumbgpt" | "aim";

export interface GameInfo {
  id: GameId;
  name: string;
  icon: IconId;
  minPlayers: number;
  blurb: string; // one line, used in host settings
  rules: string; // shown on the intro screen
}

export const GAMES: Record<GameId, GameInfo> = {
  imposter: {
    id: "imposter",
    name: "Imposter",
    icon: "imposter",
    minPlayers: 3,
    blurb: "One of you has no idea what the secret word is.",
    rules:
      "Everyone gets the same secret word, except the imposter, who gets nothing but nerve. Drop hints for 3 rounds, then vote out whoever seems clueless. Guess wrong and the imposter walks away with the points.",
  },
  dumbgpt: {
    id: "dumbgpt",
    name: "DumbGPT",
    icon: "dumbgpt",
    minPlayers: 3,
    blurb: "Be the world's worst AI. Get voted best.",
    rules:
      "Everyone gets a different question, some easy, some unhinged. Answer like the world's worst AI, then vote for the best response: funniest, most accurate, or most confidently wrong.",
  },
  aim: {
    id: "aim",
    name: "Aim",
    icon: "aim",
    minPlayers: 2,
    blurb: "Smash targets faster than everyone else.",
    rules:
      "A target pops up somewhere on the board. Smash it before the next one shows up. Whoever destroys the most targets in 15 seconds takes the point. Ties split the win.",
  },
};

export const GAME_IDS = Object.keys(GAMES) as GameId[];
