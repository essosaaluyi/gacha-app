// PROVISIONAL — pachislot-style presentation layer (trial, 2026-11-16).
//
// Everything in components/battle/slotfx is a trial dressing laid over the
// battle: big award numbers, the round title, the flash on each card stop and
// the scene telops. It only watches what the game already announces; it never
// decides or delays anything. Turn the whole layer off with SLOT_FX.enabled,
// or one part at a time with the flags beside it.

export const SLOT_FX = {
  enabled: true,
  /** "RESULT +15 GET" when battle points are paid (three Coins). Off: owner 2026-11-29 did not want it. */
  award: false,
  /** Slot-style ROUND title in the round intro. */
  roundTitle: true,
  /** The landings that tell: a blip of the cabinet's frame, and for the biggest a flash over the screen. See landingTier. */
  stopFlash: true,
  /** Scene telops (ATTACK!, CHANCE, ENEMY DOWN ...). */
  telops: true,
  /** The Fatal Mode judge: DESTINY JUDGE, the dispenser and DRAW!!!, crack or freeze. */
  judge: true,
  /** TEST: the sealed cards of Fatal Mode, one laid per game, turned at the judge (slotSealStore). */
  seals: true,
  /** BAR CHANCE as "BARを狙え！": tunnel in the tone's colour, plate, call and running band. */
  barChance: true,
  /** The cabinet's lamps: the frame of the screen lit in the colour of the scene, dimmed for a held breath. */
  cabinet: true,
  /** A card set down: its slot's frame blinks and thin electricity crawls round it. */
  cardImpact: true,
};

/** Colour families. "fire" is the crimson face, "ice" shares the violet one. */
export type SlotTone = "fire" | "gold" | "ice" | "rainbow" | "violet";

export type SlotTelop = {
  key: number;
  /** Small gold line above the main text ("RESULT"). */
  lead?: string;
  main: string;
  /** Gold tag after the main text ("GET"). */
  tail?: string;
  tone: SlotTone;
  /** Numbers count up to this value instead of appearing at once. */
  countTo?: number;
  /** "big" fills the screen; "small" is a caption that leaves the scene readable. */
  size: "big" | "small";
  durationMs: number;
};

export type SlotStop = {
  key: number;
  /** 1, 2 or 3: which stop of the hand this is. */
  order: number;
  tone: SlotTone | "plain";
  strong: boolean;
};

let telop: SlotTelop | null = null;
let stop: SlotStop | null = null;
let key = 0;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());

export function showSlotTelop(next: Omit<SlotTelop, "key" | "durationMs" | "size"> & { durationMs?: number; size?: SlotTelop["size"] }) {
  if (!SLOT_FX.enabled) return;
  key += 1;
  telop = { size: "big", durationMs: 1500, ...next, key };
  notify();
}

export function clearSlotTelop(forKey: number) {
  if (telop?.key !== forKey) return;
  telop = null;
  notify();
}

/** Award tiers: small wins are crimson, mid wins gold, big ones cut-crystal rainbow. */
export function showSlotAward(points: number) {
  if (!SLOT_FX.enabled || !SLOT_FX.award || points <= 0) return;
  const tone: SlotTone = points >= 100 ? "rainbow" : points >= 20 ? "gold" : "fire";
  showSlotTelop({
    lead: "RESULT",
    main: `+${points}`,
    tail: "GET",
    tone,
    countTo: points,
    durationMs: points >= 100 ? 2400 : 1900,
  });
}

/**
 * How far a card's landing reaches, so the loud things stay rare. How the
 * slot's own frame answers (slow swell, fast blink, electricity, the spread
 * over the table) is SlotCardImpact's table; this decides the rest.
 * - none: Empty, and a Bar outside BAR CHANCE (three seldom line up then). Nothing at all.
 * - table: Coin, Reply, Defense, a Bar in BAR CHANCE. The slot's frame only;
 *   BAR CHANCE lights the cabinet for its Bars itself.
 * - telling: an Attack off target. The cabinet's frame blips as well.
 * - climax: an Attack on target, a Chance. A strong blip, a flash over the
 *   screen, and the wave the battle's own effects already throw.
 */
export type LandingTier = "none" | "table" | "telling" | "climax";

export function landingTier(symbol: string, onTarget: boolean, barChance: boolean): LandingTier {
  if (symbol === "Chance" || (symbol === "Attack" && onTarget)) return "climax";
  if (symbol === "Attack") return "telling";
  if (symbol === "Bar") return barChance ? "table" : "none";
  if (symbol === "Defense" || symbol === "Coin" || symbol === "Reply") return "table";
  return "none";
}

export function showSlotStop(next: Omit<SlotStop, "key">) {
  if (!SLOT_FX.enabled || !SLOT_FX.stopFlash) return;
  key += 1;
  stop = { ...next, key };
  notify();
}

export function getSlotTelop() { return telop; }
export function getSlotStop() { return stop; }
export function subscribeSlotFx(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
