// PROVISIONAL — the enemy's defense challenge cut (owner 2026-12-14).
//
// It replaces the electricity struggle on the attack cycle's payoff game:
//   intro   lever: Codex's 3D summon (the enemy reveals MONOLITH WALL and the
//           wall lands in front of it), the screen dims, "BREAK THE /
//           MONOLITH WALL!!!" lands huge with a 1-5 expectation row of card
//           icons under it. The deal waits for this.
//   held    the title stays up while the hand is flipped.
//   result  the third flip: the barrier shatters ("BREAK!!") or holds
//           ("BLOCKED..."), then the cut leaves.
// Purely visual: the winner was decided when the attack was drawn; the level
// only leans on it (patchConfig.defenseChallenge.levelWeights).

import { defaultRng, type Rng } from "@/lib/battle-pixi/core/rng";
import { patchConfig } from "@/lib/game-config/patchConfig";
import { devArmFakeoutPayoff, startAttackFakeout } from "@/lib/battle-pixi/state/attackFakeoutStore";
import {
  DEFENSE_WALL_KINDS,
  rollAllySummonKind,
  showAllySummon,
  type DefenseWallKind,
} from "@/lib/battle-pixi/state/allySummonStore";

export type DefenseChallengeLevel = 1 | 2 | 3 | 4 | 5;
export type DefenseChallengePhase = "intro" | "held" | "result";

export type DefenseChallengeState = {
  token: number;
  showing: boolean;
  phase: DefenseChallengePhase;
  level: DefenseChallengeLevel;
  success: boolean;
  enemyImage: string | null;
  enemyName: string;
  phaseAt: number;
  /** The wall summoned (owner 2026-12-17: stone or glass). */
  wall: DefenseWallKind;
};

// Must match the CSS: the intro's title and meter are read by INTRO_MS, the
// result plays for RESULT_MS.
// v4: Codex's 3D summon video (7.65 s) lands the wall at ~6.1 s, then the title.
// v2 video (2x wall, owner 2026-12-15): the title waits until 7.0 s (CSS --t) so the
// landed wall reads first; the intro grows by the same 0.9 s.
export const DEFENSE_CHALLENGE_INTRO_MS = 9800;
export const DEFENSE_CHALLENGE_RESULT_MS = 2300;
// Guards so a lost transition can never stall the deal or AUTO.
const MAX_INTRO_MS = 14000;
const MAX_HELD_MS = 60000;

let state: DefenseChallengeState = {
  token: 0,
  showing: false,
  phase: "intro",
  level: 1,
  success: false,
  enemyImage: null,
  enemyName: "",
  phaseAt: 0,
  wall: "stone",
};
let listeners: (() => void)[] = [];

function publish() {
  listeners.forEach((listener) => listener());
}

let devForcedLevel: DefenseChallengeLevel | null = null;

// Dev only (DefenseChallengeDevPanel): pin the wall; null = random.
let devWall: DefenseWallKind | null = null;
export function devPinDefenseWall(wall: DefenseWallKind | null) {
  devWall = wall;
}
/** The wall for the next challenge (stone / glass / shield, even odds for now: the owner sets the
 *  odds later, 2026-12-18). */
// PRESENTATION ROLL
export function rollDefenseWall(rng: Rng = defaultRng): DefenseWallKind {
  return devWall ?? DEFENSE_WALL_KINDS[Math.floor(rng() * DEFENSE_WALL_KINDS.length)];
}

// PRESENTATION ROLL: the challenge's level, from the already-decided shield outcome.
export function rollDefenseChallengeLevel(
  success: boolean,
  random: Rng = defaultRng
): DefenseChallengeLevel {
  if (devForcedLevel) return devForcedLevel;
  const weights = success
    ? patchConfig.defenseChallenge.levelWeights.win
    : patchConfig.defenseChallenge.levelWeights.lose;
  const total = weights.reduce((sum, w) => sum + w, 0);
  let roll = random() * total;
  for (let i = 0; i < weights.length; i += 1) {
    roll -= weights[i];
    if (roll < 0) return (i + 1) as DefenseChallengeLevel;
  }
  return weights.length as DefenseChallengeLevel;
}

export function showDefenseChallenge(cast: {
  level: DefenseChallengeLevel;
  success: boolean;
  enemyImage: string | null;
  enemyName: string;
  wall?: DefenseWallKind;
}) {
  state = {
    ...cast,
    wall: cast.wall ?? rollDefenseWall(),
    token: state.token + 1,
    showing: true,
    phase: "intro",
    phaseAt: performance.now(),
  };
  publish();
}

/** The intro has been read; the hand may now be flipped under the title. */
export function holdDefenseChallenge(token: number) {
  if (!state.showing || state.token !== token || state.phase !== "intro") return;
  state = { ...state, phase: "held", phaseAt: performance.now() };
  publish();
  // Owner 2026-12-15: after the wall, the ally's weapon (spear or bow, 2026-12-16) cuts in (it sits above this cut), rises
  // with the table flips and is thrown at the wall: it breaks on a win, bounces on a loss.
  showAllySummon(rollAllySummonKind(), { outcome: state.success ? "win" : "lose", wall: state.wall });
}

/** Third flip. Returns false when no challenge is on screen. */
export function resolveDefenseChallenge() {
  if (!state.showing || state.phase === "result") return false;
  state = { ...state, phase: "result", phaseAt: performance.now() };
  publish();
  return true;
}

export function hideDefenseChallenge(token?: number) {
  if (!state.showing || (token !== undefined && token !== state.token)) return;
  state = { ...state, showing: false };
  publish();
}

function age() {
  return performance.now() - state.phaseAt;
}

/** Intro only: the deal and the flips wait for the title to be read. */
export function isDefenseChallengeBlocking() {
  return state.showing && state.phase === "intro" && age() < MAX_INTRO_MS;
}

/** Any phase: AUTO holds the next lever until the cut has left. */
export function isDefenseChallengeShowing() {
  if (!state.showing) return false;
  if (state.phase === "intro") return age() < MAX_INTRO_MS;
  if (state.phase === "held") return age() < MAX_HELD_MS;
  return age() < DEFENSE_CHALLENGE_RESULT_MS + 2000;
}

export function getDefenseChallengeState() {
  return state;
}

export function subscribeDefenseChallenge(listener: () => void) {
  listeners.push(listener);
  return () => {
    listeners = listeners.filter((l) => l !== listener);
  };
}

/** Dev only: start the whole cycle now, as if an attack had just been drawn:
 *  the next levers are the build-up games (fake pre-signals), then the payoff
 *  game with this outcome. Draws during the build-up follow the normal rules
 *  (a landed attack overturns a miss, a failed one restarts the cycle). */
export function devStartDefenseCycle(success: boolean) {
  devForcedLevel = null;
  startAttackFakeout(success);
}

/** Dev only: the next lever becomes the payoff game with this outcome. */
export function devArmDefenseChallenge(success: boolean, level: DefenseChallengeLevel | null = null) {
  devForcedLevel = level;
  devArmFakeoutPayoff(success);
}

// Dev console:
//   __defenseChallengePreview(4, 1, true)   play intro now (level 4, enemy 1, win)
//   __defenseChallengeResolve()             play the third-flip result
//   __defenseChallengeArm(true, 5)          next lever is a payoff game (win), level pinned
//   __defenseChallengeArm(null)             clear the level pin
if (typeof window !== "undefined" && process.env.NODE_ENV !== "production") {
  const w = window as unknown as {
    __defenseChallengePreview?: (level?: DefenseChallengeLevel, enemyId?: number, success?: boolean) => string;
    __defenseChallengeResolve?: () => boolean;
    __defenseChallengeArm?: (success: boolean | null, level?: DefenseChallengeLevel) => string;
    __defenseChallengeCycle?: (success: boolean) => string;
    __defenseWallPin?: (wall: DefenseWallKind | null) => string;
  };
  w.__defenseChallengePreview = (level = 3, enemyId = 1, success = true) => {
    showDefenseChallenge({
      level,
      success,
      enemyImage: `/images/battle-scenes/attack-faceoffs/character-layers/edited/enemy${enemyId}-faceoff-alpha-1920x1080.png`,
      enemyName: `Enemy ${enemyId}`,
    });
    return `defense challenge preview: level ${level} ${success ? "win" : "lose"}`;
  };
  w.__defenseChallengeResolve = () => resolveDefenseChallenge();
  // __defenseWallPin("glass") — the next challenges summon the glass wall (null: random again)
  w.__defenseWallPin = (wall) => {
    devPinDefenseWall(wall);
    return `defense wall: ${wall ?? "random"}`;
  };
  w.__defenseChallengeCycle = (success) => {
    devStartDefenseCycle(success);
    return `cycle started: 3 build-up games, then the challenge (${success ? "win" : "lose"})`;
  };
  w.__defenseChallengeArm = (success, level) => {
    devForcedLevel = success === null ? null : level ?? null;
    if (success === null) return "defense challenge pin cleared";
    devArmFakeoutPayoff(success);
    return `next lever: payoff game (${success ? "win" : "lose"}), level ${level ?? "rolled"}`;
  };
}
