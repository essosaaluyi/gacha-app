"use client";

import { useCallback, useEffect, useSyncExternalStore } from "react";
import {
  finishChancePointsReveal,
  getChancePointsAudioElapsedMs,
  getChancePointsRevealState,
  subscribeChancePointsReveal,
} from "@/lib/battle-pixi/state/chancePointsRevealStore";
import ChancePointsRevealView, { chancePointsVideoSrc } from "./ChancePointsRevealView";
import { loadChanceGoldAtlas } from "./chanceGoldMotion";

export default function ChancePointsRevealOverlay() {
  const { active, key } = useSyncExternalStore(
    subscribeChancePointsReveal,
    getChancePointsRevealState,
    getChancePointsRevealState,
  );

  useEffect(() => {
    loadChanceGoldAtlas();
  }, []);

  const complete = useCallback(() => {
    const current = getChancePointsRevealState();
    if (current.key === key && current.active === active) finishChancePointsReveal();
  }, [active, key]);

  if (!active) return null;

  return (
    <ChancePointsRevealView
      key={key}
      points={active.points}
      background={chancePointsVideoSrc(active.cardName)}
      readAudioElapsedMs={getChancePointsAudioElapsedMs}
      onComplete={complete}
    />
  );
}
