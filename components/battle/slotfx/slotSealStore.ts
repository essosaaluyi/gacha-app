// TEST (owner, 2026-12-01: "封印札はテストで運用してみたい").
//
// The sealed cards: one face-down card is laid for each game of the player's
// Fatal Mode, and the card of the game the hit landed on is the rainbow one.
// At the judge they turn over from the left; a rainbow wins, four plain cards
// lose. All cards are laid the same way, so nothing shows until they turn.
//
// Presentation only. It reads the result the game has already decided
// (fatalModeStore) and never changes it. See docs/fatal-mode-cutlist-reference.md §8-5.

import { getFatalModeHitTurn, getPlayerFatalSnapshot, isFatalModeActive } from "@/lib/battle-pixi/state/fatalModeStore";
import { SLOT_FX } from "./slotFxStore";

export type SealPhase = "idle" | "placing" | "reveal" | "done";
export type SealState = {
  /** A new key for each Fatal Mode window. */
  key: number;
  phase: SealPhase;
  total: number;
  /** Cards on the table. */
  placed: number;
  /** Cards turned over, from the left. */
  flipped: number;
  /** The rainbow card (1-based), known only once the turning starts. */
  rainbowAt: number | null;
};

/** The pause before the first card turns. */
const LEAD_MS = 260;
/** From one card turning to the next. */
const FLIP_MS = 420;
/** The hold on the rainbow before the judge's win plays. */
const RAINBOW_HOLD_MS = 950;
/** The hold on the last plain card before the judge's loss plays. */
const LOSS_HOLD_MS = 420;

let state: SealState = { key: 0, phase: "idle", total: 0, placed: 0, flipped: 0, rainbowAt: null };
const listeners = new Set<() => void>();

function set(next: Partial<SealState>) {
  state = { ...state, ...next };
  listeners.forEach((listener) => listener());
}

export function getSealState() { return state; }
export function subscribeSeals(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/** Follows the Fatal Mode store: a fresh window clears the table, every game played lays a card. */
export function syncSeals() {
  if (!SLOT_FX.enabled || !SLOT_FX.seals) return;
  const { totalGames, gamesLeft } = getPlayerFatalSnapshot();
  const active = isFatalModeActive();
  const placed = Math.max(0, totalGames - gamesLeft);
  const fresh = active && gamesLeft === totalGames;
  if (fresh || (active && (state.phase === "idle" || state.phase === "done"))) {
    set({ key: state.key + 1, phase: "placing", total: totalGames, placed, flipped: 0, rainbowAt: null });
    return;
  }
  if (state.phase === "placing" && placed !== state.placed) set({ placed });
}

let timers: ReturnType<typeof setTimeout>[] = [];
/** The judge waiting on the turning: never left hanging. */
let pending: (() => void) | null = null;
const after = (ms: number, run: () => void) => { timers.push(setTimeout(run, ms)); };

/**
 * Turns the cards over, then resolves so the judge can show its result.
 * Resolves at once when the seals are off or no window is on the table.
 */
export function revealSeals(enemyDefeated: boolean): Promise<void> {
  if (!SLOT_FX.enabled || !SLOT_FX.seals || state.phase !== "placing" || state.total <= 0) return Promise.resolve();
  const total = state.total;
  const hitTurn = getFatalModeHitTurn();
  const rainbowAt = enemyDefeated ? Math.min(total, Math.max(1, hitTurn ?? total)) : null;
  const last = rainbowAt ?? total;
  timers.forEach(clearTimeout);
  timers = [];
  set({ phase: "reveal", placed: total, flipped: 0, rainbowAt });
  pending?.();
  return new Promise((resolve) => {
    pending = resolve;
    for (let card = 1; card <= last; card += 1) {
      after(LEAD_MS + (card - 1) * FLIP_MS, () => set({ flipped: card }));
    }
    after(LEAD_MS + (last - 1) * FLIP_MS + (rainbowAt ? RAINBOW_HOLD_MS : LOSS_HOLD_MS), () => {
      pending = null;
      set({ phase: "done" });
      resolve();
    });
  });
}

/** Takes the cards off the table. */
export function clearSeals() {
  if (state.phase === "idle") return;
  timers.forEach(clearTimeout);
  timers = [];
  set({ phase: "idle", placed: 0, flipped: 0, rainbowAt: null });
  const waiting = pending;
  pending = null;
  waiting?.();
}
