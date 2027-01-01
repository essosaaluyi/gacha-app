// The gacha opening plan (lib/gacha/openingPlan.ts): it follows the original films.
//
//   node --test tools/test-gacha-opening-plan.mjs

import assert from "node:assert/strict";
import { test } from "node:test";
import { register } from "node:module";

register("./ts-alias-loader.mjs", import.meta.url);
const { OPENING_FILMS, filmFor, planOpening, finalColour, bestCardLast } = await import("@/lib/gacha/openingPlan");
const { gateBlows, momentAt, openStartsAt, BURST } = await import("@/components/gacha/seal-opening/timing");

const hand = (...rarities) => rarities.map((rarity, index) => ({ rarity, index }));
const films = Object.keys(OPENING_FILMS).map(filmFor);

test("colours only rise, and every gate has time between its blows", () => {
  for (const film of films) {
    let colour = 0;
    let at = BURST;
    for (const change of film.changes) {
      assert.ok(change.colour > colour && change.at > at);
      ({ colour, at } = change);
    }
    assert.ok(film.land > at && film.end > film.land + 1);
    for (const blows of gateBlows(film)) for (let i = 1; i < 4; i++) assert.ok(blows[i] - blows[i - 1] > 0.1, `${film.sound} ${blows}`);
  }
});

test("without a freeze the pack opens exactly when the original film ends", () => {
  for (const film of films) assert.equal(openStartsAt({ film, freezeAt: null }), film.end);
  assert.equal(filmFor("/videos/unknown.mp4").sound, "/videos/standard.v2.mp4");
});

test("only a UR can freeze, from 6 to 16 seconds, and it always ends in rainbow", () => {
  const options = (random) => ({ video: "/videos/standard.v2.mp4", freezeChance: 25, random });
  assert.equal(planOpening(hand("SSR", "R"), options(() => 0)).freezeAt, null);
  assert.equal(planOpening(hand("UR", "R"), options(() => 0.25)).freezeAt, null);
  for (const value of [0, 0.1, 0.2499]) {
    const plan = planOpening(hand("UR", "R"), options(() => value));
    assert.ok(plan.freezeAt >= 6 && plan.freezeAt <= 16);
    assert.equal(finalColour(plan), 4);
    assert.equal(momentAt(plan, plan.freezeAt).recovered, false);
    assert.equal(momentAt(plan, plan.freezeAt + 0.01).recovered, true);
    // The clock stands still for the freeze film, so its length is not part of this.
    assert.ok(openStartsAt(plan) - plan.freezeAt < 1.5);
  }
});

test("the best card comes last and nothing is lost", () => {
  assert.deepEqual(bestCardLast(hand("UR", "R", "SSR", "R", "R")).map((card) => card.index), [1, 2, 3, 4, 0]);
  assert.deepEqual(bestCardLast(hand("SR", "SR", "SR", "R", "R")).map((card) => card.index), [0, 1, 3, 4, 2]);
  assert.equal(bestCardLast(hand("R")).length, 1);
});
