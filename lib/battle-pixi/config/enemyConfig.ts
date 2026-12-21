import { defaultRng, type Rng } from "@/lib/battle-pixi/core/rng";
import {
  battleEnemies as configuredBattleEnemies,
  enemySelectionGroups,
} from "@/lib/game-config/generated";
import { currentCardFrontImage } from "@/lib/cards/cardAssets";

export type EnemyId =
  | 1 | 2 | 3 | 4 | 5 | 6 | 7
  | 8 | 9 | 10 | 11 | 12 | 13;

export type BattleEnemy = {
  id: EnemyId;
  name: string;
  image: string;
  attackCounter: number;
};

export const battleEnemies = Object.fromEntries(
  Object.values(configuredBattleEnemies).map(enemy => [enemy.id, { ...enemy, image: currentCardFrontImage(enemy.image) }]),
) as Record<EnemyId, BattleEnemy>;

export const NORMAL_BATTLE_ROUNDS = 5;
export type NormalBattleRounds = 5 | 10;

export function formatBattleRoundLabel(round: number, normalRounds: NormalBattleRounds = NORMAL_BATTLE_ROUNDS) {
  return round <= normalRounds
    ? `ROUND ${String(round).padStart(2, "0")}`
    : `ROUND EXTRA ${round - normalRounds}`;
}

function pickRandom<T>(items: readonly T[], rng: Rng = defaultRng): T {
  return items[Math.floor(rng() * items.length)];
}

function weightedPick<T>(
  groups: readonly { weight: number; items: readonly T[] }[],
  rng: Rng = defaultRng
): T {
  const validGroups = groups.filter((group) => group.items.length > 0 && group.weight > 0);
  const total = validGroups.reduce((sum, group) => sum + group.weight, 0);

  let roll = rng() * total;

  for (const group of validGroups) {
    roll -= group.weight;

    if (roll <= 0) {
      return pickRandom(group.items, rng);
    }
  }

  return pickRandom(validGroups[validGroups.length - 1].items, rng);
}

function removePicked(ids: readonly EnemyId[], pickedEnemyIds: readonly EnemyId[]) {
  return ids.filter((id) => !pickedEnemyIds.includes(id));
}

// PRESENTATION ROLL: which enemy appears. The odds of a turn do not depend on
// the enemy (win rates are per player card); 要確認 if enemies ever get stats.
export function pickEnemyForRound(
  round: number,
  pickedEnemyIds: EnemyId[],
  normalRounds: NormalBattleRounds = NORMAL_BATTLE_ROUNDS,
  rng: Rng = defaultRng
): BattleEnemy {
  if (round > normalRounds) {
    const pickedExtraId = weightedPick<EnemyId>(
      enemySelectionGroups
        .filter((group) => group.phase === "extra")
        .map((group) => ({
          weight: group.weight,
          items: group.enemyIds as readonly EnemyId[],
        })),
      rng
    );

    return battleEnemies[pickedExtraId];
  }

  // Retain the existing first/fifth-round chance stages and the old tenth
  // stage for runs saved before the five-battle change.
  const isChanceRound = [1, 5, normalRounds].includes(round);
  const phase = isChanceRound ? "chance" : "normal";

  const phaseGroups = enemySelectionGroups.filter((group) => group.phase === phase);
  const unusedGroups = phaseGroups
      .map((group) => ({
        weight: group.weight,
        items: removePicked(group.enemyIds as readonly EnemyId[], pickedEnemyIds),
      }));
  // A legacy or malformed history can exhaust every normal candidate. Reuse
  // the same phase's pool in that case, preserving its weights and avoiding
  // an undefined opponent. EXTRA already allows repetition.
  const pickedId = weightedPick<EnemyId>(unusedGroups.some((group) => group.items.length > 0)
    ? unusedGroups
    : phaseGroups.map((group) => ({ weight: group.weight, items: group.enemyIds as readonly EnemyId[] })), rng);

  return battleEnemies[pickedId];
}
