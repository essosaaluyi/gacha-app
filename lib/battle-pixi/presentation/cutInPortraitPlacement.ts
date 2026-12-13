import { currentCardFrontImage } from "@/lib/cards/cardAssets";

export const placementFields = {
  x: { label: "横位置", unit: "px", min: -600, max: 600 },
  y: { label: "縦位置", unit: "px", min: -420, max: 420 },
  scale: { label: "サイズ", unit: "%", min: 25, max: 250 },
} as const;

export type PlacementField = keyof typeof placementFields;
export type CutInPortraitPlacement = Record<PlacementField, number>;
export const placementOrder: PlacementField[] = ["x", "y", "scale"];
export const defaultCutInPlacement: CutInPortraitPlacement = { x: 0, y: 0, scale: 100 };

const keyPrefix = "gacha:cut-in-placement:v1:";
const changeEvent = "cut-in-placement-change";

function placementKey(asset: string) {
  return keyPrefix + currentCardFrontImage(asset);
}

export function sameCutInPlacement(first: CutInPortraitPlacement, second: CutInPortraitPlacement) {
  return placementOrder.every((field) => first[field] === second[field]);
}

function isCutInPlacement(value: unknown): value is CutInPortraitPlacement {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<Record<PlacementField, unknown>>;
  return placementOrder.every((field) => {
    const coordinate = candidate[field];
    const { min, max } = placementFields[field];
    return typeof coordinate === "number" && Number.isInteger(coordinate) && coordinate >= min && coordinate <= max;
  });
}

export function readCutInPlacement(asset: string) {
  try {
    return window.localStorage.getItem(placementKey(asset));
  } catch {
    return null;
  }
}

export const emptyCutInPlacementSnapshot = () => null;

export function parseCutInPlacement(value: string | null): CutInPortraitPlacement {
  if (!value) return defaultCutInPlacement;
  try {
    const parsed: unknown = JSON.parse(value);
    return isCutInPlacement(parsed) ? parsed : defaultCutInPlacement;
  } catch {
    return defaultCutInPlacement;
  }
}

export function commitCutInPlacement(asset: string, placement: CutInPortraitPlacement) {
  if (!isCutInPlacement(placement)) return false;
  try {
    const key = placementKey(asset);
    if (sameCutInPlacement(placement, defaultCutInPlacement)) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, JSON.stringify(placement));
    window.dispatchEvent(new Event(changeEvent));
    return true;
  } catch {
    return false;
  }
}

export function subscribeToCutInPlacement(listener: () => void) {
  function onStorage(event: StorageEvent) {
    if (event.key === null || event.key.startsWith(keyPrefix)) listener();
  }
  window.addEventListener("storage", onStorage);
  window.addEventListener(changeEvent, listener);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(changeEvent, listener);
  };
}
