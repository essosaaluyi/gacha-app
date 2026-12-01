"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import type { CSSProperties } from "react";
import { subscribeFatalMode } from "@/lib/battle-pixi/state/fatalModeStore";
import { isFatalModeWindowOpen, subscribeFatalModeWindow } from "@/lib/battle-pixi/state/fatalModeWindowStore";
import { SLOT_FX } from "./slotFxStore";
import { clearSeals, getSealState, subscribeSeals, syncSeals } from "./slotSealStore";
import css from "./SlotSeals.module.css";

// TEST — see slotSealStore.ts. The row of sealed cards along the foot of the screen.

/** How long the turned cards stay after the judge has its result. */
const DONE_HOLD_MS = 2200;

export default function SlotSeals() {
  const seals = useSyncExternalStore(subscribeSeals, getSealState, getSealState);
  const windowOpen = useSyncExternalStore(subscribeFatalModeWindow, isFatalModeWindowOpen, () => false);

  useEffect(() => {
    if (!SLOT_FX.enabled || !SLOT_FX.seals) return;
    syncSeals();
    return subscribeFatalMode(syncSeals);
  }, []);

  // The window has left the screen with nothing turning: take the cards away.
  // Only on the way out: the first card is laid before the window opens.
  const wasOpen = useRef(windowOpen);
  useEffect(() => {
    const closed = wasOpen.current && !windowOpen;
    wasOpen.current = windowOpen;
    if (closed && getSealState().phase === "placing") clearSeals();
  }, [windowOpen]);

  // The result has been shown: the cards stay a moment, then go.
  useEffect(() => {
    if (seals.phase !== "done") return;
    const timer = window.setTimeout(clearSeals, DONE_HOLD_MS);
    return () => window.clearTimeout(timer);
  }, [seals.phase, seals.key]);

  if (!SLOT_FX.enabled || !SLOT_FX.seals || seals.phase === "idle" || seals.total <= 0) return null;

  return (
    <div className={css.row} data-phase={seals.phase} key={seals.key}>
      {Array.from({ length: seals.total }, (_, index) => {
        const card = index + 1;
        const laid = card <= seals.placed;
        const turned = card <= seals.flipped;
        const rainbow = turned && seals.rainbowAt === card;
        return (
          <div
            key={card}
            className={css.slot}
            data-laid={laid}
            data-turned={turned}
            data-rainbow={rainbow}
            data-dim={seals.phase !== "placing" && !turned && seals.rainbowAt !== null && card > seals.rainbowAt}
            style={{ "--i": index } as CSSProperties}
          >
            {laid && (
              <div className={css.card}>
                <div className={css.back}><span>封</span></div>
                <div className={css.face}>{rainbow ? <span>勝</span> : <span>－</span>}</div>
              </div>
            )}
            {rainbow && <i className={css.burst} />}
          </div>
        );
      })}
    </div>
  );
}
