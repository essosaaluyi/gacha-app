"use client";

import { useEffect, useRef, useState } from "react";
import { getSfxMuted } from "@/lib/audio/sfxStore";
import { finishPlayerFatalModeOpening } from "@/lib/battle-pixi/state/playerFatalModeOpeningStore";
import { defaultFraming, parseFramingSnapshot, readFramingSnapshot } from "@/lib/destiny-title/framing";
import { createTitlePreview, sceneVideo } from "@/lib/destiny-title/preview";
import type { PreviewFighter } from "@/lib/destiny-title/roster";

import styles from "../PlayerFatalModeOpeningInsertTest.module.css";

const START_TIMEOUT_MS = 900;
const PLAY_TIMEOUT_MS = 7500;

export default function DestinyBattleTitle({ player, enemy, runKey, showFirstFrame }: {
  player: PreviewFighter;
  enemy: PreviewFighter;
  runKey: number;
  showFirstFrame: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const rendererRef = useRef<ReturnType<typeof createTitlePreview> | null>(null);
  const [preparation, setPreparation] = useState<"loading" | "ready" | "failed">("loading");
  const [painted, setPainted] = useState(false);
  const pairKey = `${player.id}/${enemy.id}`;

  // Decode frame zero and the current fighters before the shutter opens.
  useEffect(() => {
    const canvas = canvasRef.current;
    const video = videoRef.current;
    if (!canvas || !video) return;
    let cancelled = false;
    const fail = () => { if (!cancelled) setPreparation("failed"); };
    let renderer: ReturnType<typeof createTitlePreview>;
    try {
      renderer = createTitlePreview(canvas, video, () => setPainted(true), fail, 0);
    } catch {
      queueMicrotask(fail);
      return () => { cancelled = true; };
    }
    rendererRef.current = renderer;
    const saved = parseFramingSnapshot(readFramingSnapshot());
    renderer.setFraming(
      pairKey,
      saved[`player:${player.id}`] ?? defaultFraming,
      saved[`enemy:${enemy.id}`] ?? defaultFraming,
    );
    // Some browsers only decode video after play(). Wait for the portraits,
    // then start playback even if the first video frame hasn't arrived yet.
    void renderer.select(player, enemy).then((selected) => {
      if (!cancelled && selected) {
        setPreparation((current) => current === "loading" ? "ready" : current);
      }
    });
    if (video.error) fail();
    return () => {
      cancelled = true;
      renderer.dispose();
      rendererRef.current = null;
    };
  }, [player, enemy, pairKey]);

  useEffect(() => {
    const video = videoRef.current;
    const renderer = rendererRef.current;
    if (!runKey || !video) return;
    const finish = () => finishPlayerFatalModeOpening(runKey);
    if (preparation === "failed") { finish(); return; }
    const timeout = window.setTimeout(finish, preparation === "ready" ? PLAY_TIMEOUT_MS : START_TIMEOUT_MS);
    if (preparation !== "ready" || !renderer) return () => window.clearTimeout(timeout);

    let cancelled = false;
    video.muted = getSfxMuted();
    video.addEventListener("ended", finish);
    void renderer.play().catch(() => {
      if (cancelled) return;
      video.muted = true;
      void renderer.play().catch(() => { if (!cancelled) finish(); });
    });
    return () => {
      cancelled = true;
      window.clearTimeout(timeout);
      video.removeEventListener("ended", finish);
      video.pause();
    };
  }, [preparation, runKey]);

  const visible = (showFirstFrame || runKey !== 0) && painted && preparation === "ready";
  return (
    <div
      aria-hidden={!visible}
      aria-label={visible ? `Destiny Battle: ${player.name} vs ${enemy.name}` : undefined}
      className={styles.overlay}
      data-destiny-battle-title={visible && runKey ? pairKey : undefined}
      role={visible ? "img" : undefined}
      style={{ visibility: visible ? "visible" : "hidden" }}
    >
      <canvas className={styles.sequenceCanvas} height={720} ref={canvasRef} width={1280} />
      <video className={styles.titleSource} playsInline preload="auto" ref={videoRef} src={sceneVideo} />
    </div>
  );
}
