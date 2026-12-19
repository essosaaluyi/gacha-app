"use client";

import { useState, useSyncExternalStore } from "react";
import type { CSSProperties, ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import ally from "@/components/battle/AllyPresentation.module.css";
import { BattleRigCanvas, type BattleRigStatus } from "@/components/battle/rigby/BattleRigCanvas";
import { R1_ORIGINAL, R1_RIG_DURATION } from "@/components/battle/rigby/r1Assets";
import { DEFAULT_ALLY_PRESENTATION, readAllyPresentation } from "@/lib/battle-pixi/presentation/allyPresentation";
import styles from "./preview.module.css";

const listenToMotionPreference = (listener: () => void) => {
  const query = window.matchMedia("(prefers-reduced-motion: reduce)");
  query.addEventListener("change", listener);
  return () => query.removeEventListener("change", listener);
};
const prefersMotion = () => !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const subscribePlacement = (listener: () => void) => {
  window.addEventListener("storage", listener);
  window.addEventListener("focus", listener);
  return () => {
    window.removeEventListener("storage", listener);
    window.removeEventListener("focus", listener);
  };
};
const currentPlacement = () => JSON.stringify(readAllyPresentation("R1"));
const initialPlacement = () => JSON.stringify(DEFAULT_ALLY_PRESENTATION);

function Stage({ gameSize, field, children }: {
  gameSize: boolean;
  field: boolean;
  children: ReactNode;
}) {
  const placement = JSON.parse(useSyncExternalStore(subscribePlacement, currentPlacement, initialPlacement));
  const frame = `${styles.stage}${field ? ` ${styles.field}` : ""}`;
  return (
    <div className={`${frame}${gameSize ? ` ${styles.gameSize} battle-cabinet-screen` : ""}`}>
      <div className={gameSize ? "battle-spawn-scene" : undefined}>
        <div className={gameSize ? "battle-spawn-camera" : undefined}>
          <div className={gameSize ? `battle-spawn-actor battle-spawn-actor-player ${ally.actor}` : undefined} style={{
            "--ally-idle-x": `${placement.x}%`,
            "--ally-idle-y": `${placement.y}%`,
            "--ally-idle-scale": placement.scale / 100,
          } as CSSProperties}>
            <div className={gameSize ? "battle-spawn-character-slot battle-spawn-character-idle" : undefined} data-ally-settled>
              {children}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function R1Preview() {
  const [playing, setPlaying] = useState<boolean>();
  const [speed, setSpeed] = useState(1);
  const [bones, setBones] = useState(false);
  const [mesh, setMesh] = useState(false);
  const [field, setField] = useState(false);
  const [gameSize, setGameSize] = useState(false);
  const [status, setStatus] = useState<BattleRigStatus>("loading");
  const motion = useSyncExternalStore(listenToMotionPreference, prefersMotion, () => true);
  const running = playing ?? motion;
  const characterClass = `${styles.character}${gameSize ? " battle-spawn-character" : ""}`;
  const reference = <Image unoptimized loading="eager" className={characterClass} src={R1_ORIGINAL}
    width={1112} height={834} alt="籠に入った三つ子のドラゴンの原画" />;

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <div>
          <h1>R1 待機モーション</h1>
          <p>Triplets Baby Dragon · {R1_RIG_DURATION}秒ループ</p>
        </div>
        <Link href="/battle?start=summon&ally=R1&enemy=1&r1-rig=1" className={styles.battleLink}>
          実バトルで試す <span aria-hidden="true">↗</span>
        </Link>
      </header>
      <div className={styles.toolbar} aria-label="プレビュー設定">
        <button type="button" onClick={() => setPlaying(!running)} disabled={status !== "ready"}>
          {running ? "一時停止" : "再生"}
        </button>
        <label>速度 <select value={speed} onChange={(event) => setSpeed(Number(event.target.value))}>
          {[0.25, 0.5, 1, 1.5, 2].map((value) => <option key={value} value={value}>{value}×</option>)}
        </select></label>
        <label><input type="checkbox" checked={bones} onChange={(event) => setBones(event.target.checked)} /> ボーン</label>
        <label><input type="checkbox" checked={mesh} onChange={(event) => setMesh(event.target.checked)} /> メッシュ</label>
        <label><input type="checkbox" checked={field} onChange={(event) => setField(event.target.checked)} /> バトル背景</label>
        <label><input type="checkbox" checked={gameSize} onChange={(event) => setGameSize(event.target.checked)} /> ゲーム内サイズ</label>
      </div>
      <div className={styles.comparison}>
        <section aria-labelledby="original">
          <h2 id="original">原画</h2>
          <Stage gameSize={gameSize} field={field}>{reference}</Stage>
        </section>
        <section aria-labelledby="animated">
          <h2 id="animated">Rigby2D{status === "ready" && running ? " · 再生中" : ""}</h2>
          <Stage gameSize={gameSize} field={field}>
            {status !== "ready" && reference}
            <BattleRigCanvas rig="r1" className={characterClass} controls={{ playing: running, speed, bones, mesh }}
              onStatus={setStatus} />
          </Stage>
          <p role="status" className={styles.status}>
            {status === "loading" && "リグを読み込み中"}
            {status === "unavailable" && "リグを表示できなかったため、原画を表示しています。"}
          </p>
        </section>
      </div>
    </main>
  );
}
