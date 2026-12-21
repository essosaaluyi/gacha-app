// The result lotteries of one bonus draw, decided before anything is drawn:
// the hand, the bonus grade (opening), the BAR reset event and the chest
// (classic bonus game), and the nested-loop payout. The bonus handlers apply
// the outcome in their original order and only roll presentation (chest tone).
//
// Same rule as resolveTurn: each branch rolls the same lotteries, the same
// number of times, in the same order as the handlers did, so the odds and the
// default-RNG sequence are unchanged.

import {
  rollBarResetEvent,
  type BarResetEvent,
} from "@/lib/battle-pixi/core/barResetLottery";
import { rollBonusType, type BonusType } from "@/lib/battle-pixi/core/bonusTypeLottery";
import {
  drawBattleResultWithDevOverrides,
  type DevOverrideEnv,
} from "@/lib/battle-pixi/core/devOverrides";
import {
  isNestedTriggerOutcome,
  rollNestedChancePoints,
} from "@/lib/battle-pixi/core/nestedBonusLottery";
import {
  createBarChanceResult,
  type BattleCardSymbol,
  type BattleResult,
} from "@/lib/battle-pixi/core/resultLottery";
import { chance, createRng, defaultRng, type Rng } from "@/lib/battle-pixi/core/rng";
import { bonusRewards } from "@/lib/game-config/generated";
import { patchConfig } from "@/lib/game-config/patchConfig";

export type BonusTurnSnapshot =
  /** The opening deal. `forcedGrade` is the dev/BAR-freeze grade already taken from the store. */
  | { mode: "opening"; forcedGrade: BonusType | null }
  /** A classic bonus game. */
  | { mode: "bonus" }
  /** A nested-bonus game, in the main loop or the nested one. */
  | { mode: "nested"; inNested: boolean }
  /** A draw outside both phases: the hand alone. */
  | { mode: "plain" };

export type BonusChest = { opened: boolean; points: number; video: string };

export type BonusNestedResolution = {
  hasChance: boolean;
  inNested: boolean;
  points: number;
  isTrigger: boolean;
};

export type BonusTurnOutcome = {
  /** The hand as drawn. */
  battle: BattleResult;
  /** The hand the table shows: a BAR reset / fake hand, or the drawn hand with Bars stripped. */
  shown: BattleResult;
  grade: BonusType | null;
  barEvent: BarResetEvent | null;
  chest: BonusChest | null;
  nested: BonusNestedResolution | null;
};

function bonusReward(result: string) {
  return bonusRewards[result as keyof typeof bonusRewards] ?? bonusRewards.Attack;
}

export function resolveBonusTurn(
  snapshot: BonusTurnSnapshot,
  rng: Rng = defaultRng,
  env: DevOverrideEnv | null = null
): BonusTurnOutcome {
  const battle = drawBattleResultWithDevOverrides({ barChance: "none" }, rng, env);
  const outcome: BonusTurnOutcome = {
    battle,
    shown: battle,
    grade: null,
    barEvent: null,
    chest: null,
    nested: null,
  };
  const hasChance = battle.cards.includes("Chance");

  if (snapshot.mode === "plain") return outcome;

  if (snapshot.mode === "opening") {
    outcome.grade = snapshot.forcedGrade ?? rollBonusType(hasChance, rng);
    return outcome;
  }

  if (snapshot.mode === "nested") {
    outcome.nested = {
      hasChance,
      inNested: snapshot.inNested,
      points: snapshot.inNested
        ? hasChance
          ? rollNestedChancePoints(rng)
          : patchConfig.nestedBonus.nestedMinPoints
        : 0,
      isTrigger: snapshot.inNested ? false : isNestedTriggerOutcome(battle.result),
    };
    return outcome;
  }

  // Classic bonus game: the BAR reset lottery governs every Bar on the table.
  const barEvent = rollBarResetEvent(rng);
  outcome.barEvent = barEvent;

  if (barEvent === "real" || barEvent === "fake") {
    outcome.shown = createBarChanceResult(
      barEvent === "real" ? "success" : "fake",
      "bonus",
      battle.targetSlot,
      rng
    );
    return outcome;
  }

  // Normal reward: strip any naturally drawn Bar so it cannot read as a reset.
  const cards: BattleCardSymbol[] = battle.cards.map((card) => (card === "Bar" ? "Coin" : card));
  const result = battle.result === "Bar" ? "Coin" : battle.result;
  outcome.shown = { result, cards, targetSlot: battle.targetSlot };

  // Treasure chest: the hand decides what is inside, the ally's attack whether it opens.
  const reward = bonusReward(result);
  outcome.chest = {
    opened: chance(patchConfig.bonusChest.openRate, rng),
    points: reward.points,
    video: reward.video,
  };
  return outcome;
}

export type BonusSimulation = {
  turns: number;
  seed: number;
  gradeShares: Record<string, number>;
  barEventShares: Record<string, number>;
  chestOpenPct: number;
  chestPointsPerGame: number;
  nestedPointsPerGame: number;
  nestedTriggerPct: number;
};

const pct = (count: number, total: number) =>
  total > 0 ? Math.round((count / total) * 100000) / 1000 : 0;

/** Plays n bonus draws of each kind from one seed and reports the result shares. */
export function simulateBonusTurns(
  turns: number,
  seed: number,
  env: DevOverrideEnv | null = null
): BonusSimulation {
  const rng = createRng(seed);
  const grades: Record<string, number> = {};
  const barEvents: Record<string, number> = {};
  let chestGames = 0;
  let chestOpened = 0;
  let chestPoints = 0;
  let nestedPoints = 0;
  let nestedTriggers = 0;

  for (let i = 0; i < turns; i += 1) {
    const opening = resolveBonusTurn({ mode: "opening", forcedGrade: null }, rng, env);
    grades[opening.grade!] = (grades[opening.grade!] ?? 0) + 1;

    const game = resolveBonusTurn({ mode: "bonus" }, rng, env);
    barEvents[game.barEvent!] = (barEvents[game.barEvent!] ?? 0) + 1;
    if (game.chest) {
      chestGames += 1;
      if (game.chest.opened) {
        chestOpened += 1;
        chestPoints += game.chest.points;
      }
    }

    const main = resolveBonusTurn({ mode: "nested", inNested: false }, rng, env);
    if (main.nested?.isTrigger) nestedTriggers += 1;
    const nested = resolveBonusTurn({ mode: "nested", inNested: true }, rng, env);
    nestedPoints += nested.nested?.points ?? 0;
  }

  const shares = (counts: Record<string, number>) =>
    Object.fromEntries(Object.entries(counts).map(([key, count]) => [key, pct(count, turns)]));

  return {
    turns,
    seed,
    gradeShares: shares(grades),
    barEventShares: shares(barEvents),
    chestOpenPct: pct(chestOpened, chestGames),
    chestPointsPerGame: Math.round((chestPoints / turns) * 1000) / 1000,
    nestedPointsPerGame: Math.round((nestedPoints / turns) * 1000) / 1000,
    nestedTriggerPct: pct(nestedTriggers, turns),
  };
}
