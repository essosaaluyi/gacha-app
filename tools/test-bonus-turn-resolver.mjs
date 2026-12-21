// Guards for core/bonusTurnResolver.ts (claude/HANDOFF-resolveTurn.md, step 5):
// each bonus draw must make the same result lotteries, in the same order, as
// the bonus handlers did before the move, so the same seed gives the same game.
//
//   node --test tools/test-bonus-turn-resolver.mjs

import assert from "node:assert/strict";
import { test } from "node:test";
import { register } from "node:module";

register("./ts-alias-loader.mjs", import.meta.url);

const { createRng } = await import("@/lib/battle-pixi/core/rng");
const { drawBattleResult, createBarChanceResult } = await import(
  "@/lib/battle-pixi/core/resultLottery"
);
const { rollBarResetEvent } = await import("@/lib/battle-pixi/core/barResetLottery");
const { rollBonusType } = await import("@/lib/battle-pixi/core/bonusTypeLottery");
const { isNestedTriggerOutcome, rollNestedChancePoints } = await import(
  "@/lib/battle-pixi/core/nestedBonusLottery"
);
const { resolveBonusTurn, simulateBonusTurns } = await import(
  "@/lib/battle-pixi/core/bonusTurnResolver"
);
const { bonusRewards } = await import("@/lib/game-config/generated");
const { patchConfig } = await import("@/lib/game-config/patchConfig");

const SEEDS = 20000;

/** The classic bonus game as handleBonusDraw rolled it before step 5. */
function legacyBonusGame(rng) {
  const battle = drawBattleResult({ barChance: "none" }, rng);
  const barEvent = rollBarResetEvent(rng);
  if (barEvent !== "none") {
    const shown = createBarChanceResult(
      barEvent === "real" ? "success" : "fake",
      "bonus",
      battle.targetSlot,
      rng
    );
    return { battle, barEvent, shown, chest: null };
  }
  const cards = battle.cards.map((card) => (card === "Bar" ? "Coin" : card));
  const result = battle.result === "Bar" ? "Coin" : battle.result;
  const reward = bonusRewards[result] ?? bonusRewards.Attack;
  const opened = rng() < patchConfig.bonusChest.openRate;
  return {
    battle,
    barEvent,
    shown: { result, cards, targetSlot: battle.targetSlot },
    chest: { opened, points: reward.points, video: reward.video },
  };
}

test("classic bonus game: same outcome and same numbers drawn as the old handler", () => {
  const seen = { real: 0, fake: 0, none: 0, opened: 0 };
  for (let seed = 1; seed <= SEEDS; seed += 1) {
    const a = createRng(seed);
    const b = createRng(seed);
    const legacy = legacyBonusGame(a);
    const turn = resolveBonusTurn({ mode: "bonus" }, b);
    assert.deepEqual(
      { battle: turn.battle, barEvent: turn.barEvent, shown: turn.shown, chest: turn.chest },
      legacy,
      `seed ${seed}`
    );
    assert.equal(a(), b(), `seed ${seed}: generator left in a different place`);
    seen[turn.barEvent] += 1;
    if (turn.chest?.opened) seen.opened += 1;
  }
  assert.ok(seen.real > 0 && seen.fake > 0 && seen.none > 0 && seen.opened > 0, JSON.stringify(seen));
});

test("opening: grade rolled after the hand, or taken as forced without a roll", () => {
  for (let seed = 1; seed <= 2000; seed += 1) {
    const a = createRng(seed);
    const b = createRng(seed);
    const battle = drawBattleResult({ barChance: "none" }, a);
    const grade = rollBonusType(battle.cards.includes("Chance"), a);
    const turn = resolveBonusTurn({ mode: "opening", forcedGrade: null }, b);
    assert.deepEqual([turn.battle, turn.grade], [battle, grade], `seed ${seed}`);
    assert.equal(a(), b());

    const c = createRng(seed);
    const d = createRng(seed);
    drawBattleResult({ barChance: "none" }, c);
    const forced = resolveBonusTurn({ mode: "opening", forcedGrade: "superMax" }, d);
    assert.equal(forced.grade, "superMax");
    assert.equal(c(), d(), "a forced grade must not draw a number");
  }
});

test("nested: Chance pays from the table inside the nested loop, triggers only in the main loop", () => {
  for (const inNested of [false, true]) {
    for (let seed = 1; seed <= 5000; seed += 1) {
      const a = createRng(seed);
      const b = createRng(seed);
      const battle = drawBattleResult({ barChance: "none" }, a);
      const hasChance = battle.cards.includes("Chance");
      const legacy = {
        hasChance,
        inNested,
        points: inNested
          ? hasChance
            ? rollNestedChancePoints(a)
            : patchConfig.nestedBonus.nestedMinPoints
          : 0,
        isTrigger: inNested ? false : isNestedTriggerOutcome(battle.result),
      };
      const turn = resolveBonusTurn({ mode: "nested", inNested }, b);
      assert.deepEqual([turn.battle, turn.nested], [battle, legacy], `seed ${seed}`);
      assert.equal(a(), b());
    }
  }
});

test("plain: the hand alone", () => {
  const a = createRng(7);
  const b = createRng(7);
  const battle = drawBattleResult({ barChance: "none" }, a);
  const turn = resolveBonusTurn({ mode: "plain" }, b);
  assert.deepEqual(turn.battle, battle);
  assert.equal(turn.barEvent, null);
  assert.equal(turn.chest, null);
  assert.equal(a(), b());
});

test("odds: chest open rate and BAR reset shares follow patchConfig", () => {
  const sim = simulateBonusTurns(100000, 1);
  const { realResetChance, fakeChance } = patchConfig.barReset;
  const expectReal = realResetChance * 100;
  const expectFake = (1 - realResetChance) * fakeChance * 100;
  assert.ok(Math.abs((sim.barEventShares.real ?? 0) - expectReal) < 0.3, JSON.stringify(sim));
  assert.ok(Math.abs((sim.barEventShares.fake ?? 0) - expectFake) < 0.3, JSON.stringify(sim));
  assert.ok(
    Math.abs(sim.chestOpenPct - patchConfig.bonusChest.openRate * 100) < 0.6,
    JSON.stringify(sim)
  );
  assert.deepEqual(simulateBonusTurns(5000, 3), simulateBonusTurns(5000, 3));

});
