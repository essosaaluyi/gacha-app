"use client";

import { useLayoutEffect, useRef, useSyncExternalStore } from "react";
import {
  getAttackFakeoutInsertState,
  subscribeAttackFakeoutInsert,
} from "@/lib/battle-pixi/state/attackFakeoutInsertStore";
import styles from "./AttackFakeoutInsert.module.css";
import { createDialogueCamera, frameDialogueSpeaker } from "./attackDialogueCamera";

const HOLD_MS = 1560;

export default function AttackFakeoutInsert() {
  const { inserts, phase } = useSyncExternalStore(
    subscribeAttackFakeoutInsert, getAttackFakeoutInsertState, getAttackFakeoutInsertState,
  );
  const latest = inserts.at(-1);
  const exiting = phase === "exiting";
  const trackRef = useRef<HTMLDivElement>(null);
  const subtitleRef = useRef<HTMLParagraphElement>(null);
  const cameraRef = useRef<ReturnType<typeof createDialogueCamera> | null>(null);

  useLayoutEffect(() => {
    const screen = trackRef.current?.parentElement;
    if (!screen) return;
    const camera = createDialogueCamera(screen);
    cameraRef.current = camera;
    return () => camera.reset();
  }, []);

  useLayoutEffect(() => {
    const screen = trackRef.current?.parentElement;
    const camera = cameraRef.current;
    const subtitle = subtitleRef.current;
    if (!screen || !camera) return;
    // A silent item (miss-draw fake) moves the camera in with no line.
    const silent = latest?.silent === true;
    if (!latest || exiting || (!silent && (!latest.line || !subtitle))) {
      camera.move(null);
      return;
    }

    let release = 0;
    const showSubtitle = () => {
      if (subtitle) subtitle.dataset.captionState = "showing";
      release = window.setTimeout(() => {
        if (subtitle) subtitle.dataset.captionState = "leaving";
        camera.move(null);
      }, HOLD_MS);
    };
    const framing = window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ? null : frameDialogueSpeaker(screen, latest.side);
    camera.move(framing, framing ? showSubtitle : undefined);
    if (!framing) showSubtitle();
    return () => window.clearTimeout(release);
  }, [latest, exiting]);

  return (
    <div ref={trackRef} className={styles.track} role="status">
      {latest?.line && (
        <p key={latest.id} ref={subtitleRef} className={styles.subtitle} data-attack-fakeout-side={latest.side}
          data-tone={latest.tone} data-exiting={exiting || undefined}>{latest.line}</p>
      )}
    </div>
  );
}
