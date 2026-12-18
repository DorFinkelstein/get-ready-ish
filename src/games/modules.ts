// Game id -> playable module. Kept apart from registry.ts (pure metadata) to avoid import cycles.
import type { GameId } from "./registry";
import type { GameModule } from "./runtime";
import imposter from "./imposter";
import dumbgpt from "./dumbgpt";
import aim from "./aim";
import words from "./words";
import flappy from "./flappy";
import clicker from "./clicker";
import taboo from "./taboo";
import trex from "./trex";
import lines from "./lines";
import likely from "./likely";

export const MODULES: Record<GameId, GameModule> = { imposter, dumbgpt, aim, words, flappy, clicker, taboo, trex, lines, likely };
