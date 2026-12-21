// Guards for core/turnResolver.ts (claude/HANDOFF-resolveTurn.md, step 4):
// which result lotteries a turn makes on each branch of the stage's
// startNewDraw, how many numbers each one draws, seeded replay, and the odds.
//
//   node --test tools/test-turn-resolver.mjs

import assert from "node:assert/strict";
import { test } from "node:test";
import { register } from "node:module";

register("./ts-alias-loader.mjs", import.meta.url);

const rng = await import("@/lib/battle-pixi/core/rng");
const turns = await import("@/lib/battle-pixi/core/turnResolver");
const { patchConfig } = await import("@/lib/game-config/patchConfig");

const query = (search) => new URLSearchParams(search);

function snapshot(overrides = {}) {
  return {
    player: { rarity: "R", name: "R1", winRate: 50 },
    round: 1,
    fatal: { gamesLeft: 0, hit: false, guaranteedBonusType: null },
    enemy: { active: false, turnsLeft: 0, attackCounter: 5, heldShield: null },
    shield: { grade: null, round: null },
    fakeout: { active: false, gamesPlayed: 0, buildupGames: 3, predeterminedSuccess: false },
    resurrectionArmed: false,
    enemyDefeatPending: false,
    ...overrides,
  };
}

/** A dev env that forces one hand (URL switch) so the branch is known. */
const forced = (switchName, extra = {}) => ({ query: query(`${switchName}=true`), attackOnTargetRate: 0, ...extra });

/** Counts the numbers a call draws. */
function counting(seed = 1) {
  const inner = rng.createRng(seed);
  const wrapped = () => {
    wrapped.calls += 1;
    return inner();
  };
  wrapped.calls = 0;
  return wrapped;
}

test("same seed, same turns", () => {
  const a = rng.createRng(7);
  const b = rng.createRng(7);
  for (let i = 0; i < 2000; i += 1) {
    assert.deepEqual(turns.resolveTurn(snapshot(), a), turns.resolveTurn(snapshot(), b));
  }
  const simA = turns.simulateTurns(20000, rng.createRng(1), snapshot(), null, 1);
  const simB = turns.simulateTurns(20000, rng.createRng(1), snapshot(), null, 1);
  assert.deepEqual(simA, simB);
});

test("ordinary turn: exactly one attack roll, as the evaluation calls for", () => {
  const seeded = rng.createRng(3);
  for (let i = 0; i < 5000; i += 1) {
    const turn = turns.resolveTurn(snapshot(), seeded);
    const ev = turn.evaluation;
    const expected = ev.attackOnTarget ? "attackCardOnTarget" : ev.attackOffTarget ? "attackCardOffTarget"
      : ev.chanceAttack ? "chance" : ev.emptySlotAttack ? "emptySlot" : null;
    if (turn.tripleBarWin) {
      assert.equal(turn.attack, null);
      continue;
    }
    assert.equal(turn.attack?.source ?? null, expected);
    assert.equal(turn.fatalAttack, null);
    assert.equal(turn.fakeoutOverride, null);
    assert.equal(turn.enemyFatalEntry, null, "counter > 0: no entry roll");
  }
});

test("roll counts per branch match the stage", () => {
  // Triple Chance, ordinary: hand (0 numbers, forced) + points (none: 3 Chance) + chance attack (1).
  let r = counting();
  let turn = turns.resolveTurn(snapshot(), r, forced("triple-chance"));
  assert.equal(turn.attack.source, "chance");
  assert.equal(r.calls, 1);

  // Triple Defense, ordinary: no attack, one grade roll at reveal.
  r = counting();
  turn = turns.resolveTurn(snapshot(), r, forced("defense-shield"));
  assert.equal(turn.attack, null);
  assert.ok(turn.tripleDefenseGrade);
  assert.equal(r.calls, 1);

  // Forced grade rolls nothing.
  r = counting();
  turn = turns.resolveTurn(snapshot(), r, forced("defense-shield", { forcedShieldGrade: "red" }));
  assert.equal(turn.tripleDefenseGrade, "red");
  assert.equal(r.calls, 0);

  // Resurrection armed: nothing after the hand.
  r = counting();
  turn = turns.resolveTurn(snapshot({ resurrectionArmed: true }), r, forced("triple-chance"));
  assert.equal(turn.attack, null);
  assert.equal(r.calls, 0);

  // Fakeout game with a miss in hand: one override roll, no ordinary roll.
  r = counting();
  turn = turns.resolveTurn(snapshot({ fakeout: { active: true, gamesPlayed: 1, buildupGames: 3, predeterminedSuccess: false } }), r, forced("triple-chance"));
  assert.equal(turn.fakeoutOverride.source, "chance");
  assert.equal(turn.attack, null);
  assert.equal(r.calls, 1);

  // Fakeout already a success: no override roll.
  r = counting();
  turn = turns.resolveTurn(snapshot({ fakeout: { active: true, gamesPlayed: 3, buildupGames: 3, predeterminedSuccess: true } }), r, forced("triple-chance"));
  assert.equal(turn.fakeoutOverride, null);
  assert.equal(r.calls, 0);

  // Player Fatal Mode: one fatal attack roll.
  r = counting();
  turn = turns.resolveTurn(snapshot({ fatal: { gamesLeft: 3, hit: false, guaranteedBonusType: null } }), r, forced("attack-target"));
  assert.equal(turn.fatalAttack.source, "attackCardOnTarget");
  assert.equal(turn.attack, null);
  // attack-target hand: 2 numbers (pattern pick + shuffle) are the hand's; points 0 (no Chance); 1 roll.
});

test("enemy Fatal entry: rolled only at counter 0 outside both windows, two numbers for Empty, one otherwise", () => {
  const zero = snapshot({ enemy: { active: false, turnsLeft: 0, attackCounter: 0, heldShield: null } });
  let r = counting();
  let turn = turns.resolveTurn(zero, r, forced("reply-frame"));
  assert.ok(turn.enemyFatalEntry);
  assert.equal(turn.enemyFatalEntry.attack, false, "only Empty can enter");
  // tease roll (1) + Reply is not an attack hand: no ordinary roll.
  assert.equal(r.calls, 1);

  // Inside the player's Fatal Mode the enemy cannot enter.
  turn = turns.resolveTurn({ ...zero, fatal: { gamesLeft: 2, hit: false, guaranteedBonusType: null } }, rng.createRng(1), forced("reply-frame"));
  assert.equal(turn.enemyFatalEntry, null);

  // Empty hands enter about half the time; the window then stops the turn.
  const seeded = rng.createRng(11);
  let empties = 0, entries = 0;
  for (let i = 0; i < 20000; i += 1) {
    const t = turns.resolveTurn(zero, seeded);
    if (t.battle.result !== "Empty") continue;
    empties += 1;
    if (t.enemyFatalEntry.attack) {
      entries += 1;
      assert.equal(t.attack, null, "the window game makes no ordinary roll");
    }
  }
  assert.ok(Math.abs(entries / empties - 0.5) < 0.02, `entry share ${entries / empties}`);
});

test("enemy window: triple Defense draws the grade, then the new shield's survival", () => {
  const inWindow = snapshot({ enemy: { active: true, turnsLeft: 2, attackCounter: 0, heldShield: null } });
  const r = counting();
  const turn = turns.resolveTurn(inWindow, r, forced("defense-shield", { forcedShieldGrade: "purple" }));
  assert.equal(turn.tripleDefenseGrade, "purple");
  assert.deepEqual(turn.enemyShield, { grade: "purple", survivalChance: 1, survived: true });
  assert.equal(turn.attack, null);
  assert.equal(r.calls, 1, "survival roll only (grade forced)");

  // A shield from an earlier round is not checked; one already held is not re-rolled.
  let t = turns.resolveTurn({ ...inWindow, round: 2, shield: { grade: "red", round: 1 } }, rng.createRng(1), forced("reply-frame"));
  assert.equal(t.enemyShield, null);
  t = turns.resolveTurn({ ...inWindow, shield: { grade: "red", round: 1 }, enemy: { ...inWindow.enemy, heldShield: { grade: "blue", survivalChance: 0.2, survived: false } } }, rng.createRng(1), forced("reply-frame"));
  assert.equal(t.enemyShield, null);

  // A protected outcome (enemy defeat already set) skips the window entirely.
  t = turns.resolveTurn({ ...inWindow, enemyDefeatPending: true }, rng.createRng(1), forced("defense-shield"));
  assert.equal(t.enemyShield, null);
  assert.ok(t.tripleDefenseGrade, "the grade then comes with the reveal");
});

test("Triple BAR starts Fatal Mode (no rolls after) or feeds an active one", () => {
  const env = { query: query("bar-chance=success"), attackOnTargetRate: 0 };
  let turn = turns.resolveTurn(snapshot(), rng.createRng(2), env);
  assert.equal(turn.tripleBarWin, true);
  assert.equal(turn.attack, null);
  assert.equal(turn.fatalAttack, null);
  turn = turns.resolveTurn(snapshot({ fatal: { gamesLeft: 2, hit: false, guaranteedBonusType: null } }), rng.createRng(2), env);
  assert.equal(turn.tripleBarWin, true);
  assert.equal(turn.fatalAttack, null, "the BAR is the hit");
});

test("odds: hands and attack success rates match the tables", () => {
  const sim = turns.simulateTurns(200000, rng.createRng(1), snapshot(), null, 1);
  const total = Object.values(sim.resultShares).reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(total - 100) < 0.01);
  for (const [source, roll] of Object.entries(sim.attackRolls)) {
    const expected = source === "emptySlot" ? patchConfig.emptySlotAttack.ratesByTier.R
      : source === "attackCardOnTarget" ? 50 : source === "attackCardOffTarget" ? 25 : null;
    if (expected !== null) assert.ok(Math.abs(roll.successPct - expected) < 1.5, `${source} ${roll.successPct} vs ${expected}`);
  }
  // Only a lone Chance can win points (SingleChance hands; the BAR-fake hand has none).
  const winShareOfSingles = sim.chancePoints.winPct / sim.resultShares.SingleChance;
  assert.ok(
    Math.abs(winShareOfSingles - patchConfig.tableCards.chancePointsWinRate) < 0.05,
    `points win share ${winShareOfSingles}`
  );
});
