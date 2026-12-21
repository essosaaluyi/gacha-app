// Guards for the resolveTurn refactor (claude/HANDOFF-resolveTurn.md):
// seeded reproducibility, the shared weighted pick and shuffle, the dev
// overrides, and core/ staying free of Math.random and browser checks.
//
//   node --test tools/test-battle-rng.mjs

import assert from "node:assert/strict";
import { test } from "node:test";
import { register } from "node:module";
import { readFileSync, readdirSync } from "node:fs";

register("./ts-alias-loader.mjs", import.meta.url);

const rng = await import("@/lib/battle-pixi/core/rng");
const lottery = await import("@/lib/battle-pixi/core/resultLottery");
const dev = await import("@/lib/battle-pixi/core/devOverrides");

const query = (search) => new URLSearchParams(search);

test("createRng: same seed, same sequence, all in [0, 1)", () => {
  const a = rng.createRng(42);
  const b = rng.createRng(42);
  const c = rng.createRng(43);
  const seqA = Array.from({ length: 1000 }, a);
  const seqB = Array.from({ length: 1000 }, b);
  assert.deepEqual(seqA, seqB);
  assert.notDeepEqual(seqA, Array.from({ length: 1000 }, c));
  assert.ok(seqA.every((value) => value >= 0 && value < 1));
});

test("pickWeighted never picks a zero-weight item, even on a roll of 0", () => {
  const items = [{ id: "zero", weight: 0 }, { id: "a", weight: 1 }, { id: "b", weight: 3 }];
  assert.equal(rng.pickWeighted(items, () => 0).id, "a");
  assert.equal(rng.pickWeighted(items, () => 0.2499).id, "a");
  assert.equal(rng.pickWeighted(items, () => 0.25).id, "b");
  assert.equal(rng.pickWeighted(items, () => 0.9999999).id, "b");
});

test("shuffle spreads each item evenly over the positions", () => {
  const seeded = rng.createRng(7);
  const counts = [0, 0, 0];
  const runs = 60000;
  for (let i = 0; i < runs; i += 1) counts[rng.shuffle(["x", "y", "z"], seeded).indexOf("x")] += 1;
  for (const count of counts) assert.ok(Math.abs(count / runs - 1 / 3) < 0.01, `${counts}`);
});

test("drawBattleResult is reproducible from a seed", () => {
  const run = (seed) => {
    const seeded = rng.createRng(seed);
    return Array.from({ length: 5000 }, () => lottery.drawBattleResult({ barChance: "main" }, seeded));
  };
  assert.deepEqual(run(1), run(1));
  assert.notDeepEqual(run(1), run(2));
});

test("dev overrides off (null env) is exactly the real draw", () => {
  const a = rng.createRng(3);
  const b = rng.createRng(3);
  for (let i = 0; i < 2000; i += 1) {
    assert.deepEqual(
      dev.drawBattleResultWithDevOverrides({ barChance: "main" }, a, null),
      lottery.drawBattleResult({ barChance: "main" }, b)
    );
  }
});

test("URL-forced hands apply to main and bonus draws", () => {
  const cases = [
    ["?defense-shield=true", "Defense"],
    ["?reply-frame=true", "Reply"],
    ["?triple-chance=true", "TripleChance"],
  ];
  for (const [search, result] of cases) {
    for (const barChance of ["main", "none"]) {
      const env = { query: query(search), attackOnTargetRate: 0 };
      const draw = dev.drawBattleResultWithDevOverrides({ barChance }, rng.createRng(1), env);
      assert.equal(draw.result, result);
      assert.equal(draw.targetSlot, 1);
    }
  }
  const env = { query: query("?attack-target=true"), attackOnTargetRate: 0 };
  const draw = dev.drawBattleResultWithDevOverrides({ barChance: "none" }, rng.createRng(1), env);
  assert.equal(draw.cards[draw.targetSlot], "Attack");
});

test("bar-chance switch forces the main battle only", () => {
  const seeded = rng.createRng(5);
  const env = { query: query("?bar-chance=success"), attackOnTargetRate: 0 };
  for (let i = 0; i < 200; i += 1) {
    const main = dev.drawBattleResultWithDevOverrides({ barChance: "main" }, seeded, env);
    assert.equal(main.barChance?.outcome, "success");
    const bonus = dev.drawBattleResultWithDevOverrides({ barChance: "none" }, seeded, env);
    assert.equal(bonus.barChance, undefined);
  }
});

test("attackOnTargetRate forces main-battle Attack-on-target hands only", () => {
  const seeded = rng.createRng(9);
  const env = { query: query(""), attackOnTargetRate: 1 };
  for (let i = 0; i < 200; i += 1) {
    const main = dev.drawBattleResultWithDevOverrides({ barChance: "main" }, seeded, env);
    assert.equal(main.result, "Attack");
    assert.equal(main.cards[main.targetSlot], "Attack");
  }
  let bonusAttacks = 0;
  for (let i = 0; i < 2000; i += 1) {
    if (dev.drawBattleResultWithDevOverrides({ barChance: "none" }, seeded, env).result === "Attack") bonusAttacks += 1;
  }
  assert.ok(bonusAttacks < 400, `bonus draws were forced too (${bonusAttacks}/2000)`);
});

test("first-draw pin: one main-battle SingleChance on target, after URL hands, not on bonus draws", () => {
  const seeded = rng.createRng(5);
  let pinned = false;
  const takeFirstDrawPin = () => (pinned ? false : (pinned = true));
  const env = { query: query(""), attackOnTargetRate: 0, takeFirstDrawPin };

  // A URL-forced hand and a bonus draw do not spend the pin.
  const forced = dev.drawBattleResultWithDevOverrides({ barChance: "main" }, seeded, { ...env, query: query("triple-chance=true") });
  assert.equal(forced.result, "TripleChance");
  dev.drawBattleResultWithDevOverrides({ barChance: "none" }, seeded, env);
  assert.equal(pinned, false);

  const first = dev.drawBattleResultWithDevOverrides({ barChance: "main" }, seeded, env);
  assert.equal(first.result, "SingleChance");
  assert.equal(first.cards[first.targetSlot], "Chance");
  assert.equal(pinned, true);

  let singles = 0;
  for (let i = 0; i < 200; i += 1) {
    if (dev.drawBattleResultWithDevOverrides({ barChance: "main" }, seeded, env).result === "SingleChance") singles += 1;
  }
  assert.ok(singles < 20, `the pin fired again (${singles}/200)`);
});

test("core/ has no Math.random, window, process.env or URLSearchParams", () => {
  const dir = new URL("../lib/battle-pixi/core/", import.meta.url);
  const offenders = [];
  for (const name of readdirSync(dir)) {
    if (!name.endsWith(".ts")) continue;
    const code = readFileSync(new URL(name, dir), "utf8")
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/\/\/.*$/gm, "")
      .replace(/"[^"\n]*"/g, '""');
    const banned = name === "rng.ts"
      ? /\bwindow\b|process\.env|URLSearchParams/
      : /Math\.random|\bwindow\b|process\.env|URLSearchParams/;
    if (banned.test(code)) offenders.push(name);
  }
  assert.deepEqual(offenders, []);
});
