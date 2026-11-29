"use client";

import { useEffect, useRef, useState } from "react";

import {
  getEnemyAttackCounter,
  getEnemyAttackCounterMax,
  subscribeEnemyAttackCounter,
} from "@/lib/battle-pixi/state/enemyAttackCounterStore";
import { isEnemyAttackModeActive, getEnemyAttackModeTurnsLeft, subscribeEnemyAttackMode } from "@/lib/battle-pixi/state/enemyAttackModeStore";

import EnemyRageAura from "./EnemyRageAura";
import styles from "./EnemyAttackCounter.module.css";

/** More segments than this would be too thin to read; the level then rounds to the nearest one. */
const MAX_SEGMENTS = 16;

/** Top of the tube green, bottom red: the colour a segment has by its height, whatever is left. */
function segmentColor(fromTop: number, count: number) {
  const t = count <= 1 ? 1 : fromTop / (count - 1);
  return `hsl(${Math.round(130 * (1 - t))} 85% 50%)`;
}

export default function EnemyAttackCounter() {
  const [counter, setCounter] = useState(getEnemyAttackCounter());
  const [max, setMax] = useState(getEnemyAttackCounterMax());
  const [fatal, setFatal] = useState(isEnemyAttackModeActive());
  const [remaining, setRemaining] = useState(getEnemyAttackModeTurnsLeft());
  const [drained, setDrained] = useState<{ index: number; key: number } | null>(null);
  const lastLit = useRef<number | null>(null);

  useEffect(() => subscribeEnemyAttackMode(() => {
    setFatal(isEnemyAttackModeActive());
    setRemaining(getEnemyAttackModeTurnsLeft());
  }), []);

  useEffect(() => subscribeEnemyAttackCounter(() => {
    setCounter(getEnemyAttackCounter());
    setMax(getEnemyAttackCounterMax());
  }), []);

  const segments = Math.max(1, Math.min(MAX_SEGMENTS, max));
  const ratio = !fatal && max > 0 ? Math.max(0, Math.min(1, counter / max)) : 0;
  const lit = Math.round(ratio * segments);
  const ready = !fatal && counter <= 0;

  // A draw that drains the level flares the segment(s) that just went out.
  useEffect(() => {
    const before = lastLit.current;
    lastLit.current = lit;
    if (before !== null && lit < before) setDrained({ index: segments - before, key: Date.now() });
  }, [lit, segments]);

  return (
    <div
      className={`enemy-attack-gauge ${styles.meter} ${!fatal && ratio > 0 && ratio <= 0.25 ? styles.low : ""}`}
      role="img"
      aria-label={
        fatal ? `Enemy Fatal attack window: ${remaining} following rescue draws remaining`
          : ready ? "Enemy Fatal ready: each Empty game has a 50 percent entry chance; other results do not enter"
          : `Enemy attacks in ${counter} of ${max} draws`
      }
    >
      {ready && <EnemyRageAura />}
      {ready && (
        <div className={styles.alert} aria-hidden>
          <span className={styles.alertText}>DANGER</span>
        </div>
      )}
      <div className={styles.tube}>
        <div className={styles.segments}>
          {Array.from({ length: segments }, (_, i) => {
            const on = i >= segments - lit;
            const isDrained = !on && drained && i >= drained.index && i < segments - lit;
            return (
              <div
                key={isDrained ? `d${i}-${drained.key}` : i}
                className={styles.segment}
                style={{ ["--seg-color" as string]: segmentColor(i, segments) }}
                data-on={on || undefined}
                data-drained={isDrained || undefined}
              />
            );
          })}
        </div>
      </div>
      {fatal ? (
        <div className={styles.fatal}>FATAL<br />{remaining}G</div>
      ) : (
        <div className={styles.count}>{counter}</div>
      )}
    </div>
  );
}
