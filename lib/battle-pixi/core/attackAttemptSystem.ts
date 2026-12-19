export type AttackAttemptResult = {
  success: boolean;
  rate: number;
};

import { defaultRng, type Rng } from "@/lib/battle-pixi/core/rng";

export function rollAttackAttempt(
  rate: number,
  rng: Rng = defaultRng
): AttackAttemptResult {
  const roll = rng() * 100;

  return {
    success: roll < rate,
    rate,
  };
}