import {
  battleResultOdds as configuredBattleResultOdds,
  visualPatternsByResult as configuredVisualPatternsByResult,
} from "@/lib/game-config/generated";
import { patchConfig } from "@/lib/game-config/patchConfig";
import {
  chance,
  defaultRng,
  pickIndex,
  pickWeighted,
  shuffle,
  type Rng,
} from "@/lib/battle-pixi/core/rng";

export type BattleCardSymbol =
  | "Attack"
  | "Defense"
  | "Coin"
  | "Reply"
  | "Bar"
  | "Chance"
  | "Empty";

export type BattleOutcome =
  | "Attack"
  | "Defense"
  | "Coin"
  | "Reply"
  | "Bar"
  | "SingleChance"
  | "DoubleChance"
  | "TripleChance"
  | "Empty";

export type BattleResult = {
  result: BattleOutcome;
  cards: BattleCardSymbol[];
  targetSlot: 0 | 1 | 2;
  barChance?: {
    outcome: BarChanceOutcome;
    tone: BarChanceTone;
    scope: "battle" | "bonus";
    freeze: boolean;
    freezeDelayMs: number;
    bonusType: "regular" | "super" | "superMax";
  };
};

export type BarChanceOutcome = "success" | "fake";
export type BarChanceTone = "blue" | "green" | "red";

export type DrawBattleResultOptions = {
  barChance?: "main" | "none";
  /**
   * Skips the BAR CHANCE roll and uses this outcome instead (main battle
   * only). Set by the dev overrides; production never passes it.
   */
  forcedBarOutcome?: BarChanceOutcome;
  barOdds?: {
    successChance: number;
    fakeChance: number;
  };
};

type WeightedBattleResult = {
  result: BattleOutcome;
  weight: number;
};

type WeightedPattern = {
  cards: readonly BattleCardSymbol[];
  weight: number;
};

const RESULT_WEIGHT_TOTAL = 1_000_000;

const battleResultOdds = configuredBattleResultOdds as readonly {
  result: BattleOutcome;
  odds: number;
}[];

/** Spreadsheet odds ("1 in N") expanded to weights, with Empty as the remainder. */
const baseBattleResultWeights: WeightedBattleResult[] = (() => {
  const fixedWeights = battleResultOdds.map((item) => ({
    result: item.result,
    weight: Math.round(RESULT_WEIGHT_TOTAL / item.odds),
  }));

  const fixedTotal = fixedWeights.reduce(
    (sum, item) => sum + item.weight,
    0
  );

  const emptyWeight = Math.max(
    0,
    RESULT_WEIGHT_TOTAL - fixedTotal
  );

  return [
    ...fixedWeights,
    {
      result: "Empty",
      weight: emptyWeight,
    },
  ];
})();

/**
 * The spreadsheet odds as percentage shares, ignoring any debug pins. Exposed
 * for the admin panel so an override can be shown next to the value it is
 * replacing -- `generated.ts` is rebuilt from the xlsx and must not be edited,
 * so the sheet figure is read-only reference, never an input.
 */
export function getBaselineResultShares(): Record<string, number> {
  const shares: Record<string, number> = {};

  for (const item of baseBattleResultWeights) {
    shares[item.result] = (item.weight / RESULT_WEIGHT_TOTAL) * 100;
  }

  return shares;
}

/** Outcomes in the order the admin panel lists them: most common first. */
export function getBattleOutcomeOrder(): string[] {
  return [...baseBattleResultWeights]
    .sort((a, b) => b.weight - a.weight)
    .map((item) => item.result);
}

/**
 * Applies any debug probability pins. A pinned outcome gets exactly its
 * requested share; the rest are scaled proportionally into what remains, so
 * their odds relative to each other are untouched and the total still sums to
 * one. Read per draw so the admin panel's runtime overrides take effect.
 */
export function getBattleResultWeights(): WeightedBattleResult[] {
  const pinned = patchConfig.debug.forceResultProbability ?? {};
  const pinnedResults = Object.keys(pinned);

  if (pinnedResults.length === 0) return baseBattleResultWeights;

  const pinnedShare = Math.min(
    1,
    pinnedResults.reduce((sum, key) => sum + Math.max(0, pinned[key]), 0)
  );

  const restWeight = baseBattleResultWeights
    .filter((item) => !pinnedResults.includes(item.result))
    .reduce((sum, item) => sum + item.weight, 0);

  const restScale =
    restWeight > 0 ? ((1 - pinnedShare) * RESULT_WEIGHT_TOTAL) / restWeight : 0;

  return baseBattleResultWeights.map((item) =>
    pinnedResults.includes(item.result)
      ? {
          result: item.result,
          weight: Math.max(0, pinned[item.result]) * RESULT_WEIGHT_TOTAL,
        }
      : { result: item.result, weight: item.weight * restScale }
  );
}

export function pickBattleResult(rng: Rng = defaultRng): BattleOutcome {
  return pickWeighted(getBattleResultWeights(), rng).result;
}

function pickBattleResultWithoutBar(rng: Rng = defaultRng): BattleOutcome {
  return pickWeighted(
    getBattleResultWeights().filter((item) => item.result !== "Bar"),
    rng
  ).result;
}
// Fisher–Yates. Only the BAR fake hand (BAR / BAR / EMPTY) is shuffled; every
// configured hand keeps its order (see generateCardsFromResult).
function shuffleCards(
  cards: readonly BattleCardSymbol[],
  rng: Rng = defaultRng
): BattleCardSymbol[] {
  return shuffle(cards, rng);
}

const visualPatternsByResult =
  configuredVisualPatternsByResult as Record<
    BattleOutcome,
    readonly WeightedPattern[]
  >;

export function generateTargetSlot(rng: Rng = defaultRng): 0 | 1 | 2 {
  return pickIndex(3, rng) as 0 | 1 | 2;
}

export function generateCardsFromResult(
  result: BattleOutcome,
  rng: Rng = defaultRng
): BattleCardSymbol[] {
  const patterns = visualPatternsByResult[result];
  const selectedPattern = pickWeighted(patterns, rng);

  // Every hand is shown exactly in the order game-config.xlsx gives it: the
  // order is the designed "出目" the player learns to read, like a slot
  // machine's reel stops. To change where a card lands, edit the pattern
  // there; do not shuffle here. (Attack/Chance/Coin hands used to be shuffled,
  // and the old sort-based shuffle leaned towards the middle slot by accident.)
  // The target slot is drawn separately and uniformly, so the order never
  // changes the chance that a symbol lands on target.
  return [...selectedPattern.cards];
}

// PRESENTATION ROLL: the BAR CHANCE colour, weighted by the outcome.
function pickBarTone(
  outcome: BarChanceOutcome,
  rng: Rng = defaultRng
): BarChanceTone {
  const weights =
    outcome === "success"
      ? { blue: 10, green: 30, red: 90 }
      : { blue: 80, green: 50, red: 5 };
  const entries = Object.entries(weights) as [BarChanceTone, number][];
  return pickWeighted(
    entries.map(([tone, weight]) => ({ tone, weight })),
    rng
  ).tone;
}

export function createBarChanceResult(
  outcome: BarChanceOutcome,
  scope: "battle" | "bonus",
  targetSlot?: 0 | 1 | 2,
  rng: Rng = defaultRng
): BattleResult {
  // Same draw order as before: target slot, freeze, bonus type, cards, tone,
  // freeze delay.
  const slot = targetSlot ?? generateTargetSlot(rng);
  const freeze = scope === "battle" && outcome === "success" && chance(0.5, rng);
  const bonusType = freeze
    ? chance(0.6, rng)
      ? "super"
      : "superMax"
    : "regular";

  return {
    result: outcome === "success" ? "Bar" : "Empty",
    cards:
      outcome === "success"
        ? ["Bar", "Bar", "Bar"]
        : shuffleCards(["Bar", "Bar", "Empty"], rng),
    targetSlot: slot,
    barChance: {
      outcome,
      tone: pickBarTone(outcome, rng),
      scope,
      freeze,
      freezeDelayMs: freeze ? rng() * 2000 : 0, // PRESENTATION ROLL
      bonusType,
    },
  };
}

function rollMainBarChance(
  odds: DrawBattleResultOptions["barOdds"] = {
    successChance: 1 / 128,
    fakeChance: 1 / 78,
  },
  rng: Rng = defaultRng
): BarChanceOutcome | null {
  // Independent flags; when both land, the successful triple takes priority.
  const success = chance(odds.successChance, rng);
  const fake = chance(odds.fakeChance, rng);
  return success ? "success" : fake ? "fake" : null;
}

export function drawBattleResult(
  options: DrawBattleResultOptions = { barChance: "main" },
  rng: Rng = defaultRng
): BattleResult {
  const barOutcome =
    options.barChance === "none"
      ? null
      : options.forcedBarOutcome ?? rollMainBarChance(options.barOdds, rng);

  if (barOutcome) return createBarChanceResult(barOutcome, "battle", undefined, rng);

  // BAR is governed solely by the dedicated flags above. Excluding the legacy
  // spreadsheet BAR weight prevents an unannounced second path to triple BAR.
  const result = pickBattleResultWithoutBar(rng);

  return {
    result,
    cards: generateCardsFromResult(result, rng),
    targetSlot: generateTargetSlot(rng),
  };
}
