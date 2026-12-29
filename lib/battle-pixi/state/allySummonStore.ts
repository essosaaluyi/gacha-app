// PROVISIONAL — the ally's summon cut (owner 2026-12-15): the ally's attack card turns up from
// face down, opens, and its weapon is summoned in 3D (Codex's Turn-02-R1 cut, rendered at 2:1),
// then a burning title flies in from beyond the camera to the bottom of the screen. No dim.
// Kinds: the spear ("ANCIENT SPEAR!!") and the bow ("ZENITH BOW!!", owner 2026-12-16: a light arrow
// forms as it is drawn and is loosed); the game picks one (rollAllySummonKind).
//
// Aura (owner 2026-12-15): once out of the card the weapon wears a white aura (Three.js,
// SpearAura). Each of the three table flips can raise its colour a step — white, blue, green,
// red — with a shake of the aura. Which flips raise it is random; one flip may jump two steps
// (rare, almost always a win). The plan is rolled up front from the outcome, like the other
// expectancy colours (patchConfig.allySummonAura).
//
// Throw (owner 2026-12-15): half a second after the third flip the spear is thrown at the enemy and
// hits the wall the enemy summoned: a win breaks it (the DESTINY BATTLE badge comes out of the
// gap and sways), a loss bounces off (the screen half-dims). The cut then sets `resolved`.
//
// Game flow (owner 2026-12-15 "試運転"): the defense challenge's payoff game. Once the wall cut's
// title has been read (holdDefenseChallenge) the spear cuts in with the challenge's outcome, the
// deal waits for its title (isAllySummonBlocking), each table flip calls flipAllySummonAura(),
// and the cut closes itself after the wall result. AUTO holds the next lever while it shows.
// Dev hook: window.__allySummonPreview("spear" | "bow", { outcome, plan,
// hold }) plays it with the three flips simulated (AllySummonCut's DEMO_FLIPS).

import { patchConfig } from "@/lib/game-config/patchConfig";

export type AllySummonKind = "spear" | "bow";
export type AllySummonOutcome = "win" | "lose";
/** The enemy's wall (owner 2026-12-17: stone Monolith Wall, or the glass PRISM VEIL; 2026-12-18 the
 *  STAR AEGIS shield). The defense cut rolls it; the ally's cut shows the hit on the same wall. */
export type DefenseWallKind = "stone" | "glass" | "shield";
export const DEFENSE_WALL_KINDS: readonly DefenseWallKind[] = ["stone", "glass", "shield"];

/** The weapons the cut can summon (AllySummonCut's art table has one entry per kind). */
export const ALLY_SUMMON_KINDS: readonly AllySummonKind[] = ["spear", "bow"];
// Dev only (DefenseChallengeDevPanel): pin the weapon the game summons; null = random.
let devKind: AllySummonKind | null = null;
export function devPinAllySummonKind(kind: AllySummonKind | null) {
  devKind = kind;
}
/** The weapon for the next cut in the game (owner 2026-12-16: spear or bow, even odds for now). */
export function rollAllySummonKind(): AllySummonKind {
  return devKind ?? ALLY_SUMMON_KINDS[Math.floor(Math.random() * ALLY_SUMMON_KINDS.length)];
}

/** Aura colours in rising order (index = level). */
export const AURA_LEVELS = ["white", "blue", "green", "red"] as const;
export type AuraLevelName = (typeof AURA_LEVELS)[number];

export type AllySummonState = {
  token: number;
  showing: boolean;
  /** Fading out (closeAllySummon); `showing` drops when the fade ends. */
  closing: boolean;
  kind: AllySummonKind;
  outcome: AllySummonOutcome;
  wall: DefenseWallKind;
  /** The gold "confirmed hit" title (owner 2026-12-29); never true on a loss. Only for a weapon
   *  that has one (SOLAR CANNON!!); the spear and the bow ignore it. */
  confirmed: boolean;
  /** Steps the aura rises on flips 1..3 (each 0, 1 or 2; the sum is the final level). */
  plan: [number, number, number];
  /** Table flips seen so far (0..3). */
  flips: number;
  /** Dev preview: the three flips are simulated by the cut itself. */
  demo: boolean;
  /** Dev only: stays up until hidden (for frame-by-frame recording). */
  hold: boolean;
  /** The wall result is on screen (badge or dim): the game may go on. */
  resolved: boolean;
  /** performance.now() when shown. */
  startedAt: number;
};

/** In the game the deal (and so the flips) waits this long after the cut starts, so the
 *  flips land once the spear is out and its title is up (the demo flips start at 8.2 s). */
export const ALLY_SUMMON_DEAL_WAIT_MS = 7800;

export const ALLY_SUMMON_FADE_MS = 400;

let state: AllySummonState = {
  token: 0,
  showing: false,
  closing: false,
  kind: "spear",
  outcome: "lose",
  wall: "stone",
  confirmed: false,
  plan: [0, 0, 0],
  flips: 0,
  demo: false,
  hold: false,
  resolved: false,
  startedAt: 0,
};
let listeners: (() => void)[] = [];
let closeTimer: number | undefined;

function publish() {
  listeners.forEach((listener) => listener());
}

function pick<K extends string>(weights: Record<K, number>, random: () => number): K {
  const entries = Object.entries(weights) as [K, number][];
  const total = entries.reduce((sum, [, w]) => sum + Math.max(0, w), 0);
  let roll = random() * total;
  for (const [key, w] of entries) {
    roll -= Math.max(0, w);
    if (roll < 0) return key;
  }
  return entries[entries.length - 1][0];
}

/**
 * Rolls the aura's rise over the three flips: the final colour from the outcome, then where
 * the steps fall. Usually one step per raising flip; a two-step jump is rare and leans to wins.
 */
export function planAllySummonAura(
  outcome: AllySummonOutcome,
  random: () => number = Math.random
): [number, number, number] {
  const config = patchConfig.allySummonAura;
  const final = AURA_LEVELS.indexOf(pick(config.finalWeights[outcome], random));
  const plan: [number, number, number] = [0, 0, 0];
  const flips = [0, 1, 2];
  const takeFlip = () => flips.splice(Math.floor(random() * flips.length), 1)[0];
  let steps = final;
  if (final >= 2 && random() < config.doubleStepChance[outcome]) {
    plan[takeFlip()] = 2;
    steps -= 2;
  }
  while (steps > 0) {
    plan[takeFlip()] += 1;
    steps -= 1;
  }
  return plan;
}

/** The gold title: a share of the wins, never a loss (it promises the hit). */
export function rollAllySummonConfirmed(
  outcome: AllySummonOutcome,
  random: () => number = Math.random
): boolean {
  return outcome === "win" && random() < patchConfig.allySummonConfirmedTitle.winChance;
}

/** The aura level after `flips` table flips. */
export function auraLevelAfter(plan: readonly number[], flips: number): number {
  return plan.slice(0, flips).reduce((sum, step) => sum + step, 0);
}

export function getAllySummonState(): AllySummonState {
  return state;
}

export function subscribeAllySummon(listener: () => void): () => void {
  listeners.push(listener);
  return () => {
    listeners = listeners.filter((l) => l !== listener);
  };
}

export type ShowAllySummonOptions = {
  outcome?: AllySummonOutcome;
  /** The wall it hits (the defense cut's); stone by default. */
  wall?: DefenseWallKind;
  /** Fixes the rise (dev); otherwise rolled from the outcome. */
  plan?: [number, number, number];
  /** Fixes the gold title (dev); a loss never gets it. */
  confirmed?: boolean;
  demo?: boolean;
  hold?: boolean;
};

export function showAllySummon(kind: AllySummonKind = "spear", options: ShowAllySummonOptions = {}) {
  window.clearTimeout(closeTimer);
  const outcome = options.outcome ?? "lose";
  state = {
    token: state.token + 1,
    showing: true,
    closing: false,
    kind,
    outcome,
    wall: options.wall ?? "stone",
    confirmed: outcome === "win" && (options.confirmed ?? rollAllySummonConfirmed(outcome)),
    plan: options.plan ?? planAllySummonAura(outcome),
    flips: 0,
    demo: options.demo ?? false,
    hold: options.hold ?? false,
    resolved: false,
    startedAt: performance.now(),
  };
  publish();
}

/** A table card turned face up: the aura may rise (per the plan). */
export function flipAllySummonAura() {
  if (!state.showing || state.flips >= 3) return;
  state = { ...state, flips: state.flips + 1 };
  publish();
}

/** The cut showed the wall result (AllySummonCut). */
export function resolveAllySummon(token = state.token) {
  if (!state.showing || state.resolved || token !== state.token) return;
  state = { ...state, resolved: true };
  publish();
}

/** Fades the cut out; a stale token (an older showing) is ignored. */
export function closeAllySummon(token = state.token) {
  if (!state.showing || state.closing || token !== state.token) return;
  state = { ...state, closing: true };
  publish();
  closeTimer = window.setTimeout(() => hideAllySummon(token), ALLY_SUMMON_FADE_MS);
}

/** Ends the cut at once; a stale token (an older showing) is ignored. */
export function hideAllySummon(token: number) {
  if (!state.showing || token !== state.token) return;
  state = { ...state, showing: false, closing: false };
  publish();
}

export function isAllySummonShowing(): boolean {
  return state.showing;
}

/** The hand under the cut is done (three flips): the next lever waits for the wall result.
 *  Before that the cut's own game must still deal, so this stays false. */
export function isAllySummonHoldingLever(): boolean {
  return state.showing && state.flips >= 3;
}

/** The game's deal waits while the spear is still coming out (not the dev demo). */
export function isAllySummonBlocking(): boolean {
  return (
    state.showing &&
    !state.demo &&
    state.flips === 0 &&
    performance.now() - state.startedAt < ALLY_SUMMON_DEAL_WAIT_MS
  );
}

if (typeof window !== "undefined" && process.env.NODE_ENV !== "production") {
  const w = window as unknown as {
    __allySummonPreview?: (kind?: AllySummonKind, options?: ShowAllySummonOptions | boolean) => void;
    __allySummonFlip?: () => void;
    __allySummonPinKind?: (kind: AllySummonKind | null) => void;
  };
  // __allySummonPreview("spear") — a random outcome, the flips simulated.
  // __allySummonPreview("spear", { outcome: "win", plan: [0, 2, 1], hold: true })
  w.__allySummonPreview = (kind = "spear", options = {}) => {
    const o = typeof options === "boolean" ? { hold: options } : options;
    showAllySummon(kind, {
      demo: true,
      ...o,
      outcome: o.outcome ?? (Math.random() < 0.5 ? "win" : "lose"),
    });
  };
  w.__allySummonFlip = flipAllySummonAura;
  // __allySummonPinKind("bow") — the game summons the bow (null: random again)
  w.__allySummonPinKind = devPinAllySummonKind;
}
