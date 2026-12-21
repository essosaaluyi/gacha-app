import { getCurrentRound } from "@/lib/battle-pixi/state/roundStore";
import {
  rollDefenseShieldGrade,
  rollDefenseShieldSurvival,
  type DefenseShieldGrade,
  type DefenseShieldResolution,
} from "@/lib/battle-pixi/core/defenseShieldLottery";

// The grade and survival lotteries live in core/defenseShieldLottery.ts.
export type { DefenseShieldGrade, DefenseShieldResolution };
export type DefenseShieldPhase = "hidden" | "traveling" | "stored";

export type DefenseShieldState = {
  grade: DefenseShieldGrade | null;
  round: number | null;
  phase: DefenseShieldPhase;
  token: number;
};

let state: DefenseShieldState = {
  grade: null,
  round: null,
  phase: "hidden",
  token: 0,
};

let listeners: (() => void)[] = [];

function publish() {
  listeners.forEach((listener) => listener());
}

export function readForcedShieldGrade(): DefenseShieldGrade | null {
  if (typeof window === "undefined" || process.env.NODE_ENV === "production") {
    return null;
  }

  const value = new URLSearchParams(window.location.search).get("shield-grade");
  return value === "blue" ||
    value === "green" ||
    value === "red" ||
    value === "purple"
    ? value
    : null;
}

export function readForcedShieldSurvival(): "success" | "fail" | null {
  if (typeof window === "undefined" || process.env.NODE_ENV === "production") {
    return null;
  }

  const value = new URLSearchParams(window.location.search).get("shield-survival");
  return value === "success" || value === "fail" ? value : null;
}

export function getDefenseShieldState(): DefenseShieldState {
  return state;
}

/**
 * Triple Defense replaces any shield already stored for this enemy. The battle
 * passes the grade its turn lottery already drew (resolveTurn); with none it
 * is rolled here.
 */
export function awardDefenseShield(
  round = getCurrentRound(),
  decidedGrade: DefenseShieldGrade | null = null
) {
  const grade = decidedGrade ?? rollDefenseShieldGrade(undefined, readForcedShieldGrade());
  state = {
    grade,
    round,
    phase: "hidden",
    token: state.token + 1,
  };
  publish();
  return grade;
}

/** Called when the table hologram collapses into the traveling light. */
export function revealDefenseShield(grade: DefenseShieldGrade) {
  if (state.grade !== grade || state.round !== getCurrentRound()) return;
  state = { ...state, phase: "traveling" };
  publish();
}

export function settleDefenseShield(token: number) {
  if (state.token !== token || state.phase !== "traveling") return;
  state = { ...state, phase: "stored" };
  publish();
}

/**
 * The fatal check consumes the marker regardless of outcome. A shield from a
 * previous enemy is discarded and can never protect the next battle.
 */
export function consumeDefenseShieldForFatal(
  round = getCurrentRound(),
  decided: DefenseShieldResolution | null = null
): DefenseShieldResolution | null {
  if (!state.grade || state.round !== round) {
    if (state.grade) clearDefenseShield();
    return null;
  }

  const grade = state.grade;
  // The battle passes the outcome its turn lottery already drew for this
  // exact shield; anything else (or nothing) is rolled here.
  const resolution =
    decided?.grade === grade
      ? { ...decided }
      : rollDefenseShieldSurvival(grade, undefined, readForcedShieldSurvival());

  clearDefenseShield();
  return resolution;
}

export function clearDefenseShield() {
  if (!state.grade && state.phase === "hidden") return;
  state = {
    grade: null,
    round: null,
    phase: "hidden",
    token: state.token + 1,
  };
  publish();
}

export function restoreDefenseShield(
  shield?: { grade: DefenseShieldGrade; round: number } | null
) {
  state = shield
    ? {
        grade: shield.grade,
        round: shield.round,
        phase: "stored",
        token: state.token + 1,
      }
    : {
        grade: null,
        round: null,
        phase: "hidden",
        token: state.token + 1,
      };
  publish();
}

export function subscribeDefenseShield(listener: () => void) {
  listeners.push(listener);
  return () => {
    listeners = listeners.filter((item) => item !== listener);
  };
}
