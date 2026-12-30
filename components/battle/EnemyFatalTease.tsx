"use client";

/* eslint-disable @next/next/no-img-element -- The browser composites this portrait into the battle overlay. */
import { type CSSProperties, useSyncExternalStore } from "react";
import {
  emptyCutInPlacementSnapshot, parseCutInPlacement, readCutInPlacement, subscribeToCutInPlacement,
  type CutInPortraitPlacement,
} from "@/lib/battle-pixi/presentation/cutInPortraitPlacement";
import { getEnemyCutInPortrait } from "@/lib/battle-pixi/presentation/premiumCutInPortraits";
import styles from "./EnemyFatalTease.module.css";

export type EnemyFatalTeaseProps = {
  active: boolean;
  stage: "anticipation" | "warning";
  stops: 0 | 1 | 2 | 3;
  enemyImage: string;
  enemyName: string;
  placement?: CutInPortraitPlacement;
};

export default function EnemyFatalTease({ active, stage, stops, enemyImage, enemyName, placement }: EnemyFatalTeaseProps) {
  const savedPlacement = useSyncExternalStore(
    subscribeToCutInPlacement, () => readCutInPlacement(enemyImage), emptyCutInPlacementSnapshot,
  );
  if (!active) return null;
  const visible = stops > 0 || stage === "warning";
  const portrait = getEnemyCutInPortrait(enemyImage);
  const { x, y, scale } = placement ?? parseCutInPlacement(enemyImage, savedPlacement);
  const portraitStyle = {
    "--portrait-x": `${x / 19.2}cqw`, "--portrait-y": `${y / 10.8}cqh`, "--portrait-zoom": scale / 100,
  } as CSSProperties;
  return (
    <div className={styles.overlay} data-stage={stage} data-stops={stops}
      role="img" aria-label={stage === "warning" ? `${enemyName}：敵の攻撃` : `${enemyName}：警戒演出`}>
      {visible && <>
        <div className={styles.portrait} data-premium={portrait !== enemyImage} style={portraitStyle} aria-hidden="true">
          <img src={portrait} alt="" draggable={false} />
        </div>
        <div className={styles.heartbeat} aria-hidden="true" />
        <div className={styles.waves} aria-hidden="true"><i /><i /><i /></div>
      </>}
      {stage === "warning" && <div className={styles.warning} aria-hidden="true">
        <div className={`${styles.tape} ${styles.topTape}`}><span>DANGER / DANGER / DANGER / DANGER / DANGER / DANGER / DANGER / DANGER / </span></div>
        <p className={styles.title}>ENEMY&apos;S ATTACK</p>
        <p className={styles.name}>{enemyName}</p>
        <div className={`${styles.tape} ${styles.bottomTape}`}><span>DANGER / DANGER / DANGER / DANGER / DANGER / DANGER / DANGER / DANGER / </span></div>
      </div>}
    </div>
  );
}
