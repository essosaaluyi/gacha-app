import { defaultRng, type Rng } from "@/lib/battle-pixi/core/rng";
import type { BattleResult } from "@/lib/battle-pixi/core/resultLottery";
import { drawBattleResultForPlay } from "@/lib/battle-pixi/devOverrideEnv";
import { evaluateResult } from "@/lib/battle-pixi/core/evaluateResult";

/**
 * The cut-in shown when a 子役 (any hand but Empty) is drawn inside the
 * player's Fatal Mode. Owner decision, 2026-11-26.
 *
 * Every 子役 shows one, white at the least. Its colour is an expectancy: the
 * share of hands showing that colour whose attack lands ("当たり" = this
 * hand registers a Fatal Mode hit).
 *
 *   white 40%   blue 55%   green 70%   red 90%   rainbow 100% (never lies)
 *
 * Red and rainbow stay rare, as on a slot machine: for an R card about 11% and
 * 6% of 子役. See docs/fatal-cut-in-odds.md for the full table.
 *
 * Presentation only: the hit is decided by the stage before this is rolled,
 * and nothing here changes it.
 */
export type FatalCutInTier = "white" | "blue" | "green" | "red" | "rainbow";

export const FATAL_CUT_IN_TIERS: FatalCutInTier[] = ["white", "blue", "green", "red", "rainbow"];

/** What each colour means: P(hit | this colour). */
export const FATAL_CUT_IN_RELIABILITY: Record<FatalCutInTier, number> = {
  white: 0.4,
  blue: 0.55,
  green: 0.7,
  red: 0.9,
  rainbow: 1,
};

/**
 * How often each colour shows among 子役, in percent, at two hit rates.
 *
 * Every 子役 shows a colour, so the colours' reliabilities have to average out
 * to the hit rate itself: a card that lands more attacks must show higher
 * colours more often, or white would quietly mean more than 40% for it. The
 * hit rate runs from about 54% (W RATE 5) to 71% (W RATE 100), so the shares
 * are blended between these two anchors by the card's own hit rate. Each
 * anchor satisfies sum(share x reliability) = its hit rate exactly, which is
 * what keeps every colour's expectancy fixed for any card in between.
 */
const LOW_ANCHOR = { hitRate: 0.5, share: { white: 62, blue: 20, green: 11, red: 5, rainbow: 2 } };
const HIGH_ANCHOR = { hitRate: 0.75, share: { white: 13, blue: 14, green: 28, red: 25, rainbow: 20 } };

export type FatalCutInRow = {
  tier: FatalCutInTier;
  reliability: number;
  /** Share among all 子役. */
  share: number;
  /** Share among 子役 that hit. */
  onHit: number;
  /** Share among 子役 that miss. */
  onMiss: number;
};

/** The full table for a card whose 子役 hit at `hitRate`. */
export function fatalCutInTable(hitRate: number): FatalCutInRow[] {
  const span = HIGH_ANCHOR.hitRate - LOW_ANCHOR.hitRate;
  const t = Math.min(1, Math.max(0, (hitRate - LOW_ANCHOR.hitRate) / span));
  const rows = FATAL_CUT_IN_TIERS.map((tier) => {
    const share = (LOW_ANCHOR.share[tier] * (1 - t) + HIGH_ANCHOR.share[tier] * t) / 100;
    const reliability = FATAL_CUT_IN_RELIABILITY[tier];
    return { tier, reliability, share, hit: share * reliability, miss: share * (1 - reliability) };
  });
  const hitTotal = rows.reduce((sum, row) => sum + row.hit, 0);
  const missTotal = rows.reduce((sum, row) => sum + row.miss, 0);
  return rows.map(({ tier, reliability, share, hit, miss }) => ({
    tier,
    reliability,
    share,
    onHit: hitTotal > 0 ? hit / hitTotal : 0,
    onMiss: missTotal > 0 ? miss / missTotal : 0,
  }));
}

/** A 子役: anything but an Empty hand. */
export function isFatalChildRole(result: BattleResult) {
  return result.result !== "Empty";
}

/**
 * The chance this hand registers a Fatal Mode hit, before the attack roll.
 * Mirrors the stage's fatal branch in BattlePixiStage.tsx.
 */
export function fatalHandHitChance(result: BattleResult, evaluation: ReturnType<typeof evaluateResult>) {
  if (result.barChance?.scope === "battle" && result.barChance.outcome === "success") return 1;
  if (evaluation.attackOnTarget || evaluation.attackOffTarget) return evaluation.attackCardRate / 100;
  if (evaluation.chanceAttack) return Math.min(1, evaluation.chanceAttackRate / 100);
  return result.result === "Bar" || result.result === "Reply" || result.result === "Defense" ? 1 : 0;
}

const HIT_RATE_SAMPLES = 60000;
const hitRates = new Map<string, number>();

/**
 * How often this card's 子役 hit in Fatal Mode, measured on the live result
 * lottery (so a debug pin or an odds change is picked up, as in drawTell.ts).
 * Uses each hand's expected hit chance rather than rolling it, so the
 * estimate is steady. Cached per card and W RATE; ~30 ms the first time.
 */
export function fatalChildHitRate(cardId: string, tier: string, winRate: number) {
  const key = `${cardId}:${tier}:${winRate}`;
  const cached = hitRates.get(key);
  if (cached !== undefined) return cached;
  let children = 0;
  let hits = 0;
  for (let i = 0; i < HIT_RATE_SAMPLES; i += 1) {
    const result = drawBattleResultForPlay({ barChance: "main" });
    if (!isFatalChildRole(result)) continue;
    children += 1;
    hits += fatalHandHitChance(result, evaluateResult(result, tier, cardId, winRate));
  }
  const rate = children > 0 ? hits / children : LOW_ANCHOR.hitRate;
  hitRates.set(key, rate);
  return rate;
}

/**
 * The colour for this hand, or null when it is not a 子役. `hit` is the
 * stage's own decision for this hand; `hitRate` is fatalChildHitRate().
 */
// PRESENTATION ROLL
export function rollFatalCutIn(result: BattleResult, hit: boolean, hitRate: number, random: Rng = defaultRng): FatalCutInTier | null {
  if (!isFatalChildRole(result)) return null;
  const rows = fatalCutInTable(hitRate);
  let roll = random();
  for (const row of rows) {
    roll -= hit ? row.onHit : row.onMiss;
    if (roll < 0) return row.tier;
  }
  // Rounding left a sliver: the last colour this side can show.
  return [...rows].reverse().find((row) => (hit ? row.onHit : row.onMiss) > 0)?.tier ?? "white";
}
