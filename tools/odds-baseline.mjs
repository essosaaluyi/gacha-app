// Headless odds baseline for the resolveTurn refactor
// (claude/HANDOFF-resolveTurn.md, step 0).
//
// The handoff's step 0 asks for `__sampleBattleOdds(200000)` from the browser
// console. This runs the same sampling in plain node, without the shared :3000
// server, and adds what the console helper does not report: the main-battle
// draw with BAR CHANCE, and where each symbol lands relative to the target
// slot (which the card shuffle decides, and which decides attack-on-target).
//
// `--seed=N` replaces Math.random with a seeded generator BEFORE the app's
// modules load, so the old and new lottery code can be compared draw for draw,
// not only as distributions. `--trace=N` prints a hash of the first N draws.
//
//   node tools/odds-baseline.mjs [--runs=200000] [--seed=1] [--trace=5000] [--out=file.json]

import { register } from "node:module";
import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";

const args = Object.fromEntries(
  process.argv.slice(2).map((arg) => {
    const [key, value = "true"] = arg.replace(/^--/, "").split("=");
    return [key, value];
  })
);
const runs = Number(args.runs ?? 200000);
const seed = args.seed === undefined ? null : Number(args.seed);
const traceRuns = Number(args.trace ?? 5000);

function mulberry32(value) {
  let state = value >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

if (seed !== null) Math.random = mulberry32(seed);

register("./ts-alias-loader.mjs", import.meta.url);

const lottery = await import("@/lib/battle-pixi/core/resultLottery");

const pct = (n, total) => Number(((100 * n) / total).toFixed(3));

// 1. Same sampling as the browser's __sampleBattleOdds.
const sampleCounts = {};
let handsWithOneChance = 0;
for (let i = 0; i < runs; i += 1) {
  const result = lottery.pickBattleResult();
  sampleCounts[result] = (sampleCounts[result] ?? 0) + 1;
  const cards = lottery.generateCardsFromResult(result);
  if (cards.filter((card) => card === "Chance").length === 1) handsWithOneChance += 1;
}
const sampleBattleOdds = {};
for (const key of Object.keys(sampleCounts).sort()) sampleBattleOdds[key] = pct(sampleCounts[key], runs);
sampleBattleOdds["** hands with exactly one Chance **"] = pct(handsWithOneChance, runs);

// 2. The draw the main battle actually makes (BAR CHANCE flags included).
const drawCounts = {};
const bar = { success: 0, fake: 0, freeze: 0, regular: 0, super: 0, superMax: 0 };
const onTarget = {};
const slotOfSymbol = {};
const trace = createHash("sha256");
for (let i = 0; i < runs; i += 1) {
  const draw = lottery.drawBattleResult({ barChance: "main" });
  if (i < traceRuns) {
    trace.update(
      `${draw.result}|${draw.cards.join(",")}|${draw.targetSlot}|${draw.barChance
        ? `${draw.barChance.outcome},${draw.barChance.tone},${draw.barChance.freeze},${draw.barChance.bonusType}`
        : "-"}\n`
    );
  }
  drawCounts[draw.result] = (drawCounts[draw.result] ?? 0) + 1;
  if (draw.barChance) {
    bar[draw.barChance.outcome] += 1;
    if (draw.barChance.freeze) bar.freeze += 1;
    if (draw.barChance.outcome === "success") bar[draw.barChance.bonusType] += 1;
    continue;
  }
  const target = draw.cards[draw.targetSlot];
  const entry = (onTarget[draw.result] ??= { hands: 0, targetSymbol: {} });
  entry.hands += 1;
  entry.targetSymbol[target] = (entry.targetSymbol[target] ?? 0) + 1;
  draw.cards.forEach((card, slot) => {
    const key = `${draw.result}:${card}`;
    (slotOfSymbol[key] ??= [0, 0, 0])[slot] += 1;
  });
}

const drawResultShares = {};
for (const key of Object.keys(drawCounts).sort()) drawResultShares[key] = pct(drawCounts[key], runs);
const targetSymbolShares = {};
for (const [result, entry] of Object.entries(onTarget).sort()) {
  targetSymbolShares[result] = {};
  for (const [symbol, count] of Object.entries(entry.targetSymbol).sort()) {
    targetSymbolShares[result][symbol] = pct(count, entry.hands);
  }
}
const symbolSlotShares = {};
for (const [key, slots] of Object.entries(slotOfSymbol).sort()) {
  const total = slots.reduce((sum, value) => sum + value, 0);
  symbolSlotShares[key] = slots.map((value) => pct(value, total));
}

const report = {
  generatedAt: new Date().toISOString(),
  runs,
  seed,
  sampleBattleOdds,
  drawBattleResult: {
    resultShares: drawResultShares,
    barChance: {
      successPct: pct(bar.success, runs),
      fakePct: pct(bar.fake, runs),
      freezeShareOfSuccess: pct(bar.freeze, bar.success || 1),
      bonusTypeShareOfSuccess: {
        regular: pct(bar.regular, bar.success || 1),
        super: pct(bar.super, bar.success || 1),
        superMax: pct(bar.superMax, bar.success || 1),
      },
    },
    // Which symbol sits on the target slot, per outcome (BAR CHANCE excluded).
    targetSymbolShares,
    // Slot 1/2/3 share of each symbol, per outcome. Uneven numbers here mean
    // the shuffle favours a position.
    symbolSlotShares,
  },
  traceSha256: seed === null ? null : { draws: traceRuns, hash: trace.digest("hex") },
};

const json = JSON.stringify(report, null, 2);
if (args.out) writeFileSync(args.out, `${json}\n`);
console.log(json);
