// The cabinet's spotlights during a hand (owner, 2026-11-22). They come on white the moment DRAW is
// pressed and take the colour of what the hand turns up: an Attack on target red, a Replay (Reply)
// blue, a Chance violet. A stronger colour is never replaced by a weaker one within the hand
// (Chance > Attack on target > Replay > white). They go out when the hand is cleared.
// Presentation only: it decides nothing.

export type DrawLampColour = "white" | "blue" | "red" | "violet";

const RANK: Record<DrawLampColour, number> = { white: 0, blue: 1, red: 2, violet: 3 };

let lamp: { key: number; colour: DrawLampColour } | null = null;
let key = 0;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());

/** DRAW was pressed: the spotlights come on white. */
export function lightDrawLamp() {
  key += 1;
  lamp = { key, colour: "white" };
  notify();
}

/** A card landed: change colour if it tells more than what the lamps already show. */
export function tintDrawLamp(colour: DrawLampColour) {
  if (!lamp || RANK[colour] <= RANK[lamp.colour]) return;
  lamp = { ...lamp, colour };
  notify();
}

/** The hand is over (or never started). */
export function endDrawLamp() {
  if (!lamp) return;
  lamp = null;
  notify();
}

/** The landing's colour for the lamps, or null when it does not change them. */
export function drawLampColourFor(symbol: string, onTarget: boolean): DrawLampColour | null {
  if (symbol === "Chance") return "violet";
  if (symbol === "Attack" && onTarget) return "red";
  if (symbol === "Reply") return "blue";
  return null;
}

export function getDrawLamp() { return lamp; }
export function subscribeDrawLamp(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
