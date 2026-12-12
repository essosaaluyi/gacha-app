export const framingFields = {
  scale: { label: "サイズ", unit: "%", min: 50, max: 200 },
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
