import type { FatalCutInTier } from "@/lib/battle-pixi/presentation/fatalCutInPlan";

// The 子役 cut-in of the player's Fatal Mode (see fatalCutInPlan.ts).
// The stage rolls the colour; FatalChildCutIn draws it.

export type FatalCutInState = { key: number; tier: FatalCutInTier; image: string | null };

let state: FatalCutInState = { key: 0, tier: "white", image: null };
const listeners = new Set<() => void>();

export function showFatalCutIn(tier: FatalCutInTier, image: string | null) {
  state = { key: state.key + 1, tier, image };
  listeners.forEach((listener) => listener());
}

export function getFatalCutInState() { return state; }

export function subscribeFatalCutIn(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
