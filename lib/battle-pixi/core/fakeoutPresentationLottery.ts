// Feature 2: picks how ONE buildup game of the attack fakeout presents.
//
// "dialogue"     – character inserts: player on the first flip, enemy on the third
// "chanceReveal" – the chance reveal visual for the whole game
//
// Rolled fresh for every buildup game, so a 3-game cycle is a random mix. The
// previous game's presentation is cleared on the next draw.

import {
  patchConfig,
  type FakeoutPresentation,
} from "@/lib/game-config/patchConfig";
import { logEvent } from "@/lib/events/gameEventStore";
import { pickWeighted } from "@/lib/battle-pixi/core/rng";

export function rollFakeoutPresentation(): FakeoutPresentation {
  const forced = patchConfig.debug.forceFakeoutPresentation;

  if (forced) {
    logEvent({
      kind: "fakeoutVariant",
      detail: { variant: forced, forced: true },
    });
    return forced;
  }

  const entries = patchConfig.fakeout.presentations;
  const picked: FakeoutPresentation =
    entries.length > 0 ? pickWeighted(entries).presentation : "dialogue";

  logEvent({ kind: "fakeoutVariant", detail: { variant: picked, forced: false } });
  return picked;
}
