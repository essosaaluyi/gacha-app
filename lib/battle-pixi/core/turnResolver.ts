// One main-battle turn, decided before anything is drawn on screen.
//
// Like a pachislot's main board, resolveTurn makes every RESULT lottery of a
// draw press in one place -- the hand, the lone-Chance points, the attack
// rolls, the enemy's Fatal entry and the Defense shield -- and returns them as
// a TurnOutcome. BattlePixiStage applies the state changes in its usual
// order and only reads these values; presentation rolls stay with the stage.
//
// resolveTurn reads nothing but its snapshot (no stores, no window), so a
// seeded Rng replays a turn exactly. It walks the same branches as
// BattlePixiStage.startNewDraw and rolls exactly where the stage used to:
//
//   1. the hand (dev overrides applied when `env` is given)
//   2. lone-Chance points
//   3. Triple BAR (no roll): starts or feeds the player's Fatal Mode
//   4. a hidden resurrection win stops the evaluation (no roll)
//   5. an attack-fakeout game: the override attack roll, if the cycle is a miss
//   6. the enemy's Fatal entry, then its window (shield grade, shield survival)
//   7. the player's Fatal Mode attack roll
//   8. the ordinary attack roll (card, Chance or Empty target)
//   9. a triple Defense outside the enemy window: the shield grade
//
// The order of the rolls differs slightly from the stage's old order (some
// presentation rolls sat in between); every roll is independent, so the
// odds are unchanged.

import { patchConfig } from "@/lib/game-config/patchConfig";
import { rollAttackAttempt } from "@/lib/battle-pixi/core/attackAttemptSystem";
import { drawChancePointsGain } from "@/lib/battle-pixi/core/chancePointsLottery";
import {
  rollDefenseShieldGrade,
  rollDefenseShieldSurvival,
  type DefenseShieldGrade,
  type DefenseShieldResolution,
} from "@/lib/battle-pixi/core/defenseShieldLottery";
import {
  drawBattleResultWithDevOverrides,
  type DevOverrideEnv,
} from "@/lib/battle-pixi/core/devOverrides";
import { rollEnemyFatal } from "@/lib/battle-pixi/core/enemyFatalRoll";
import {
  evaluateResult,
  type EvaluatedBattleResult,
} from "@/lib/battle-pixi/core/evaluateResult";
import type { BattleResult } from "@/lib/battle-pixi/core/resultLottery";
import { defaultRng, type Rng } from "@/lib/battle-pixi/core/rng";

export type FatalBonusType = "regular" | "super" | "superMax";

/** The state a turn's lotteries depend on, read once before the draw. */
export type TurnSnapshot = {
  barOdds?: { successChance: number; fakeChance: number };
  player: { rarity?: string; name?: string; winRate: number };
  round: number;
  /** The player's Fatal Mode (fatalModeStore). */
  fatal: {
    gamesLeft: number;
    hit: boolean;
    guaranteedBonusType: FatalBonusType | null;
  };
  /** The enemy's attack window (enemyAttackModeStore + enemyAttackCounterStore). */
  enemy: {
    /** turnsLeft > 0 or a resolution is pending. */
    active: boolean;
    turnsLeft: number;
    attackCounter: number;
    /** A shield decision already held for the current window. */
    heldShield: DefenseShieldResolution | null;
  };
  /** The stored Defense shield (defenseShieldStore). */
  shield: { grade: DefenseShieldGrade | null; round: number | null };
  /** The attack fakeout cycle (attackFakeoutStore). */
  fakeout: {
    active: boolean;
    gamesPlayed: number;
    buildupGames: number;
    predeterminedSuccess: boolean;
  };
  resurrectionArmed: boolean;
  /** This draw is already set to defeat the enemy. */
  enemyDefeatPending: boolean;
};

export type TurnDevEnv = DevOverrideEnv & {
  forcedShieldGrade?: DefenseShieldGrade | null;
  forcedShieldSurvival?: "success" | "fail" | null;
};

export type AttackRollSource =
  | "attackCardOnTarget"
  | "attackCardOffTarget"
  | "chance"
  | "emptySlot";

export type TurnAttackRoll = { source: AttackRollSource; rate: number; success: boolean };

/** Every result lottery of one turn. No presentation is decided here. */
export type TurnOutcome = {
  battle: BattleResult;
  evaluation: EvaluatedBattleResult;
  chancePointsWon: number;
  tripleBarWin: boolean;
  /** Rolled in an attack-fakeout game whose cycle is still a miss. */
  fakeoutOverride: TurnAttackRoll | null;
  /** The enemy's Fatal entry roll (two independent decisions). */
  enemyFatalEntry: { attack: boolean; tease: boolean } | null;
  /** The grade a triple Defense earns this turn. */
  tripleDefenseGrade: DefenseShieldGrade | null;
  /** A stored shield's survival roll in the enemy's window. */
  enemyShield: DefenseShieldResolution | null;
  /** The attack roll inside the player's Fatal Mode. */
  fatalAttack: TurnAttackRoll | null;
  /** The ordinary attack roll. */
  attack: TurnAttackRoll | null;
};

function rollAttack(source: AttackRollSource, rate: number, rng: Rng): TurnAttackRoll {
  return { source, rate, success: rollAttackAttempt(rate, rng).success };
}

/** The ordinary attack roll the evaluation calls for, or null. */
function rollOrdinaryAttack(ev: EvaluatedBattleResult, rng: Rng): TurnAttackRoll | null {
  if (ev.attackOnTarget || ev.attackOffTarget) {
    return rollAttack(
      ev.attackOnTarget ? "attackCardOnTarget" : "attackCardOffTarget",
      ev.attackCardRate,
      rng
    );
  }
  if (ev.chanceAttack) return rollAttack("chance", ev.chanceAttackRate, rng);
  if (ev.emptySlotAttack) return rollAttack("emptySlot", ev.emptySlotAttackRate, rng);
  return null;
}

export function resolveTurn(
  snapshot: TurnSnapshot,
  rng: Rng = defaultRng,
  env: TurnDevEnv | null = null
): TurnOutcome {
  const battle = drawBattleResultWithDevOverrides(
    snapshot.barOdds ? { barChance: "main", barOdds: snapshot.barOdds } : { barChance: "main" },
    rng,
    env
  );
  const chancePointsWon = drawChancePointsGain(battle.cards, rng);
  const evaluation = evaluateResult(
    battle,
    snapshot.player.rarity,
    snapshot.player.name,
    snapshot.player.winRate
  );

  const outcome: TurnOutcome = {
    battle,
    evaluation,
    chancePointsWon,
    tripleBarWin: battle.barChance?.scope === "battle" && battle.barChance.outcome === "success",
    fakeoutOverride: null,
    enemyFatalEntry: null,
    tripleDefenseGrade: null,
    enemyShield: null,
    fatalAttack: null,
    attack: null,
  };

  const tripleDefense = battle.cards.every((symbol) => symbol === "Defense");
  const forcedGrade = env?.forcedShieldGrade ?? null;
  const forcedSurvival = env?.forcedShieldSurvival ?? null;

  // The player's Fatal Mode as the stage will see it after step 3.
  let fatalActive = snapshot.fatal.gamesLeft > 0;
  let fatalGamesLeft = snapshot.fatal.gamesLeft;
  let fatalHit = snapshot.fatal.hit;
  let guaranteedBonusType = snapshot.fatal.guaranteedBonusType;
  let stop = false;

  // 3. Triple BAR.
  if (outcome.tripleBarWin) {
    if (fatalActive) {
      fatalHit = true;
    } else {
      fatalActive = true;
      fatalGamesLeft = Math.max(1, Math.round(patchConfig.fatalMode.playerWindowGames));
      fatalHit = true;
      stop = true;
    }
    guaranteedBonusType = battle.barChance?.bonusType ?? "regular";
  }

  // 4. A hidden win keeps this game looking ordinary.
  if (!stop && snapshot.resurrectionArmed) stop = true;

  // 5. An attack-fakeout game. The player can overturn a predetermined miss
  // on any game of the cycle, the payoff game included.
  if (!stop && snapshot.fakeout.active) {
    stop = true;
    if (!snapshot.fakeout.predeterminedSuccess) {
      if (evaluation.attackOnTarget || evaluation.attackOffTarget) {
        outcome.fakeoutOverride = rollAttack(
          evaluation.attackOnTarget ? "attackCardOnTarget" : "attackCardOffTarget",
          evaluation.attackCardRate,
          rng
        );
      } else if (evaluation.chanceAttack) {
        outcome.fakeoutOverride = rollAttack("chance", evaluation.chanceAttackRate, rng);
      }
    }
  }

  // 6. The enemy's Fatal entry and window.
  if (!stop) {
    const protectedOutcome =
      snapshot.enemyDefeatPending ||
      guaranteedBonusType !== null ||
      (fatalActive && fatalGamesLeft === 1 && fatalHit);
    let enemyActive = snapshot.enemy.active;
    let enemyTurnsLeft = snapshot.enemy.turnsLeft;
    let heldShield = snapshot.enemy.heldShield;

    if (!fatalActive && !enemyActive && snapshot.enemy.attackCounter <= 0) {
      outcome.enemyFatalEntry = rollEnemyFatal(battle.result, rng, protectedOutcome);
      if (outcome.enemyFatalEntry.attack) {
        enemyActive = true;
        enemyTurnsLeft = Math.max(1, Math.round(patchConfig.fatalMode.enemyWindowTurns));
        heldShield = null;
      }
    }

    if (enemyActive && !protectedOutcome) {
      let shield = snapshot.shield;
      if (tripleDefense) {
        outcome.tripleDefenseGrade = rollDefenseShieldGrade(rng, forcedGrade);
        shield = { grade: outcome.tripleDefenseGrade, round: snapshot.round };
      }
      if (enemyTurnsLeft > 0) {
        // One shield check per window; a failed check is kept too.
        if (!heldShield && shield.grade && shield.round === snapshot.round) {
          outcome.enemyShield = rollDefenseShieldSurvival(shield.grade, rng, forcedSurvival);
        }
        stop = true;
      }
    }
  }

  // 7. The player's Fatal Mode.
  if (!stop && fatalActive) {
    stop = true;
    if (!outcome.tripleBarWin) {
      if (evaluation.attackOnTarget || evaluation.attackOffTarget) {
        outcome.fatalAttack = rollAttack(
          evaluation.attackOnTarget ? "attackCardOnTarget" : "attackCardOffTarget",
          evaluation.attackCardRate,
          rng
        );
      } else if (evaluation.chanceAttack) {
        outcome.fatalAttack = rollAttack("chance", evaluation.chanceAttackRate, rng);
      }
    }
  }

  // 8. The ordinary attack.
  if (!stop) outcome.attack = rollOrdinaryAttack(evaluation, rng);

  // 9. A triple Defense earns its shield when the hand is revealed.
  if (tripleDefense && !outcome.tripleDefenseGrade) {
    outcome.tripleDefenseGrade = rollDefenseShieldGrade(rng, forcedGrade);
  }

  return outcome;
}

export type TurnSimulation = {
  turns: number;
  seed: number;
  resultShares: Record<string, number>;
  barChance: { successPct: number; fakePct: number };
  attackRolls: Record<string, { rolls: number; successPct: number }>;
  enemyFatalEntryPct: number;
  chancePoints: { winPct: number; averageWhenWon: number };
};

/**
 * Plays `turns` independent turns from the same snapshot. Every turn starts
 * from `snapshot` (state does not carry over), so this measures the odds of
 * one press, not a whole battle.
 */
export function simulateTurns(
  turns: number,
  rng: Rng,
  snapshot: TurnSnapshot,
  env: TurnDevEnv | null = null,
  seed = 0
): TurnSimulation {
  const results: Record<string, number> = {};
  const attacks: Record<string, { rolls: number; wins: number }> = {};
  let barSuccess = 0;
  let barFake = 0;
  let entries = 0;
  let chanceWins = 0;
  let chancePoints = 0;

  for (let i = 0; i < turns; i += 1) {
    const turn = resolveTurn(snapshot, rng, env);
    results[turn.battle.result] = (results[turn.battle.result] ?? 0) + 1;
    if (turn.battle.barChance?.outcome === "success") barSuccess += 1;
    if (turn.battle.barChance?.outcome === "fake") barFake += 1;
    if (turn.enemyFatalEntry?.attack) entries += 1;
    if (turn.chancePointsWon > 0) {
      chanceWins += 1;
      chancePoints += turn.chancePointsWon;
    }
    for (const roll of [turn.fakeoutOverride, turn.fatalAttack, turn.attack]) {
      if (!roll) continue;
      const entry = (attacks[roll.source] ??= { rolls: 0, wins: 0 });
      entry.rolls += 1;
      if (roll.success) entry.wins += 1;
    }
  }

  const pct = (n: number, total: number) => Number(((100 * n) / (total || 1)).toFixed(3));
  const resultShares: Record<string, number> = {};
  for (const key of Object.keys(results).sort()) resultShares[key] = pct(results[key], turns);
  const attackRolls: TurnSimulation["attackRolls"] = {};
  for (const key of Object.keys(attacks).sort()) {
    attackRolls[key] = { rolls: attacks[key].rolls, successPct: pct(attacks[key].wins, attacks[key].rolls) };
  }

  return {
    turns,
    seed,
    resultShares,
    barChance: { successPct: pct(barSuccess, turns), fakePct: pct(barFake, turns) },
    attackRolls,
    enemyFatalEntryPct: pct(entries, turns),
    chancePoints: {
      winPct: pct(chanceWins, turns),
      averageWhenWon: Number((chancePoints / (chanceWins || 1)).toFixed(2)),
    },
  };
}
