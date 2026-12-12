"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  getEnemyAttackCounter,
  getEnemyAttackCounterMax,
  subscribeEnemyAttackCounter,
} from "@/lib/battle-pixi/state/enemyAttackCounterStore";
import {
  getEnemyAttackModeTurnsLeft,
  isEnemyAttackModeActive,
  subscribeEnemyAttackMode,
} from "@/lib/battle-pixi/state/enemyAttackModeStore";
import EnemyRageAura from "./EnemyRageAura";
import styles from "./EnemyAttackCounter.module.css";

const SEGMENTS = ["a", "b", "c", "d", "e", "f", "g"] as const;
const GLYPHS = ["abcdef", "bc", "abdeg", "abcdg", "bcfg", "acdfg", "acdefg", "abc", "abcdefg", "abcdfg"];
const ORNAMENT_START = 77;
const ORNAMENT_STEP_MS = 80;
const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

function SegmentedNumber({ value }: { value: number }) {
  return Array.from(String(value).padStart(2, "0"), (digit, index) => (
    <span className={styles.digit} key={index}>
      {SEGMENTS.map((segment) => (
        <i
          key={segment}
          className={styles.segment}
          data-segment={segment}
          data-lit={GLYPHS[Number(digit)]?.includes(segment) || undefined}
        />
      ))}
    </span>
  ));
}

function ClockOrnament() {
  const [value, setValue] = useState(ORNAMENT_START);

  useEffect(() => {
    const motionPreference = window.matchMedia(REDUCED_MOTION);
    let timer: number | undefined;
    const syncPreference = () => {
      window.clearInterval(timer);
      if (motionPreference.matches) return;
      const startedAt = performance.now();
      timer = window.setInterval(() => {
        const step = Math.floor((performance.now() - startedAt) / ORNAMENT_STEP_MS) % 100;
        setValue((100 + ORNAMENT_START - step) % 100);
      }, ORNAMENT_STEP_MS);
    };

    syncPreference();
    motionPreference.addEventListener("change", syncPreference);
    return () => {
      window.clearInterval(timer);
      motionPreference.removeEventListener("change", syncPreference);
    };
  }, []);

  return <span className={`${styles.number} ${styles.ornament}`}><SegmentedNumber value={value} /></span>;
}

export default function EnemyAttackCounter() {
  const counter = useSyncExternalStore(subscribeEnemyAttackCounter, getEnemyAttackCounter, getEnemyAttackCounter);
  const max = useSyncExternalStore(subscribeEnemyAttackCounter, getEnemyAttackCounterMax, getEnemyAttackCounterMax);
  const fatal = useSyncExternalStore(subscribeEnemyAttackMode, isEnemyAttackModeActive, isEnemyAttackModeActive);
  const remaining = useSyncExternalStore(subscribeEnemyAttackMode, getEnemyAttackModeTurnsLeft, getEnemyAttackModeTurnsLeft);
  const ready = !fatal && counter <= 0;
  const low = !fatal && !ready && max > 0 && counter <= max * 0.25;
  const turns = fatal ? remaining : counter;
  const turnsRef = useRef<HTMLSpanElement>(null);
  const previous = useRef({ turns, fatal });

  useEffect(() => {
    const last = previous.current;
    previous.current = { turns, fatal };
    if (last.fatal !== fatal || turns >= last.turns || window.matchMedia(REDUCED_MOTION).matches) return;
    const flash = turnsRef.current?.animate(
      [{ filter: "brightness(1.75)" }, { filter: "brightness(1)" }],
      { duration: 235, easing: "ease-out" },
    );
    return () => flash?.cancel();
  }, [turns, fatal]);

  return (
    <div
      className={styles.counter}
      data-state={fatal ? "fatal" : ready ? "ready" : low ? "low" : "normal"}
      role="img"
      aria-label={
        fatal ? `Enemy Fatal attack window: ${remaining} following rescue draws remaining`
          : ready ? "Enemy Fatal ready: each Empty game has a 50 percent entry chance; other results do not enter"
          : `Enemy attacks in ${counter} of ${max} draws`
      }
    >
      {ready && <EnemyRageAura />}
      <span className={styles.casing} aria-hidden />
      {(ready || fatal) && <span className={styles.alert} aria-hidden>{fatal ? "FATAL" : "DANGER"}</span>}
      <div className={styles.window} aria-hidden>
        <span className={styles.readout}>
          <span ref={turnsRef} className={`${styles.number} ${styles.turns}`}><SegmentedNumber value={turns} /></span>
          <span className={styles.colon} />
          <ClockOrnament />
        </span>
        <span className={styles.unit}>LEFT</span>
      </div>
    </div>
  );
}
