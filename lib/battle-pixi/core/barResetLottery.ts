// Bonus BAR reset mechanic: rolls whether a bonus game is a real reset,
// a bar fakeout, or a normal reward. Pure and config-driven.

import { patchConfig } from "@/lib/game-config/patchConfig";
import { chance, defaultRng, type Rng } from "@/lib/battle-pixi/core/rng";

export type BarResetEvent = "real" | "fake" | "none";

export function rollBarResetEvent(rng: Rng = defaultRng): BarResetEvent {
  const { realResetChance, fakeChance } = patchConfig.barReset;

  // The flags are independent. A simultaneous hit resolves as the successful
  // triple BAR, matching the main-game BAR CHANCE priority rule.
  const real = chance(realResetChance, rng);
  const fake = chance(fakeChance, rng);

  if (real) return "real";
  if (fake) return "fake";
  return "none";
}
