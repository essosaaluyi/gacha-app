// The cabinet's spotlights during a hand (owner, 2026-11-23). The stage rolls a plan at the turn's
// first DRAW (lib/battle-pixi/presentation/spotlightPlan.ts): on some hands the four machines emerge,
// dark, and stay until the hand is cleared. They light when the hand tells — an Attack landing on
// the target red, a Chance card violet, on whichever card it is — or else when the third card is
// face up, in the hand's own colour. A brighter colour is never replaced by a dimmer one within the
// hand. A rare plan has them emerge already lit. Retract as soon as the turn ends, including
// a skipped reveal or recovery that goes straight back to the next DRAW.
// Presentation only: it decides nothing.

import { SPOTLIGHT_RANK, type SpotlightColour, type SpotlightPlan } from "@/lib/battle-pixi/presentation/spotlightPlan";
import { getBattlePresentationFlow, subscribeBattlePresentationFlow } from "@/lib/battle-pixi/state/battlePresentationFlowStore";

export type DrawLampColour = SpotlightColour;

export type DrawLamp = {
  key: number;
  /** The colour the hand ends on. */
  final: DrawLampColour;
  /** What the lamps show now; null while the machines stand dark. */
  colour: DrawLampColour | null;
};

let lamp: DrawLamp | null = null;
let key = 0;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());

const brighter = (a: DrawLampColour | null, b: DrawLampColour) =>
  a === null || SPOTLIGHT_RANK[b] > SPOTLIGHT_RANK[a] ? b : a;

/** The first DRAW: the hand's plan. Null leaves the machines away. */
export function planDrawLamp(plan: SpotlightPlan | null) {
  key += 1;
  lamp = plan ? { key, final: plan.colour, colour: plan.litAtDraw ? plan.colour : null } : null;
  notify();
}

/** A telling card landed: light, or change colour if it tells more than the lamps show. */
export function tintDrawLamp(colour: DrawLampColour) {
  if (!lamp) return;
  const next = brighter(lamp.colour, colour);
  if (next === lamp.colour) return;
  lamp = { ...lamp, colour: next };
  notify();
}

/** All three cards are face up: the hand's own colour. */
export function revealDrawLamp() {
  if (!lamp) return;
  tintDrawLamp(lamp.final);
}

/** The hand is over (or never started). */
export function endDrawLamp() {
  if (!lamp) return;
  lamp = null;
  notify();
}

/** A landing that lights the lamps before the third card, or null. */
export function drawLampColourFor(symbol: string, onTarget: boolean): DrawLampColour | null {
  if (symbol === "Chance") return "violet";
  if (symbol === "Attack" && onTarget) return "red";
  return null;
}

/** Phases that are no longer the turn the lamps belong to. */
const TURN_OVER = new Set(["next_round_ready", "round_intro", "bonus_video", "bonus_result", "collection", "defeat", "game_over"]);
if (typeof window !== "undefined") {
  subscribeBattlePresentationFlow(() => {
    if (TURN_OVER.has(getBattlePresentationFlow().phase)) endDrawLamp();
  });
}

export function getDrawLamp() { return lamp; }
export function subscribeDrawLamp(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
