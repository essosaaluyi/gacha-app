import assert from "node:assert/strict";
import { test } from "node:test";
import { registerHooks } from "node:module";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import ts from "typescript";

registerHooks({
  resolve(specifier, context, nextResolve) {
    const base = specifier.startsWith("@/")
      ? new URL(`../${specifier.slice(2)}`, import.meta.url)
      : specifier.startsWith(".") && context.parentURL?.startsWith("file:")
        ? new URL(specifier, context.parentURL) : null;
    if (base) {
      for (const suffix of ["", ".ts", ".tsx"]) {
        const candidate = new URL(`${base.href}${suffix}`);
        if (existsSync(fileURLToPath(candidate))) return nextResolve(candidate.href, context);
      }
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url.startsWith("file:") && url.endsWith(".ts")) return {
      format: "module", shortCircuit: true,
      source: ts.transpileModule(readFileSync(fileURLToPath(url), "utf8"), {
        compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
      }).outputText,
    };
    return nextLoad(url, context);
  },
});
globalThis.window = globalThis;

const store = await import("../lib/battle-pixi/state/allySummonStore.ts");
const { patchConfig } = await import("../lib/game-config/patchConfig.ts");
const winChance = patchConfig.allySummonConfirmedTitle.winChance;
const N = 20000;

test("the gold title never shows on a loss", () => {
  assert.equal(store.rollAllySummonConfirmed("lose", () => 0), false);
  for (let i = 0; i < N; i += 1) {
    store.showAllySummon("spear", { outcome: "lose" });
    assert.equal(store.getAllySummonState().confirmed, false);
  }
});

test("a loss cannot be forced to gold, and a missing outcome counts as a loss", () => {
  store.showAllySummon("spear", { outcome: "lose", confirmed: true });
  assert.equal(store.getAllySummonState().confirmed, false);
  store.showAllySummon("spear", { confirmed: true });
  assert.equal(store.getAllySummonState().confirmed, false);
});

test("a win gets the gold title at the configured share", () => {
  assert.ok(winChance > 0 && winChance < 1);
  let gold = 0;
  for (let i = 0; i < N; i += 1) {
    store.showAllySummon("spear", { outcome: "win" });
    if (store.getAllySummonState().confirmed) gold += 1;
  }
  assert.ok(Math.abs(gold / N - winChance) < 0.02, `gold share ${gold / N}`);
});

test("a win's title can be pinned either way (dev)", () => {
  for (const confirmed of [true, false]) {
    store.showAllySummon("spear", { outcome: "win", confirmed });
    assert.equal(store.getAllySummonState().confirmed, confirmed);
  }
});
