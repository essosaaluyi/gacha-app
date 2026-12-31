"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  getMissFakeCutState,
  hideMissFakeCut,
  markMissFakeCutHeld,
  subscribeMissFakeCut,
} from "@/lib/battle-pixi/state/missFakeStore";
import { playSfx } from "@/lib/audio/sfxStore";
import styles from "./MissFakeCut.module.css";

// From the start of the open video to the flash that shows the card's face.
const OPEN_FLASH_SECONDS = 0.8;

// The card-open cut: blank on a miss-draw fake (owner 2026-12-14), CHANCE on an
// attack chance (owner 2026-12-28). Starts at lever-on with the camera panning
// in (a hard cut, no fade), holds the card face down until the third flip, then
// opens it and removes itself at the end. The next draw also clears it.
// Decides nothing.
export default function MissFakeCut() {
  const { key, cut, phase } = useSyncExternalStore(
    subscribeMissFakeCut,
    getMissFakeCutState,
    getMissFakeCutState
  );
  const openRef = useRef<HTMLVideoElement>(null);
  // Each layer is hidden until its first frame is up, so nothing flashes empty.
  const [laidShownKey, setLaidShownKey] = useState(-1);
  const [laidDoneKey, setLaidDoneKey] = useState(-1);
  const [openShownKey, setOpenShownKey] = useState(-1);
  const opening = cut !== null && phase === "released" && laidDoneKey === key;
  const chance = cut?.chance ?? false;

  useEffect(() => {
    if (!opening) return;
    void openRef.current?.play().catch(() => hideMissFakeCut(key));
  }, [key, opening]);

  useEffect(() => {
    const video = openRef.current;
    if (!opening || !chance || !video || openShownKey !== key) return;
    // Follow playback time so buffering cannot sound the reveal early.
    let frame = requestAnimationFrame(function check() {
      if (video.currentTime >= OPEN_FLASH_SECONDS) {
        playSfx("chanceIcon");
      } else {
        frame = requestAnimationFrame(check);
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [key, opening, chance, openShownKey]);

  if (!cut) return null;

  return (
    <div key={key} className={styles.cut} aria-hidden="true">
      <video
        className={styles.video}
        data-shown={laidShownKey === key}
        src={cut.set}
        autoPlay
        muted
        playsInline
        preload="auto"
        onPlaying={() => setLaidShownKey(key)}
        onEnded={() => {
          setLaidDoneKey(key);
          markMissFakeCutHeld(key);
        }}
        onError={() => hideMissFakeCut(key)}
      />
      <video
        ref={openRef}
        className={styles.video}
        data-shown={openShownKey === key}
        src={cut.open}
        muted
        playsInline
        preload="auto"
        onPlaying={() => setOpenShownKey(key)}
        onEnded={() => hideMissFakeCut(key)}
        onError={() => hideMissFakeCut(key)}
      />
    </div>
  );
}
