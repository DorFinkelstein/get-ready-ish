// Game metadata only. The playable modules are mapped in modules.ts.
import type { IconId } from "../ui/icons";

export type GameId = "imposter" | "dumbgpt" | "aim" | "words" | "flappy" | "clicker" | "taboo" | "trex" | "lines" | "likely";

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
      "Everyone gets the same secret word, except the imposter, who gets nothing but nerve. Drop hints for 3 rounds, then vote out whoever seems clueless. No repeating a hint. Spot the imposter for a point, catch them together for 3 more. Miss, and they score for everyone they fooled.",
  },
  dumbgpt: {
    id: "dumbgpt",
    name: "DumbGPT",
    icon: "dumbgpt",
    minPlayers: 3,
    blurb: "Be the world's worst AI. Get voted best.",
    rules:
      "Everyone gets a different question, some easy, some unhinged. Answer like the world's worst AI, then vote for the best response: funniest, most accurate, or most confidently wrong. Every vote is a point, and the winner gets 2 extra.",
  },
  aim: {
    id: "aim",
    name: "Aim",
    icon: "aim",
    minPlayers: 2,
    blurb: "Smash targets faster than everyone else.",
    rules:
      "A target pops up somewhere on the board. Smash it before the next one shows up. You have 15 seconds. Every 10 hits is a point, and the most hits gets 2 extra.",
  },
  words: {
    id: "words",
    name: "Connect The Words",
    icon: "words",
    minPlayers: 2,
    blurb: "Every word starts where the last one ended.",
    rules:
      "Take turns writing a word that starts with the last letter of the word before it. Real words, no repeats, and the clock slowly speeds up. Every 4 words you write is a point, and the longest word of the game gets 1 extra. Run out of time and you lose a heart. Lose all 3 and you're stuck watching.",
  },
  flappy: {
    id: "flappy",
    name: "Flappy Bird",
    icon: "flappy",
    minPlayers: 2,
    blurb: "A bird got into the living room. It's your problem now.",
    rules:
      "Tap to flap and squeeze between the books and the curtains. Crash and you start over, as often as you like, for 60 seconds. Only your best run counts. Every 6 gaps is a point, and the best run gets 2 extra.",
  },
  clicker: {
    id: "clicker",
    name: "Clicker Race",
    icon: "clicker",
    minPlayers: 2,
    blurb: "Wind-up cars. Whoever clicks fastest drives fastest.",
    rules:
      "You're driving a wind-up toy car. Every click winds it, so click faster to go faster. Stop and it runs down. First over the line gets 4 points, second gets 3, third gets 2, and everyone else who moved gets 1. With just two of you, it's 3 and 2.",
  },
  taboo: {
    id: "taboo",
    name: "Taboo Trap",
    icon: "taboo",
    minPlayers: 3,
    blurb: "Describe the word. Three words are a trap, and nobody tells you which.",
    rules:
      "Take turns giving clues. The clue giver sees a secret word and has 30 seconds to type clues for it. Everyone else sees 3 banned words. Guess the secret word and you both get 2 points. If the clue giver uses a banned word, the first to hit the big red button gets 1 point instead. False alarms jam your button.",
  },
  trex: {
    id: "trex",
    name: "T-Rex Runner",
    icon: "trex",
    minPlayers: 2,
    blurb: "The Wi-Fi is fine. You're doing this on purpose.",
    rules:
      "Your dinosaur runs, you jump. Clear every cactus on the windowsill, and it keeps getting faster. You only get one life. Crash and you watch the others until everyone's down or 90 seconds are up. Every 100 on the counter is a point, and the longest run gets 2 extra.",
  },
  lines: {
    id: "lines",
    name: "One Line Each",
    icon: "lines",
    minPlayers: 3,
    blurb: "One terrible drawing, made by all of you.",
    rules:
      "Take turns guessing. Everyone else sees a secret word and draws it together, one line each, then the next person takes over. Lift your finger and your line is done. No letters, no numbers, no helping out loud. A right guess is 2 points for the guesser and 1 for everyone who drew. With 6 or more of you, two guess together.",
  },
  likely: {
    id: "likely",
    name: "Most Likely To",
    icon: "likely",
    minPlayers: 3,
    blurb: "Vote for a friend. Stay friends, ideally.",
    rules:
      "Who's most likely to miss a flight while sitting at the gate? Tap whoever fits best, yourself included. Then everyone sees who voted for whom. If you picked the same person as most of the group, you get a point. 5 questions, and nobody's safe.",
  },
};

export const GAME_IDS = Object.keys(GAMES) as GameId[];
