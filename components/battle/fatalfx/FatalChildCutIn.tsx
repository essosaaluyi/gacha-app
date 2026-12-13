"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { getFatalCutInState, showFatalCutIn, subscribeFatalCutIn } from "@/lib/battle-pixi/state/fatalCutInStore";
import { FATAL_CUT_IN_TIERS, type FatalCutInTier } from "@/lib/battle-pixi/presentation/fatalCutInPlan";
import { getCurrentPlayerBattleCard } from "@/lib/battle-pixi/state/playerBattleCardStore";
import GameInterruptCutIn from "../GameInterruptCutIn";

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
 * colour and starts the cut-in after the hand settles.
 */
export default function FatalChildCutIn() {
  const [initialKey] = useState(() => getFatalCutInState().key);
  const cutIn = useSyncExternalStore(subscribeFatalCutIn, getFatalCutInState, getFatalCutInState);

  useEffect(() => {
    const tier = previewTier();
    if (!tier) return;
    const timer = window.setTimeout(() => showFatalCutIn(tier, getCurrentPlayerBattleCard()?.image ?? null), 2500);
    return () => window.clearTimeout(timer);
  }, []);

  if (cutIn.key === initialKey) return null;

  return (
    <div style={{ position: "absolute", inset: 0, zIndex: 9996, pointerEvents: "none" }} data-fatal-cut-in={cutIn.tier} data-fatal-cut-in-key={cutIn.key}>
      <GameInterruptCutIn key={cutIn.key} asset={cutIn.image ?? undefined} color={{ tier: cutIn.tier, hue: 0 }} />
    </div>
  );
}
