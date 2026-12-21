// The browser side of resolveTurn: reads the stores into a TurnSnapshot and
// adds the dev overrides, so core/turnResolver.ts stays pure.

import {
  resolveTurn,
  simulateTurns,
  type TurnDevEnv,
  type TurnOutcome,
  type TurnSnapshot,
} from "@/lib/battle-pixi/core/turnResolver";
import {
  resolveBonusTurn,
  simulateBonusTurns,
  type BonusTurnOutcome,
  type BonusTurnSnapshot,
} from "@/lib/battle-pixi/core/bonusTurnResolver";
import { createRng, defaultRng, type Rng } from "@/lib/battle-pixi/core/rng";
import { readDevOverrideEnv } from "@/lib/battle-pixi/devOverrideEnv";
import { getAttackFakeoutState } from "@/lib/battle-pixi/state/attackFakeoutStore";
import {
  getDefenseShieldState,
  readForcedShieldGrade,
  readForcedShieldSurvival,
} from "@/lib/battle-pixi/state/defenseShieldStore";
import { getEnemyAttackCounter } from "@/lib/battle-pixi/state/enemyAttackCounterStore";
import {
  getEnemyAttackModeTurnsLeft,
  getEnemyFatalShieldResolution,
  isEnemyAttackModeActive,
} from "@/lib/battle-pixi/state/enemyAttackModeStore";
import { getPlayerFatalSnapshot } from "@/lib/battle-pixi/state/fatalModeStore";
import { getCurrentPlayerBattleCard } from "@/lib/battle-pixi/state/playerBattleCardStore";
import { getPlayerWinRateForRound } from "@/lib/battle-pixi/state/playerWinRateStore";
import { isResurrectionArmed } from "@/lib/battle-pixi/state/resurrectionStore";
import { getCurrentRound } from "@/lib/battle-pixi/state/roundStore";

/** The live state a main-battle draw press depends on. */
export function readTurnSnapshot(options: {
  barOdds?: TurnSnapshot["barOdds"];
  enemyDefeatPending: boolean;
}): TurnSnapshot {
  const card = getCurrentPlayerBattleCard();
  const round = getCurrentRound();
  const fatal = getPlayerFatalSnapshot();
  const fakeout = getAttackFakeoutState();
  const shield = getDefenseShieldState();

  return {
    barOdds: options.barOdds,
    player: {
      rarity: card?.rarity,
      name: card?.name,
      winRate: getPlayerWinRateForRound(card?.name ?? "", round),
    },
    round,
    fatal: {
      gamesLeft: fatal.gamesLeft,
      hit: fatal.hit,
      guaranteedBonusType: fatal.guaranteedBonusType,
    },
    enemy: {
      active: isEnemyAttackModeActive(),
      turnsLeft: getEnemyAttackModeTurnsLeft(),
      attackCounter: getEnemyAttackCounter(),
      heldShield: getEnemyFatalShieldResolution(),
    },
    shield: { grade: shield.grade, round: shield.round },
    fakeout: {
      active: fakeout.active,
      gamesPlayed: fakeout.gamesPlayed,
      buildupGames: fakeout.buildupGames,
      predeterminedSuccess: fakeout.predeterminedSuccess,
    },
    resurrectionArmed: isResurrectionArmed(),
    enemyDefeatPending: options.enemyDefeatPending,
  };
}

/** Null in a production build or outside the browser: no overrides. */
function readTurnDevEnv(): TurnDevEnv | null {
  const env = readDevOverrideEnv();
  if (!env) return null;
  return {
    ...env,
    forcedShieldGrade: readForcedShieldGrade(),
    forcedShieldSurvival: readForcedShieldSurvival(),
  };
}

/** The turn the game plays: every result lottery, plus dev overrides in dev. */
export function resolveTurnForPlay(snapshot: TurnSnapshot, rng: Rng = defaultRng): TurnOutcome {
  return resolveTurn(snapshot, rng, readTurnDevEnv());
}

/** A bonus draw the game plays: every result lottery, plus dev overrides in dev. */
export function resolveBonusTurnForPlay(
  snapshot: BonusTurnSnapshot,
  rng: Rng = defaultRng
): BonusTurnOutcome {
  return resolveBonusTurn(snapshot, rng, readDevOverrideEnv());
}

// Dev-only console helper: `__simulateTurns(200000, 1)` plays that many
// independent turns from the current battle state with a seeded generator
// (same seed, same numbers). It does not touch the game.
if (typeof window !== "undefined" && process.env.NODE_ENV !== "production") {
  (
    window as Window & {
      __simulateTurns?: (turns?: number, seed?: number) => ReturnType<typeof simulateTurns>;
    }
  ).__simulateTurns = (turns = 200000, seed = 1) => {
    const env = readTurnDevEnv();
    // The first-draw pin belongs to the real game; a simulation must not spend it.
    const simEnv = env ? { ...env, takeFirstDrawPin: undefined } : null;
    return simulateTurns(
      turns,
      createRng(seed),
      readTurnSnapshot({ enemyDefeatPending: false }),
      simEnv,
      seed
    );
  };

  // `__simulateBonusTurns(200000, 1)`: bonus grade, BAR reset, chest and
  // nested-loop shares from a seeded generator.
  (
    window as Window & {
      __simulateBonusTurns?: (turns?: number, seed?: number) => ReturnType<typeof simulateBonusTurns>;
    }
  ).__simulateBonusTurns = (turns = 200000, seed = 1) => {
    const env = readDevOverrideEnv();
    return simulateBonusTurns(turns, seed, env ? { ...env, takeFirstDrawPin: undefined } : null);
  };
}
