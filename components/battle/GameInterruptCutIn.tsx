"use client";

import { useEffect, useRef, useState } from "react";
import BattleInterruptCutIn from "./BattleInterruptCutIn";
import clip from "@/lib/battle-pixi/presentation/mamiInterruptClip.json";
import { isMamiInterruptCutIn } from "@/lib/battle-pixi/presentation/cutInRules";

const framesPerSheet = clip.columns * clip.rows;
let loading: Promise<HTMLImageElement[]> | undefined;

export function preloadMamiInterruptCutIn() {
  loading ??= Promise.all(
    Array.from({ length: Math.ceil(clip.frameCount / framesPerSheet) }, async (_, index) => {
      const image = new Image();
      image.src = clip.basePath + "/sheet-" + index + ".webp";
      await image.decode();
      return image;
    }),
  ).catch((error: unknown) => {
    loading = undefined;
    throw error;
  });
  return loading;
}

type Props = {
  asset?: string;
  label?: string;
  accent?: string;
  durationMs: number;
};

function MamiInterruptCutIn(props: Props) {
  const { durationMs, label } = props;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let request = 0;
    const startedAt = performance.now();
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    void preloadMamiInterruptCutIn().then((sheets) => {
      if (cancelled) return;
      const context = canvasRef.current?.getContext("2d");
      if (!context) {
        setUnavailable(true);
        return;
      }
      let previousFrame = -1;
      const draw = (now: number) => {
        const frame = reduceMotion
          ? Math.floor(clip.frameCount / 2)
          : Math.max(0, Math.floor((now - startedAt) * clip.frameCount / durationMs));
        if (frame !== previousFrame) {
          context.clearRect(0, 0, clip.width, clip.height);
          if (frame >= clip.frameCount) return;
          const cell = frame % framesPerSheet;
          context.drawImage(
            sheets[Math.floor(frame / framesPerSheet)],
            (cell % clip.columns) * clip.width,
            Math.floor(cell / clip.columns) * clip.height,
            clip.width, clip.height,
            0, 0, clip.width, clip.height,
          );
          previousFrame = frame;
        }
        if (!reduceMotion) request = requestAnimationFrame(draw);
      };
      request = requestAnimationFrame(draw);
    }, () => {
      if (!cancelled) setUnavailable(true);
    });

    return () => {
      cancelled = true;
      cancelAnimationFrame(request);
    };
  }, [durationMs]);

  if (unavailable) return <BattleInterruptCutIn {...props} />;

  return (
    <canvas
      ref={canvasRef}
      width={clip.width}
      height={clip.height}
      data-cut-in-clip="mami-v1"
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", pointerEvents: "none" }}
    />
  );
}

export default function GameInterruptCutIn(props: Props) {
  return isMamiInterruptCutIn(props.asset)
    ? <MamiInterruptCutIn {...props} />
    : <BattleInterruptCutIn {...props} />;
}
