export const ALLY_PRESENTATION_KEY = "gacha-battle:ally-presentation";
export const DEFAULT_ALLY_PRESENTATION = {
  x: 3, y: 11, scale: 89,
  summonEnabled: false, summonMs: 420, summonRise: 8, summonScale: 85,
};
export type AllyPresentation = typeof DEFAULT_ALLY_PRESENTATION;

export const ALLY_IDLE_CONTROLS = [
  { key: "x", label: "左右", min: -35, max: 35 },
  { key: "y", label: "上下", min: -35, max: 35 },
  { key: "scale", label: "サイズ", min: 40, max: 180 },
] as const;

export const ALLY_SUMMON_CONTROLS = [
  { key: "summonMs", label: "召喚時間", min: 120, max: 3000, unit: " ms" },
  { key: "summonRise", label: "下から浮き上がる距離", min: 0, max: 30, unit: "%" },
  { key: "summonScale", label: "出現時のサイズ（待機時に対して）", min: 40, max: 150, unit: "%" },
] as const;

export function allyPresentationKey(character: string, side: "player" | "enemy" = "player") {
  return side === "enemy" ? `gacha-battle:enemy-placement:${character}` : `${ALLY_PRESENTATION_KEY}:${character}`;
}

export function defaultAllyPresentation(character: string, side: "player" | "enemy" = "player"): AllyPresentation {
  if (side === "enemy") return { ...DEFAULT_ALLY_PRESENTATION, x: 0, y: 0, scale: character === "1" ? 118 : 100 };
  if (character === "R1") return { ...DEFAULT_ALLY_PRESENTATION, y: 12, scale: 83 };
  if (character === "R3") return { ...DEFAULT_ALLY_PRESENTATION, x: 1, y: 28, scale: 138 };
  if (character === "SR2") return { ...DEFAULT_ALLY_PRESENTATION, x: 12, y: 24, scale: 124 };
  // Back-view stills (2026-11-22): framed like R3, large in the lower-left foreground.
  if (character === "SR1") return { ...DEFAULT_ALLY_PRESENTATION, x: 7, y: 17, scale: 146 };
  if (character === "SR3") return { ...DEFAULT_ALLY_PRESENTATION, x: 3, y: 11, scale: 110 };
  if (character === "SSR2") return { ...DEFAULT_ALLY_PRESENTATION, x: 3, y: 6, scale: 110 };
  if (character === "R4") return { ...DEFAULT_ALLY_PRESENTATION, x: 3, y: 11, scale: 109, summonEnabled: true, summonMs: 2400, summonRise: 8, summonScale: 59 };
  return character === "R2" ? { ...DEFAULT_ALLY_PRESENTATION, x: -3, scale: 96 } : DEFAULT_ALLY_PRESENTATION;
}

export function readAllyPresentation(character: string, side: "player" | "enemy" = "player"): AllyPresentation {
  const defaults = defaultAllyPresentation(character, side);
  try {
    const shared = side === "enemy" || character === "R2" || character === "R3" || character === "R4" || character === "SR1" || character === "SR2" || character === "SR3" || character === "SSR2" ? null : window.localStorage.getItem(ALLY_PRESENTATION_KEY);
    const saved = JSON.parse(window.localStorage.getItem(allyPresentationKey(character, side)) ?? shared ?? "null");
    const placement = { ...defaults, summonEnabled: typeof saved?.summonEnabled === "boolean" ? saved.summonEnabled : defaults.summonEnabled };
    for (const { key, min, max } of [...ALLY_IDLE_CONTROLS, ...ALLY_SUMMON_CONTROLS]) {
      const value = saved?.[key];
      if (Number.isFinite(value)) placement[key] = Math.max(min, Math.min(max, value));
    }
    return placement;
  } catch {
    return defaults;
  }
}
