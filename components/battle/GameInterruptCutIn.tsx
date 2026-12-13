"use client";

import { type CSSProperties, useEffect, useRef, useState } from "react";
import BattleInterruptCutIn from "./BattleInterruptCutIn";
import original from "@/lib/battle-pixi/presentation/mamiInterruptClip.json";
import clip from "@/lib/battle-pixi/presentation/unifiedCutInClip.json";
import {
  cutInLightFilter,
  DEFAULT_CUT_IN_COLOR,
  type CutInColor,
} from "@/lib/battle-pixi/presentation/cutInColor";
import { CUT_IN_DURATION_MS, CUT_IN_FRAME_COUNT, DEFAULT_CUT_IN_ASSET } from "@/lib/battle-pixi/presentation/cutInRules";
import { currentPlayerCardImage } from "@/lib/cards/cardAssets";

type Atlas = { width: number; height: number; columns: number; rows: number; basePath: string };
type Layers = {
  plate: HTMLImageElement[];
  light: HTMLImageElement[];
  coins: HTMLImageElement[];
};
type PortraitCode = keyof typeof clip.portraits;
type RenderAssets = { original: HTMLImageElement[] } | (Layers & { portrait: HTMLImageElement });

const atlasCache = new Map<string, Promise<HTMLImageElement[]>>();
const portraitCache = new Map<string, Promise<HTMLImageElement>>();

function loadImage(path: string) {
  const image = new Image();
  image.src = path;
  return image.decode().then(() => image);
}

function sheetsFor(atlas: Atlas, prefix: string) {
  const path = atlas.basePath + "/" + prefix + "-";
  const existing = atlasCache.get(path);
  if (existing) return existing;
  const count = Math.ceil(CUT_IN_FRAME_COUNT / (atlas.columns * atlas.rows));
  const pending = Promise.all(
    Array.from({ length: count }, (_, index) => loadImage(path + index + ".webp")),
  ).catch((error: unknown) => {
    atlasCache.delete(path);
    throw error;
  });
  atlasCache.set(path, pending);
  return pending;
}

function portraitFor(asset: string, code: PortraitCode | undefined) {
  const path = code ? clip.basePath + "/" + code.toLowerCase() + ".webp" : asset;
  const existing = portraitCache.get(path);
  if (existing) return existing;
  const pending = loadImage(path).catch((error: unknown) => {
    portraitCache.delete(path);
    throw error;
  });
  portraitCache.set(path, pending);
  return pending;
}

function portraitCode(asset: string) {
  const code = asset.match(/^\/images\/cards\/player\/([^/]+)\//)?.[1];
  return code && Object.hasOwn(clip.portraits, code) ? code as PortraitCode : undefined;
}

function usesOriginal(code: PortraitCode | undefined, { tier, hue }: CutInColor) {
  return code === "UR1" && tier === "blue" && hue === 0;
}

export async function preloadCutIn(asset = DEFAULT_CUT_IN_ASSET, color = DEFAULT_CUT_IN_COLOR): Promise<RenderAssets> {
  const currentAsset = currentPlayerCardImage(asset);
  const code = portraitCode(currentAsset);
  if (usesOriginal(code, color)) return { original: await sheetsFor(original, "sheet") };
  const [plate, light, coins, portrait] = await Promise.all([
    sheetsFor(clip, "plate"),
    sheetsFor(clip, "light"),
    sheetsFor(clip, "coins"),
    portraitFor(currentAsset, code),
  ]);
  return { plate, light, coins, portrait };
}

function drawSheet(context: CanvasRenderingContext2D, sheets: HTMLImageElement[], atlas: Atlas, frame: number) {
  const capacity = atlas.columns * atlas.rows;
  const cell = frame % capacity;
  context.drawImage(
    sheets[Math.floor(frame / capacity)],
    (cell % atlas.columns) * atlas.width, Math.floor(cell / atlas.columns) * atlas.height,
    atlas.width, atlas.height, 0, 0, atlas.width, atlas.height,
  );
}

function drawPortrait(context: CanvasRenderingContext2D, portrait: HTMLImageElement, code: PortraitCode | undefined, frame: number) {
  if (frame < clip.firstPortraitFrame || frame > clip.lastPortraitFrame) return;
  const [x, y, scale, shakeX, shakeY, left, topLeft, right, topRight, , bottomRight, , bottomLeft] = clip.poses[frame];
  context.save();
  context.scale(clip.width / 1920, clip.height / 1080);
  context.translate(shakeX, shakeY);
  context.beginPath();
  context.moveTo(left, topLeft);
  context.lineTo(right, topRight);
  context.lineTo(right, bottomRight);
  context.lineTo(left, bottomLeft);
  context.closePath();
  context.clip();
  context.translate(x, y);
  context.rotate(clip.rotation * Math.PI / 180);
  if (code) {
    const [left, top, framing] = clip.portraits[code];
    context.scale(scale * framing, scale * framing);
    const height = portrait.naturalHeight * 2;
    context.drawImage(portrait, left, top, portrait.naturalWidth * 2, height);
    // The original face-off art can end at the crop where its panel used to start.
    const fadeWidth = 115;
    const fade = context.createLinearGradient(left, 0, left + fadeWidth, 0);
    fade.addColorStop(0, "#000");
    fade.addColorStop(1, "#0000");
    context.globalCompositeOperation = "destination-out";
    context.fillStyle = fade;
    context.fillRect(left, top, fadeWidth, height);
  } else {
    // A future or custom card can still use the cut-in before it gets a transparent portrait.
    const width = 720 * scale;
    context.drawImage(portrait, -width / 2, -width * 0.47, width, width * portrait.naturalHeight / portrait.naturalWidth);
  }
  context.restore();
}

const canvasStyle: CSSProperties = {
  position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", pointerEvents: "none",
};

type Props = {
  asset?: string;
  label?: string;
  accent?: string;
  durationMs?: number;
  color?: CutInColor;
  frame?: number;
};

export default function GameInterruptCutIn({
  asset = DEFAULT_CUT_IN_ASSET, label, accent, durationMs = CUT_IN_DURATION_MS, color = DEFAULT_CUT_IN_COLOR, frame,
}: Props) {
  const { tier, hue } = color;
  const code = portraitCode(currentPlayerCardImage(asset));
  const useOriginal = usesOriginal(code, color);
  const primaryRef = useRef<HTMLCanvasElement>(null);
  const portraitRef = useRef<HTMLCanvasElement>(null);
  const lightRef = useRef<HTMLCanvasElement>(null);
  const coinRef = useRef<HTMLCanvasElement>(null);
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let request = 0;
    const startedAt = performance.now();
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const heldFrame = frame ?? (reduceMotion ? Math.floor(CUT_IN_FRAME_COUNT / 2) : undefined);

    void preloadCutIn(asset, { tier, hue }).then((assets) => {
      if (cancelled) return;
      const primary = primaryRef.current?.getContext("2d");
      const portrait = portraitRef.current?.getContext("2d");
      const light = lightRef.current?.getContext("2d");
      const coins = coinRef.current?.getContext("2d");
      if (!primary || (!useOriginal && (!portrait || !light || !coins))) {
        setUnavailable(true);
        return;
      }
      const layers = [primary, portrait, light, coins];
      let previous = -1;
      const draw = (now: number) => {
        const index = heldFrame ?? Math.max(0, Math.floor((now - startedAt) * CUT_IN_FRAME_COUNT / durationMs));
        if (index !== previous) {
          for (const layer of layers) {
            if (layer) layer.clearRect(0, 0, layer.canvas.width, layer.canvas.height);
          }
          if (index >= CUT_IN_FRAME_COUNT) return;
          if ("original" in assets) {
            drawSheet(primary, assets.original, original, index);
          } else if (portrait && light && coins) {
            drawSheet(primary, assets.plate, clip, index);
            drawPortrait(portrait, assets.portrait, code, index);
            drawSheet(light, assets.light, clip, index);
            drawSheet(coins, assets.coins, clip, index);
            const filter = cutInLightFilter({ tier, hue }, index);
            primary.canvas.style.filter = filter;
            light.canvas.style.filter = filter;
          }
          previous = index;
        }
        // Reduced motion holds the middle image until the regular cut-in duration ends.
        if (frame === undefined) {
          if (now - startedAt < durationMs) request = requestAnimationFrame(draw);
          else for (const layer of layers) {
            if (layer) layer.clearRect(0, 0, layer.canvas.width, layer.canvas.height);
          }
        }
      };
      request = requestAnimationFrame(draw);
    }, () => {
      if (!cancelled) setUnavailable(true);
    });

    return () => {
      cancelled = true;
      cancelAnimationFrame(request);
    };
  }, [asset, code, durationMs, frame, hue, tier, useOriginal]);

  if (unavailable) return <BattleInterruptCutIn asset={asset} label={label} accent={accent} durationMs={durationMs} />;

  const dimensions = useOriginal ? original : clip;
  return (
    <div
      data-cut-in-clip={useOriginal ? "mami-v1" : "unified-v1"}
      data-cut-in-color={tier}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      style={{ position: "absolute", inset: 0, pointerEvents: "none" }}
    >
      <canvas ref={primaryRef} width={dimensions.width} height={dimensions.height} style={canvasStyle} />
      {!useOriginal && (
        <>
          <canvas ref={portraitRef} width={clip.width} height={clip.height} style={canvasStyle} />
          <canvas ref={lightRef} width={clip.width} height={clip.height} style={canvasStyle} />
          <canvas ref={coinRef} width={clip.width} height={clip.height} style={canvasStyle} />
        </>
      )}
    </div>
  );
}
