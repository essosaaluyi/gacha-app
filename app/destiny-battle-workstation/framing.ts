import type { PortraitBox } from "./roster";

export const framingFields = {
  scale: { label: "サイズ", unit: "%", min: 10, max: 200 },
  x: { label: "横位置", unit: "px", min: -600, max: 600 },
  y: { label: "縦位置", unit: "px", min: -420, max: 420 },
} as const;

export type FramingField = keyof typeof framingFields;
export type PortraitFraming = Record<FramingField, number>;
export type SavedFraming = Partial<Record<string, PortraitFraming>>;
export type FighterSide = "player" | "enemy";

export const defaultFraming: PortraitFraming = { scale: 100, x: 0, y: 0 };
export const framingOrder: FramingField[] = ["scale", "x", "y"];
const storageKey = "destiny-battle.title-framing.v1";

export function sameFraming(first: PortraitFraming, second: PortraitFraming) {
  return framingOrder.every((field) => first[field] === second[field]);
}

const halfWidth = 960;
const stageHeight = 1080;

export function resolvePortraitBox(box: PortraitBox, side: FighterSide, framing: PortraitFraming): PortraitBox {
  const [x, y, width, height] = box;
  const scale = framing.scale / 100;
  const centerX = halfWidth * (side === "player" ? .5 : 1.5);
  const centerY = stageHeight / 2;
  return [
    centerX + (x - centerX) * scale + framing.x,
    centerY + (y - centerY) * scale + framing.y,
    width * scale,
    height * scale,
  ];
}

export function visiblePortraitRange(box: PortraitBox, side: FighterSide) {
  const [x, y, width, height] = box;
  const sideStart = side === "player" ? 0 : halfWidth;
  const left = Math.max(sideStart, x);
  const top = Math.max(0, y);
  const right = Math.min(sideStart + halfWidth, x + width);
  const bottom = Math.min(stageHeight, y + height);
  if (right <= left || bottom <= top) return null;
  return {
    left: `${(left - x) / width * 100}%`,
    top: `${(top - y) / height * 100}%`,
    width: `${(right - left) / width * 100}%`,
    height: `${(bottom - top) / height * 100}%`,
  };
}

export function fitPortraitInScene(box: PortraitBox, side: FighterSide): PortraitFraming {
  // Leave room for the upper banner, the central VS and the lower title.
  const [left, top, width, height] = side === "player" ? [38, 234, 626, 452] : [1256, 234, 626, 452];
  const scale = Math.min(framingFields.scale.max, Math.floor(Math.min(width / box[2], height / box[3]) * 100));
  const [x, y, w, h] = resolvePortraitBox(box, side, { ...defaultFraming, scale });
  return {
    scale,
    x: Math.round(left + (width - w) / 2 - x),
    y: Math.round(top + (height - h) / 2 - y),
  };
}

export function readFramingSnapshot() {
  try {
    return window.localStorage.getItem(storageKey);
  } catch {
    return null;
  }
}

export const emptyFramingSnapshot = () => null;

export function parseFramingSnapshot(raw: string | null): SavedFraming {
  if (!raw) return {};
  try {
    const data: unknown = JSON.parse(raw);
    if (!data || typeof data !== "object" || Array.isArray(data)) return {};
    const entries = Object.entries(data).filter(([key, value]) =>
      /^(player|enemy):[A-Z0-9-]+$/.test(key) &&
      value && typeof value === "object" &&
      framingOrder.every((field) => {
        const { min, max } = framingFields[field];
        return Number.isInteger(value[field]) && value[field] >= min && value[field] <= max;
      })
    );
    return Object.fromEntries(entries);
  } catch {
    return {};
  }
}

export function subscribeToFraming(onChange: () => void) {
  function onStorage(event: StorageEvent) {
    if (event.key === storageKey || event.key === null) onChange();
  }
  window.addEventListener("storage", onStorage);
  window.addEventListener(storageKey, onChange);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(storageKey, onChange);
  };
}

export function commitFraming(changes: SavedFraming) {
  const storage = window.localStorage;
  const next = { ...parseFramingSnapshot(storage.getItem(storageKey)), ...changes };
  storage.setItem(storageKey, JSON.stringify(next));
  window.dispatchEvent(new Event(storageKey));
}
