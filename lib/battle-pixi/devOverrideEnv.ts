// The browser side of the battle's dev overrides: the one place that reads
// window.location and NODE_ENV for them. core/devOverrides.ts stays pure.

import {
  drawBattleResultWithDevOverrides,
  type DevOverrideEnv,
} from "@/lib/battle-pixi/core/devOverrides";
import {
  generateCardsFromResult,
  pickBattleResult,
  type BattleResult,
  type DrawBattleResultOptions,
} from "@/lib/battle-pixi/core/resultLottery";
import { defaultRng, type Rng } from "@/lib/battle-pixi/core/rng";
import { patchConfig } from "@/lib/game-config/patchConfig";

function isDevBrowser() {
  return typeof window !== "undefined" && process.env.NODE_ENV !== "production";
}

/** patchConfig.debug.devFirstDrawChanceOnTarget fires once per page load. */
let firstDrawPinned = false;

function takeFirstDrawPin() {
  if (firstDrawPinned || !patchConfig.debug.devFirstDrawChanceOnTarget) return false;
  firstDrawPinned = true;
  return true;
}

/** Null in a production build or outside the browser: no overrides. */
export function readDevOverrideEnv(): DevOverrideEnv | null {
  if (!isDevBrowser()) return null;

  return {
    query: new URLSearchParams(window.location.search),
    attackOnTargetRate: patchConfig.debug.devAttackOnTargetRate,
    takeFirstDrawPin,
  };
}

/** The draw the game makes: the real lottery, plus dev overrides in dev. */
export function drawBattleResultForPlay(
  options: DrawBattleResultOptions = { barChance: "main" },
  rng: Rng = defaultRng
): BattleResult {
  return drawBattleResultWithDevOverrides(options, rng, readDevOverrideEnv());
}

// Dev-only console helper: `__sampleBattleOdds(20000)` reports the live
// outcome distribution, including any debug probability pins. (Moved here
// from core/resultLottery.ts; registered when the battle loads this module.)
if (isDevBrowser()) {
  (
    window as Window & {
      __sampleBattleOdds?: (runs?: number) => Record<string, string>;
    }
  ).__sampleBattleOdds = (runs = 20000) => {
    const counts: Record<string, number> = {};
    let handsWithOneChance = 0;

    for (let i = 0; i < runs; i += 1) {
      const result = pickBattleResult();
      counts[result] = (counts[result] ?? 0) + 1;

      const cards = generateCardsFromResult(result);
      if (cards.filter((card) => card === "Chance").length === 1) {
        handsWithOneChance += 1;
      }
    }

    const pct = (n: number) => `${((100 * n) / runs).toFixed(2)}%`;
    const report: Record<string, string> = {};

    Object.keys(counts)
      .sort()
      .forEach((key) => {
        report[key] = pct(counts[key]);
      });

    report["** hands with exactly one Chance **"] = pct(handsWithOneChance);
    return report;
  };
}
