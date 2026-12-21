import { defaultRng, type Rng } from "@/lib/battle-pixi/core/rng";
import type { BattleOutcome, BattleResult } from "@/lib/battle-pixi/core/resultLottery";

/**
 * The cabinet spotlights' presentation lottery (owner, 2026-11-23).
 *
 * Three steps, all rolled at the turn's first DRAW, after the hand and its
 * attack roll are already decided:
 *
 *   1. machines   On some hands the four spotlight machines emerge from the
 *                 frame, dark. How often depends on what the hand is, so the
 *                 machines alone raise the player's hopes a little, but even a
 *                 dead hand brings them out about one time in five.
 *   2. colour     They light the moment the hand tells: an Attack landing on
 *                 the target or a Chance card, whichever card it is, or else
 *                 when all three cards are face up. The colour is the hand's:
 *                 white miss, yellow Coin, green Defense, blue Replay, red
 *                 Attack, violet Chance.
 *   3. rainbow    A hand that has already won internally (the attack roll
 *                 succeeded, a triple BAR, a kill the fatal mode has locked)
 *                 lights rainbow one time in five instead of its own colour.
 *
 * And one rarer one: the machines emerge already lit. That is a promise, so it
 * is only ever made for red, violet and rainbow, and never lies.
 *
 * It decides nothing about the hand. It only reads it.
 */
export type SpotlightColour = "white" | "gold" | "green" | "blue" | "red" | "violet" | "rainbow";

export type SpotlightPlan = {
  /** The colour the lamps end the hand on. */
  colour: SpotlightColour;
  /** The machines come out already lit in that colour. */
  litAtDraw: boolean;
};

export const SPOTLIGHT_BALANCE = {
  /** The chance the machines emerge, by what the hand is. */
  appear: {
    Empty: 0.2,
    Coin: 0.3,
    Defense: 0.3,
    Reply: 0.4,
    Attack: 0.5,
    SingleChance: 0.7,
    DoubleChance: 0.85,
    TripleChance: 1,
    Bar: 1,
  } satisfies Record<BattleOutcome, number>,
  /** A hand already won lights rainbow this often (and then always emerges). */
  rainbowOnWin: 0.2,
  /** Of the hands whose machines emerge, the share that emerge already lit. */
  litAtDraw: { red: 0.04, violet: 0.08, rainbow: 0.1 } as Partial<Record<SpotlightColour, number>>,
};

const COLOUR: Record<BattleOutcome, SpotlightColour> = {
  Empty: "white",
  Coin: "gold",
  Defense: "green",
  Reply: "blue",
  Attack: "red",
  SingleChance: "violet",
  DoubleChance: "violet",
  TripleChance: "violet",
  Bar: "violet",
};

export const SPOTLIGHT_RANK: Record<SpotlightColour, number> = {
  white: 0, gold: 1, green: 2, blue: 3, red: 4, violet: 5, rainbow: 6,
};

/** The hand's own colour. */
export function spotlightColourOf(result: BattleResult): SpotlightColour {
  return COLOUR[result.result] ?? "white";
}

/**
 * Roll this hand's spotlights. Call once per hand, at the first DRAW, once the
 * hand and its attack roll are settled.
 *
 * @param internalWin the hand has already won (see the header)
 * @returns the plan, or null to leave the machines away this hand
 */
// PRESENTATION ROLL
export function rollSpotlightPlan(
  result: BattleResult,
  internalWin: boolean,
  random: Rng = defaultRng
): SpotlightPlan | null {
  const rainbow = internalWin && random() < SPOTLIGHT_BALANCE.rainbowOnWin;
  if (!rainbow && random() >= (SPOTLIGHT_BALANCE.appear[result.result] ?? 0)) return null;
  const colour = rainbow ? "rainbow" : spotlightColourOf(result);
  const litAtDraw = random() < (SPOTLIGHT_BALANCE.litAtDraw[colour] ?? 0);
  return { colour, litAtDraw };
}
