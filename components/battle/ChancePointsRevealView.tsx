"use client";

import { useEffect, useRef } from "react";
import {
  CHANCE_GOLD_HEIGHT,
  CHANCE_GOLD_WIDTH,
  createChanceGoldPainter,
} from "./chanceGoldMotion";
import styles from "./ChancePointsRevealView.module.css";

const STALL_LIMIT_MS = 2200;
const FALLBACK_HOLD_MS = 3200;
const MAX_REVEAL_MS = 30_000;

export function chancePointsVideoSrc(cardName: string) {
  return `/videos/points-gain-mp4/${cardName}.mp4`;
}

export default function ChancePointsRevealView({
  points,
  background,
  readAudioElapsedMs,
  onComplete,
}: {
  points: number;
  background: string;
  readAudioElapsedMs?: () => number | null;
  onComplete?: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!canvas || !video) return;

    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const paint = createChanceGoldPainter(canvas, points, preference.matches);
    let frame = 0;
    let finished = false;
    let videoClock = 0;
    let lastProgress = performance.now();
    let fallback: { started: number; offset: number; end: number } | null = null;

    const finish = () => {
      if (finished) return;
      finished = true;
      window.cancelAnimationFrame(frame);
      window.clearTimeout(backstop);
      onComplete?.();
    };
    const ended = () => {
      if (fallback) return;
      paint?.(readAudioElapsedMs?.() ?? video.currentTime * 1000);
      finish();
    };

    function render(now: number) {
      if (finished || !video) return;
      if (!fallback) {
        const next = video.currentTime * 1000;
        if (next !== videoClock) {
          videoClock = next;
          lastProgress = now;
        }
        if (video.error || (!video.ended && now - lastProgress >= STALL_LIMIT_MS)) {
          fallback = { started: now, offset: videoClock, end: Math.max(FALLBACK_HOLD_MS, videoClock + 900) };
          video.pause();
        }
      }
      const elapsed = fallback ? fallback.offset + now - fallback.started : videoClock;
      paint?.(readAudioElapsedMs?.() ?? elapsed);
      if (fallback && elapsed >= fallback.end) {
        finish();
        return;
      }
      frame = window.requestAnimationFrame(render);
    }

    const backstop = window.setTimeout(finish, MAX_REVEAL_MS);
    video.addEventListener("ended", ended);
    frame = window.requestAnimationFrame(render);
    return () => {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(backstop);
      video.removeEventListener("ended", ended);
    };
  }, [background, onComplete, points, readAudioElapsedMs]);

  return (
    <div className={styles.overlay}>
      <video
        ref={videoRef}
        className={styles.media}
        src={background}
        autoPlay
        muted
        playsInline
        preload="auto"
        aria-hidden="true"
      />
      <canvas
        ref={canvasRef}
        className={styles.media}
        width={CHANCE_GOLD_WIDTH}
        height={CHANCE_GOLD_HEIGHT}
        role="img"
        aria-label={`+${points} ポイント`}
      >
        +{points} ポイント
      </canvas>
    </div>
  );
}
