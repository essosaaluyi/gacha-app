// Development-only overrides of the battle draw, kept out of the lottery.
//
// These used to live inside drawBattleResult and read the page URL and the
// build mode directly. They now take everything as input, so core/ stays
// free of browser and build checks: the caller decides whether overrides are
// on (see lib/battle-pixi/devOverrideEnv.ts, which returns null in a
// production build and outside the browser).
//
// URL switches (dev builds only):
//   ?defense-shield=true  every draw is triple Defense, target slot 2
//   ?reply-frame=true     every draw is triple Reply, target slot 2
//   ?triple-chance=true   every draw is triple Chance, target slot 2
//   ?attack-target=true   every draw is an Attack hand with Attack on target
//   ?bar-chance=success|fake  the main battle's BAR CHANCE roll is replaced
// patchConfig.debug.devFirstDrawChanceOnTarget makes the first main-battle
// draw of a page load a SingleChance hand with the Chance on target, and
// patchConfig.debug.devAttackOnTargetRate forces that share of main-battle
// draws to an Attack-on-target hand.
//
// The order and the random draws are the same as before the move: forced
// hands first, then the first-draw pin, then the attack-on-target roll (both
// main battle only), then the normal draw with the forced BAR outcome.

import {
  drawBattleResult,
  generateCardsFromResult,
  type BarChanceOutcome,
  type BattleResult,
  type DrawBattleResultOptions,
} from "@/lib/battle-pixi/core/resultLottery";
import { chance, defaultRng, type Rng } from "@/lib/battle-pixi/core/rng";

export type DevOverrideQuery = { get(name: string): string | null };

export type DevOverrideEnv = {
  query: DevOverrideQuery;
  /** Share of main-battle draws forced to an Attack-on-target hand. */
  attackOnTargetRate: number;
  /**
   * True once (then false) when the first-draw Chance pin should fire. Asked
   * only for a main-battle draw that no URL switch has fixed, so the pin is
   * spent exactly where it was before the move.
   */
  takeFirstDrawPin?: () => boolean;
};

function attackOnTargetHand(rng: Rng): BattleResult {
  const cards = generateCardsFromResult("Attack", rng);
  return {
    result: "Attack",
    cards,
    targetSlot: Math.max(0, cards.indexOf("Attack")) as 0 | 1 | 2,
  };
}

/** A hand fixed by a URL switch, or null when none is set. */
export function forcedHandFromQuery(
  query: DevOverrideQuery,
  rng: Rng = defaultRng
): BattleResult | null {
  if (query.get("defense-shield") === "true") {
    return { result: "Defense", cards: ["Defense", "Defense", "Defense"], targetSlot: 1 };
  }

  if (query.get("reply-frame") === "true") {
    return { result: "Reply", cards: ["Reply", "Reply", "Reply"], targetSlot: 1 };
  }

  if (query.get("triple-chance") === "true") {
    return { result: "TripleChance", cards: ["Chance", "Chance", "Chance"], targetSlot: 1 };
  }

  if (query.get("attack-target") === "true") return attackOnTargetHand(rng);

  return null;
}

export function forcedBarOutcomeFromQuery(
  query: DevOverrideQuery
): BarChanceOutcome | undefined {
  const forced = query.get("bar-chance");
  return forced === "success" || forced === "fake" ? forced : undefined;
}

/**
 * drawBattleResult with the dev overrides applied. With `env` null (production,
 * or no browser) this is exactly drawBattleResult.
 */
export function drawBattleResultWithDevOverrides(
  options: DrawBattleResultOptions = { barChance: "main" },
  rng: Rng = defaultRng,
  env: DevOverrideEnv | null = null
): BattleResult {
  if (!env) return drawBattleResult(options, rng);

  const forcedHand = forcedHandFromQuery(env.query, rng);
  if (forcedHand) return forcedHand;

  // Main battle only: the bonus draws keep measuring the real table.
  if (options.barChance !== "none" && env.takeFirstDrawPin?.()) {
    const cards = generateCardsFromResult("SingleChance", rng);
    return {
      result: "SingleChance",
      cards,
      targetSlot: Math.max(0, cards.indexOf("Chance")) as 0 | 1 | 2,
    };
  }

  if (options.barChance !== "none" && chance(env.attackOnTargetRate, rng)) {
    return attackOnTargetHand(rng);
  }

  const forcedBarOutcome =
    options.barChance === "none" ? undefined : forcedBarOutcomeFromQuery(env.query);

  return drawBattleResult(
    forcedBarOutcome ? { ...options, forcedBarOutcome } : options,
    rng
  );
}
