"use client";

import { useEffect, useMemo, useSyncExternalStore } from "react";
import { getFatalCutInState, showFatalCutIn, subscribeFatalCutIn } from "@/lib/battle-pixi/state/fatalCutInStore";
import { FATAL_CUT_IN_TIERS, type FatalCutInTier } from "@/lib/battle-pixi/presentation/fatalCutInPlan";
import FatalCutIn from "./FatalCutIn";
import { DEFAULT_FATAL_FX } from "./fatalFxSettings";

// Dev-only preview: /battle?fatalBand=1&fatalCutIn=rainbow plays that colour
// once (white, blue, green, red or rainbow).
const previewTier = (): FatalCutInTier | null => {
  if (process.env.NODE_ENV === "production") return null;
  const value = new URLSearchParams(window.location.search).get("fatalCutIn");
  return FATAL_CUT_IN_TIERS.find((tier) => tier === value) ?? null;
};

/**
 * The 子役 cut-in of the player's Fatal Mode: over the attack movie (9995)
 * and the band, behind the silver shutter insert (9997). The stage rolls the
 * colour (fatalCutInPlan.ts) and shows it on the hand's first flip.
 */
export default function FatalChildCutIn() {
  const cutIn = useSyncExternalStore(subscribeFatalCutIn, getFatalCutInState, getFatalCutInState);
  const settings = useMemo(
    () => ({ ...DEFAULT_FATAL_FX.cutIn, imageSrc: cutIn.image ?? DEFAULT_FATAL_FX.cutIn.imageSrc }),
    [cutIn.image],
  );

  useEffect(() => {
    const tier = previewTier();
    if (!tier) return;
    const timer = window.setTimeout(() => showFatalCutIn(tier, null), 2500);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <div style={{ position: "absolute", inset: 0, zIndex: 9996, pointerEvents: "none" }} data-fatal-cut-in={cutIn.key > 0 ? cutIn.tier : undefined} data-fatal-cut-in-key={cutIn.key}>
      <FatalCutIn settings={settings} tier={cutIn.tier} playKey={cutIn.key} />
    </div>
  );
}
