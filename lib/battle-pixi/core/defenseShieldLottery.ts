// The Defense shield's two result lotteries: the grade a triple Defense
// earns, and whether a stored shield saves the player from the enemy's
// Fatal attack. Pure; state/defenseShieldStore.ts keeps the stored shield.

import { chance, defaultRng, pickWeighted, type Rng } from "@/lib/battle-pixi/core/rng";

export type DefenseShieldGrade = "blue" | "green" | "red" | "purple";

export type DefenseShieldResolution = {
  grade: DefenseShieldGrade;
  survivalChance: number;
  survived: boolean;
};

export const DEFENSE_SHIELD_GRADE_RULES: readonly {
  grade: DefenseShieldGrade;
  acquisitionWeight: number;
  survivalChance: number;
}[] = [
  { grade: "blue", acquisitionWeight: 0.5, survivalChance: 0.2 },
  { grade: "green", acquisitionWeight: 0.25, survivalChance: 0.4 },
  { grade: "red", acquisitionWeight: 0.2, survivalChance: 0.8 },
  { grade: "purple", acquisitionWeight: 0.05, survivalChance: 1 },
];

/** Dev-only pins (URL ?shield-grade= / ?shield-survival=), read by the caller. */
export type DefenseShieldForce = {
  grade?: DefenseShieldGrade | null;
  survival?: "success" | "fail" | null;
};

/** The grade a triple Defense earns. A forced grade rolls nothing. */
export function rollDefenseShieldGrade(
  rng: Rng = defaultRng,
  forced: DefenseShieldGrade | null = null
): DefenseShieldGrade {
  if (forced) return forced;
  return pickWeighted(
    DEFENSE_SHIELD_GRADE_RULES.map((rule) => ({ grade: rule.grade, weight: rule.acquisitionWeight })),
    rng
  ).grade;
}

export function defenseShieldSurvivalChance(grade: DefenseShieldGrade) {
  return DEFENSE_SHIELD_GRADE_RULES.find((rule) => rule.grade === grade)!.survivalChance;
}

/** Whether this stored shield saves the player. A forced outcome rolls nothing. */
export function rollDefenseShieldSurvival(
  grade: DefenseShieldGrade,
  rng: Rng = defaultRng,
  forced: "success" | "fail" | null = null
): DefenseShieldResolution {
  const survivalChance = defenseShieldSurvivalChance(grade);
  const survived =
    forced === "success" ? true : forced === "fail" ? false : chance(survivalChance, rng);
  return { grade, survivalChance, survived };
}
