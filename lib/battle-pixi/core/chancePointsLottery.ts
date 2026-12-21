// The lone-Chance points reward: a coin flip, then a weighted tier.
// Pure lottery; state/chancePointsRevealStore.ts queues the win for the
// reveal on the next draw press.

import { patchConfig } from "@/lib/game-config/patchConfig";
import { chance, defaultRng, pickWeighted, type Rng } from "@/lib/battle-pixi/core/rng";

export const CHANCE_POINTS_WIN_RATE = patchConfig.tableCards.chancePointsWinRate;

// Reward tiers and their relative weights (5:3:2).
export const CHANCE_POINTS_TIERS: readonly { points: number; weight: number }[] = [
  { points: 20, weight: 5 },
  { points: 30, weight: 3 },
  { points: 50, weight: 2 },
];

/**
 * Points a freshly drawn hand wins: 0 unless exactly one Chance is showing
 * and the coin flip lands. The flip is only rolled for a qualifying hand.
 */
export function drawChancePointsGain(
  cards: readonly string[],
  rng: Rng = defaultRng
): number {
  const chanceCount = cards.filter((symbol) => symbol === "Chance").length;

  if (chanceCount !== 1) return 0;
  if (!chance(CHANCE_POINTS_WIN_RATE, rng)) return 0;

  return pickWeighted(CHANCE_POINTS_TIERS, rng).points;
}
