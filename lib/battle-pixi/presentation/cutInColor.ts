import { FATAL_CUT_IN_TIERS, type FatalCutInTier } from "./fatalCutInPlan";
import { currentPlayerCardImage } from "@/lib/cards/cardAssets";

export type CutInColor = { tier: FatalCutInTier; hue: number };

export const DEFAULT_CUT_IN_COLOR: CutInColor = { tier: "blue", hue: 0 };
export const CUT_IN_COLOR_LABEL: Record<FatalCutInTier, string> = {
  white: "白", blue: "青", green: "緑", red: "赤", rainbow: "レインボー",
};

const keyPrefix = "gacha:interrupt-color:v1:";
const changeEvent = "interrupt-color-change";

export function readInterruptColorValue(asset?: string) {
  if (!asset) return "";
  try {
    return localStorage.getItem(keyPrefix + currentPlayerCardImage(asset)) ?? "";
  } catch {
    return "";
  }
}

export function parseInterruptColor(value: string): CutInColor {
  const [name, rawHue] = value.split(":");
  const tier = FATAL_CUT_IN_TIERS.find((option) => option === name);
  const hue = Number(rawHue);
  if (!tier || !Number.isInteger(hue) || Math.abs(hue) > 180) return DEFAULT_CUT_IN_COLOR;
  return { tier, hue };
}

export function saveInterruptColor(asset: string, color: CutInColor | null) {
  try {
    const key = keyPrefix + currentPlayerCardImage(asset);
    if (color) localStorage.setItem(key, `${color.tier}:${color.hue}`);
    else localStorage.removeItem(key);
    window.dispatchEvent(new Event(changeEvent));
    return true;
  } catch {
    return false;
  }
}

export function subscribeInterruptColors(listener: () => void) {
  window.addEventListener("storage", listener);
  window.addEventListener(changeEvent, listener);
  return () => {
    window.removeEventListener("storage", listener);
    window.removeEventListener(changeEvent, listener);
  };
}

export function cutInLightFilter({ tier, hue }: CutInColor, frame: number) {
  if (tier === "white") return "grayscale(1) brightness(1.25)";
  const degrees = { blue: 0, green: -86, red: 153, rainbow: frame * 8 };
  const rotation = degrees[tier] + hue;
  return rotation === 0 ? "none" : `hue-rotate(${rotation}deg)`;
}
