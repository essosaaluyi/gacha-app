// Miss-draw fakes (owner 2026-12-14). A plain miss used to be dead air; now it
// sometimes plays one fake presentation that decides nothing:
//
//   enemyCamera / allyCamera  the dialogue close-up, with or without a white
//                             line (drawn by AttackFakeoutInsert).
//   cardOpen*                 a pre-rendered card-open cut, played over the
//                             cabinet screen by MissFakeCut.
//
// The cuts are rendered per character. A kind with no cut for the active card
// drops out of the roll, so cards without cuts only ever get the camera fakes.

import { defaultRng, type Rng } from "@/lib/battle-pixi/core/rng";
import { patchConfig, type MissFakeKind } from "@/lib/game-config/patchConfig";

export type MissFakeCutKind = Exclude<MissFakeKind, "enemyCamera" | "allyCamera">;

// A cut is two videos. `set` starts at lever-on with the camera panning in and
// ends with the card face down; `open` waits on that same frame and plays from
// the third flip. Split so that a busy page can never run past the hold and show
// the card's face early. `chance` marks a card that opens to CHANCE.
export type MissFakeCut = { set: string; open: string; chance?: boolean };

// All cuts share Codex's camera and card (112 frames at 20fps, split at 50):
// the card stands up face-up from frame 53 and flashes on 66.
// Versioned files (public/ is cached immutably): never overwrite, bump the name.
const cardOpenCut = (character: string, face: string): MissFakeCut => {
  const base = `/videos/battle-assets/card-open-${character.toLowerCase()}`;
  return { set: `${base}-set.v2.mp4`, open: `${base}-${face}.v2.mp4` };
};

/** Characters whose blank / blue CHANCE / red CHANCE cuts are all rendered. */
const CARD_OPEN_CHARACTERS = ["R1", "R4", "SR1", "SR2", "SR3", "SR4", "SSR2", "SSR3"];

// Not rendered yet: cardOpenShatter (set → shattered at once), cardOpenNoCard
// (no card is even set), cardOpenWeaponShatter (weapon → shattered on landing).
const CUTS: Record<string, Partial<Record<MissFakeCutKind, MissFakeCut>>> =
  Object.fromEntries(
    CARD_OPEN_CHARACTERS.map((name) => [
      name,
      { cardOpenEmpty: cardOpenCut(name, "empty") },
    ])
  );

// Dev console pin (`__missFakeForce("enemyCamera")`, `__missFakeForce(null)`).
// A camera pin can also fix the white line and the timing:
// `__missFakeForce("allyCamera", { line: false, atLever: true })`.
let devForcedMissFake: MissFakeKind | null = null;
let devForcedLine: boolean | null = null;
let devForcedAtLever: boolean | null = null;

/** Whether a camera fake shows its white line (dev pin wins over the roll). */
// PRESENTATION ROLL
export function rollMissFakeCameraLine(random: Rng = defaultRng) {
  return devForcedLine ?? random() < patchConfig.missFake.cameraLineChance;
}

/** Whether a camera fake fires at lever-on rather than on the first flip. */
// PRESENTATION ROLL
export function rollMissFakeCameraAtLever(random: Rng = defaultRng) {
  return devForcedAtLever ?? random() < patchConfig.missFake.cameraAtLeverChance;
}

export function isMissFakeCut(kind: MissFakeKind): kind is MissFakeCutKind {
  return kind !== "enemyCamera" && kind !== "allyCamera";
}

export function getMissFakeCut(character: string, kind: MissFakeCutKind) {
  return CUTS[character]?.[kind] ?? null;
}

/**
 * The same cut opening to a CHANCE card, or null when the character has none.
 * Colour is an expectancy (patchConfig.fakeout.chanceRevealColors); there is no
 * green card, so the roll is between blue and red only.
 */
// PRESENTATION ROLL
export function rollChanceOpenCut(
  character: string,
  predeterminedSuccess: boolean,
  random: Rng = defaultRng
): MissFakeCut | null {
  if (!CARD_OPEN_CHARACTERS.includes(character)) return null;
  const { blue, red } =
    patchConfig.fakeout.chanceRevealColors[predeterminedSuccess ? "win" : "lose"];
  const color = random() * (blue + red) < red ? "red" : "blue";
  return { ...cardOpenCut(character, `chance-${color}`), chance: true };
}

/**
 * Rolls whether this plain miss plays a fake, and which. Returns null for no
 * fake. `character` is the active card's id ("" when none is in play).
 */
// PRESENTATION ROLL
export function rollMissFake(
  character: string,
  random: Rng = defaultRng
): MissFakeKind | null {
  const config = patchConfig.missFake;
  const forced = devForcedMissFake ?? patchConfig.debug.forceMissFake;
  const available = (kind: MissFakeKind) =>
    !isMissFakeCut(kind) || getMissFakeCut(character, kind) !== null;

  if (forced) return available(forced) ? forced : null;
  if (random() >= config.chance) return null;

  const entries = (Object.entries(config.weights) as [MissFakeKind, number][])
    .filter(([kind, weight]) => weight > 0 && available(kind));
  const total = entries.reduce((sum, [, weight]) => sum + weight, 0);
  if (total <= 0) return null;

  let roll = random() * total;
  for (const [kind, weight] of entries) {
    roll -= weight;
    if (roll < 0) return kind;
  }
  return entries[entries.length - 1][0];
}

// ---- The cut overlay -------------------------------------------------------

// playing: before the hold point. held: card face down, waiting for flip 3.
// released: flip 3 came; plays on to the open and the end.
export type MissFakeCutPhase = "playing" | "held" | "released";

export type MissFakeCutState = {
  key: number;
  cut: MissFakeCut | null;
  phase: MissFakeCutPhase;
  startedAt: number;
};

// Flip 3 never waits on a cut longer than this, even if the video stalls.
const MAX_HOLD_WAIT_MS = 5000;

let state: MissFakeCutState = { key: 0, cut: null, phase: "playing", startedAt: 0 };
const listeners = new Set<() => void>();

function notify() {
  listeners.forEach((listener) => listener());
}

export function showMissFakeCut(cut: MissFakeCut) {
  state = { key: state.key + 1, cut, phase: "playing", startedAt: performance.now() };
  notify();
}

export function hideMissFakeCut(key?: number) {
  if (!state.cut || (key !== undefined && state.key !== key)) return;
  state = { ...state, cut: null };
  notify();
}

/** The `set` video ended: the card sits face down. */
export function markMissFakeCutHeld(key?: number) {
  if (!state.cut || state.phase !== "playing" || (key !== undefined && state.key !== key)) return;
  state = { ...state, phase: "held" };
  notify();
}

/** Third flip: open the card. Early (still panning in) it plays straight through. */
export function releaseMissFakeCut() {
  if (!state.cut || state.phase === "released") return;
  state = { ...state, phase: "released" };
  notify();
}

/**
 * True while a cut is still on its way to the hold point. The third flip
 * waits for this so the card opens with it rather than before it is set.
 */
export function isMissFakeCutPlayingIn() {
  return (
    state.cut !== null &&
    state.phase === "playing" &&
    performance.now() - state.startedAt < MAX_HOLD_WAIT_MS
  );
}

// AUTO waits for a released cut to finish its opening before the next lever,
// so the reveal is not cut off. Capped in case the video never ends.
const MAX_CUT_SHOW_MS = 15000;

export function isMissFakeCutShowing() {
  return state.cut !== null && performance.now() - state.startedAt < MAX_CUT_SHOW_MS;
}

export function getMissFakeCutState() {
  return state;
}

export function subscribeMissFakeCut(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

// Dev-only: `__missFakeCutPreview("cardOpenEmpty")` plays a cut on demand.
if (typeof window !== "undefined" && process.env.NODE_ENV !== "production") {
  (
    window as Window & {
      __missFakeCutPreview?: (
        kind?: MissFakeCutKind | "chance-blue" | "chance-red",
        character?: string
      ) => string;
    }
  ).__missFakeCutPreview = (kind = "cardOpenEmpty", character = "R1") => {
    const cut = kind === "chance-blue" || kind === "chance-red"
      ? rollChanceOpenCut(character, kind === "chance-red", () => kind === "chance-red" ? 0 : 0.999)
      : getMissFakeCut(character, kind);
    if (!cut) return `no cut for ${character} / ${kind}`;
    showMissFakeCut(cut);
    return `playing ${cut.open} (release with __missFakeCutRelease())`;
  };
  (
    window as Window & { __missFakeCutRelease?: () => string }
  ).__missFakeCutRelease = () => {
    releaseMissFakeCut();
    return `phase: ${state.phase}`;
  };
  (
    window as Window & {
      __missFakeForce?: (
        kind: MissFakeKind | null,
        options?: { line?: boolean; atLever?: boolean }
      ) => string;
    }
  ).__missFakeForce = (kind, options) => {
    devForcedMissFake = kind;
    devForcedLine = kind ? options?.line ?? null : null;
    devForcedAtLever = kind ? options?.atLever ?? null : null;
    return `miss fake pinned: ${kind ?? "off (normal roll)"} line=${devForcedLine} atLever=${devForcedAtLever}`;
  };
}
