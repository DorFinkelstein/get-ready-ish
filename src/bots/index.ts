// Computer players. The host adds them in the lobby while Developer options is on.
// They live on the host's device only and play through each game's `bot()`; how they behave is in this folder.
import { clock } from "../core/clock";
import { addPlayer, removePlayer, session, setBotHooks, setReady, type Player } from "../core/session";
import { MAX_PLAYERS } from "../net/protocol";
import { AVATAR_IDS } from "../ui/avatars";
import { between, mindOf } from "./mind";

const NAMES = ["Aunt Ruthie", "Dov", "Noa the Great", "Mike from work", "Shira", "Grandpa's iPad", "Tal", "Benny"];

const pick = <T>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)];

function makeBot(): Player {
  const { players } = session.get();
  const names = NAMES.filter((n) => !players.some((p) => p.name === n));
  const avatars = AVATAR_IDS.filter((a) => !players.some((p) => p.avatar === a));
  return {
    id: `bot-${Math.random().toString(36).slice(2, 8)}`,
    name: names.length ? pick(names) : `Bot ${players.length + 1}`,
    avatar: pick(avatars.length ? avatars : AVATAR_IDS),
    isHost: false, isBot: true, ready: false, score: 0,
  };
}

export function addBot() {
  const s = session.get();
  if (s.isHost && s.phase === "lobby" && s.players.length < MAX_PLAYERS) addPlayer(makeBot());
}

export function removeBot(id: string) {
  const s = session.get();
  if (s.isHost && s.players.some((p) => p.id === id && p.isBot)) removePlayer(id);
}

export function removeAllBots() {
  for (const p of session.get().players) if (p.isBot) removeBot(p.id);
}

setBotHooks({
  onIntro() {
    // They read the rules too, some faster than others.
    for (const p of session.get().players) {
      if (p.isBot) clock.setTimeout(() => setReady(p.id, true), mindOf(p.id).pace * between(1200, 6000));
    }
  },
});
