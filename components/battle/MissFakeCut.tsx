"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  getMissFakeCutState,
  hideMissFakeCut,
  markMissFakeCutHeld,
  subscribeMissFakeCut,
} from "@/lib/battle-pixi/state/missFakeStore";
import styles from "./MissFakeCut.module.css";

// The card-open cut of a miss-draw fake (owner 2026-12-14). Starts at lever-on
// with the camera panning in (a hard cut, no fade), holds the card face down
// until the third flip, then opens it and removes itself when the video ends.
// The next draw also clears it. Decides nothing.
export default function MissFakeCut() {
  const { key, cut, phase } = useSyncExternalStore(
    subscribeMissFakeCut,
    getMissFakeCutState,
    getMissFakeCutState
  );
  const videoRef = useRef<HTMLVideoElement>(null);
  // Hidden until the first frame is up, so the cut never flashes an empty box.
  const [shownKey, setShownKey] = useState(-1);

  // Watch every frame for the hold point; timeupdate is too coarse (~250ms).
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !cut || phase !== "playing") return;
    let frame = 0;
    const check = () => {
      if (video.currentTime >= cut.holdAt) {
        video.pause();
        markMissFakeCutHeld();
        return;
      }
      frame = requestAnimationFrame(check);
    };
    frame = requestAnimationFrame(check);
    return () => cancelAnimationFrame(frame);
  }, [key, cut, phase]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || phase !== "released" || !video.paused) return;
    void video.play().catch(hideMissFakeCut);
  }, [key, phase]);

  if (!cut) return null;

  return (
    <div
      key={key}
      className={styles.cut}
      data-shown={shownKey === key ? "true" : "false"}
      aria-hidden="true"
    >
      <video
        ref={videoRef}
        className={styles.video}
        src={cut.src}
        autoPlay
        muted
        playsInline
        preload="auto"
        onPlaying={() => setShownKey(key)}
        onEnded={hideMissFakeCut}
        onError={hideMissFakeCut}
      />
    </div>
  );
}
