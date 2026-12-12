"use client";

import { useEffect, useRef, useState } from "react";
import { createTitlePreview, sceneVideo } from "./preview";
import { enemies, players, type PreviewFighter } from "./roster";
import styles from "./workstation.module.css";

function FighterPicker({
  id,
  label,
  value,
  fighters,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  fighters: PreviewFighter[];
  onChange: (id: string) => void;
}) {
  return (
    <div className={styles.field}>
      <label htmlFor={id}>{label}</label>
      <select id={id} value={value} onChange={(event) => onChange(event.target.value)}>
        {fighters.map((fighter) => (
          <option key={fighter.id} value={fighter.id}>
            {fighter.id} · {fighter.name}
          </option>
        ))}
      </select>
    </div>
  );
}

export default function DestinyBattleWorkstation() {
  const [playerId, setPlayerId] = useState("R3");
  const [enemyId, setEnemyId] = useState("NME1");
  const [drawnPair, setDrawnPair] = useState("");
  const [previewError, setPreviewError] = useState("");
  const [playError, setPlayError] = useState("");
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const previewRef = useRef<ReturnType<typeof createTitlePreview> | null>(null);
  const player = players.find((fighter) => fighter.id === playerId) ?? players[0];
  const enemy = enemies.find((fighter) => fighter.id === enemyId) ?? enemies[0];
  const ready = drawnPair === `${player.id}/${enemy.id}` && !previewError;

  useEffect(() => {
    const canvas = canvasRef.current;
    const video = videoRef.current;
    if (!canvas || !video) return;
    let mounted = true;
    try {
      const preview = createTitlePreview(canvas, video, setDrawnPair, setPreviewError);
      previewRef.current = preview;
      return () => {
        mounted = false;
        previewRef.current = null;
        preview.dispose();
      };
    } catch (error) {
      console.error(error);
      queueMicrotask(() => {
        if (mounted) setPreviewError("この環境でプレビューを開始できませんでした。");
      });
      return () => { mounted = false; };
    }
  }, []);

  useEffect(() => {
    void previewRef.current?.select(player, enemy);
  }, [player, enemy]);

  function changeFighter(side: "player" | "enemy", id: string) {
    if (id === (side === "player" ? playerId : enemyId)) return;
    if (previewRef.current) setPreviewError("");
    setPlayError("");
    setDrawnPair("");
    if (side === "player") setPlayerId(id);
    else setEnemyId(id);
  }

  async function play() {
    try {
      setPlayError("");
      await previewRef.current?.play();
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError")) {
        setPlayError("再生を開始できませんでした。もう一度お試しください。");
      }
    }
  }

  return (
    <main className={styles.page} lang="ja">
      <div className={styles.workstation}>
        <header className={styles.heading}>
          <h1>DESTINY BATTLE</h1>
          <p>タイトル画面ワークステーション</p>
        </header>

        <div className={styles.controls}>
          <FighterPicker id="destiny-player" label="味方・左" value={playerId} fighters={players}
            onChange={(id) => changeFighter("player", id)} />
          <FighterPicker id="destiny-enemy" label="敵・右" value={enemyId} fighters={enemies}
            onChange={(id) => changeFighter("enemy", id)} />
          <button type="button" className={styles.play} onClick={play} disabled={!ready}>
            <span aria-hidden="true">▶</span> 演出を再生
          </button>
        </div>

        <div className={styles.stage} aria-busy={!ready && !previewError}>
          <canvas ref={canvasRef} width={1280} height={720} role="img"
            aria-label={`対戦タイトルプレビュー。左は${player.name}、右は${enemy.name}`} />
          <video ref={videoRef} className={styles.media} src={sceneVideo} preload="auto" playsInline aria-hidden="true" />
          {!ready && (
            <div className={styles.stageStatus} role="status">
              {previewError || "プレビューを読み込み中"}
            </div>
          )}
        </div>
        {playError && <p className={styles.playError} role="status">{playError}</p>}
      </div>
    </main>
  );
}
