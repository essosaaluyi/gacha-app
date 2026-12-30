"use client";

import { type CSSProperties, useEffect, useRef, useState } from "react";
import BattleInterruptCutIn from "./BattleInterruptCutIn";
import clip from "@/lib/battle-pixi/presentation/unifiedCutInClip.json";
import {
  cutInLightFilter,
  DEFAULT_CUT_IN_COLOR,
  type CutInColor,
} from "@/lib/battle-pixi/presentation/cutInColor";
import {
  parseCutInPlacement, readCutInPlacement, type CutInPortraitPlacement,
} from "@/lib/battle-pixi/presentation/cutInPortraitPlacement";
import { CUT_IN_DURATION_MS, CUT_IN_FRAME_COUNT, DEFAULT_CUT_IN_ASSET } from "@/lib/battle-pixi/presentation/cutInRules";
import { getPlayerCutInPortrait, type PortraitCropEdges } from "@/lib/battle-pixi/presentation/premiumCutInPortraits";
import { currentPlayerCardImage } from "@/lib/cards/cardAssets";

const PORTRAIT_WIDTH = 1920;
const PORTRAIT_HEIGHT = 1080;
type Atlas = { width: number; height: number; columns: number; rows: number; basePath: string };
type RenderAssets = {
  plate: HTMLImageElement[];
  light: HTMLImageElement[];
  coins: HTMLImageElement[];
  portrait: HTMLImageElement;
};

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

function portraitFor(path: string) {
  const existing = portraitCache.get(path);
  if (existing) {
    portraitCache.delete(path);
    portraitCache.set(path, existing);
    return existing;
  }
  const pending = loadImage(path);
  if (portraitCache.size >= 4) {
    const oldest = portraitCache.keys().next().value;
    if (oldest !== undefined) portraitCache.delete(oldest);
  }
  portraitCache.set(path, pending);
  void pending.catch(() => {
    if (portraitCache.get(path) === pending) portraitCache.delete(path);
  });
  return pending;
}

export async function preloadCutIn(asset = DEFAULT_CUT_IN_ASSET): Promise<RenderAssets> {
  const currentAsset = currentPlayerCardImage(asset);
  const [plate, light, coins, portrait] = await Promise.all([
    sheetsFor(clip, "plate"),
    sheetsFor(clip, "light"),
    sheetsFor(clip, "coins"),
    portraitFor(getPlayerCutInPortrait(currentAsset)?.src ?? currentAsset),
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

function featherPortraitCrop(
  context: CanvasRenderingContext2D,
  x: number, y: number, width: number, height: number,
  edges: PortraitCropEdges,
) {
  const { left, top, right, bottom } = edges;
  context.globalCompositeOperation = "destination-in";

  if (left !== undefined || right !== undefined) {
    const fade = context.createLinearGradient(x, y, x + width, y);
    if (left !== undefined) fade.addColorStop(Math.max(0, left - 0.004), "transparent");
    fade.addColorStop(left === undefined ? 0 : left + 0.085, "#000");
    fade.addColorStop(right === undefined ? 1 : right - 0.085, "#000");
    if (right !== undefined) fade.addColorStop(Math.min(1, right + 0.004), "transparent");
    context.fillStyle = fade;
    context.fillRect(x, y, width, height);
  }

  if (top !== undefined || bottom !== undefined) {
    const fade = context.createLinearGradient(x, y, x, y + height);
    if (top !== undefined) fade.addColorStop(Math.max(0, top - 0.004), "transparent");
    fade.addColorStop(top === undefined ? 0 : top + 0.06, "#000");
    fade.addColorStop(bottom === undefined ? 1 : bottom - 0.1, "#000");
    if (bottom !== undefined) fade.addColorStop(Math.min(1, bottom + 0.004), "transparent");
    context.fillStyle = fade;
    context.fillRect(x, y, width, height);
  }
}

function drawPortrait(
  context: CanvasRenderingContext2D,
  portrait: HTMLImageElement,
  framing: number[] | undefined,
  cropEdges: PortraitCropEdges | undefined,
  placement: CutInPortraitPlacement,
  frame: number,
) {
  if (frame < clip.firstPortraitFrame || frame > clip.lastPortraitFrame) return;
  const [x, y, scale, shakeX, shakeY, left, topLeft, right, topRight, , bottomRight, , bottomLeft] = clip.poses[frame];
  context.save();
  context.translate(shakeX, shakeY);
  context.beginPath();
  context.moveTo(left, topLeft);
  context.lineTo(right, topRight);
  context.lineTo(right, bottomRight);
  context.lineTo(left, bottomLeft);
  context.closePath();
  context.clip();
  context.translate(x + placement.x, y + placement.y);
  context.rotate(clip.rotation * Math.PI / 180);
  const [anchorX, anchorY, width] = framing ?? [0.5, 0.31, 720];
  const height = width * portrait.naturalHeight / portrait.naturalWidth;
  const artX = -width * anchorX;
  const artY = -height * anchorY;
  const portraitScale = scale * placement.scale / 100;
  context.scale(portraitScale, portraitScale);
  context.imageSmoothingQuality = "high";
  context.drawImage(portrait, artX, artY, width, height);
  if (cropEdges) featherPortraitCrop(context, artX, artY, width, height, cropEdges);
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
  placement?: CutInPortraitPlacement;
};

export default function GameInterruptCutIn({
  asset = DEFAULT_CUT_IN_ASSET, label, accent, durationMs = CUT_IN_DURATION_MS, color = DEFAULT_CUT_IN_COLOR, frame, placement,
}: Props) {
  const { tier, hue } = color;
  const { framing, cropEdges } = getPlayerCutInPortrait(asset) ?? {};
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
    const portraitPlacement = placement ?? parseCutInPlacement(asset, readCutInPlacement(asset));

    void preloadCutIn(asset).then((assets) => {
      if (cancelled) return;
      const primary = primaryRef.current?.getContext("2d");
      const portrait = portraitRef.current?.getContext("2d");
      const light = lightRef.current?.getContext("2d");
      const coins = coinRef.current?.getContext("2d");
      if (!primary || !portrait || !light || !coins) {
        setUnavailable(true);
        return;
      }
      const layers = [primary, portrait, light, coins];
      let previous = -1;
      const draw = (now: number) => {
        const index = heldFrame ?? Math.max(0, Math.floor((now - startedAt) * CUT_IN_FRAME_COUNT / durationMs));
        if (index !== previous) {
          for (const layer of layers) {
            layer.clearRect(0, 0, layer.canvas.width, layer.canvas.height);
          }
          if (index >= CUT_IN_FRAME_COUNT) return;
          drawSheet(primary, assets.plate, clip, index);
          drawPortrait(portrait, assets.portrait, framing, cropEdges, portraitPlacement, index);
          drawSheet(light, assets.light, clip, index);
          drawSheet(coins, assets.coins, clip, index);
          const filter = cutInLightFilter({ tier, hue }, index);
          primary.canvas.style.filter = filter;
          light.canvas.style.filter = filter;
          previous = index;
        }
        // Reduced motion holds the middle image until the regular cut-in duration ends.
        if (frame === undefined) {
          if (now - startedAt < durationMs) request = requestAnimationFrame(draw);
          else for (const layer of layers) {
            layer.clearRect(0, 0, layer.canvas.width, layer.canvas.height);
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
  }, [asset, cropEdges, durationMs, frame, framing, hue, placement, tier]);

  if (unavailable) return <BattleInterruptCutIn asset={asset} label={label} accent={accent} durationMs={durationMs} />;

  return (
    <div
      data-cut-in-clip="unified-v2"
      data-cut-in-color={tier}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      style={{ position: "absolute", inset: 0, pointerEvents: "none" }}
    >
      <canvas ref={primaryRef} width={clip.width} height={clip.height} style={canvasStyle} />
      <canvas ref={portraitRef} width={PORTRAIT_WIDTH} height={PORTRAIT_HEIGHT} style={canvasStyle} />
      <canvas ref={lightRef} width={clip.width} height={clip.height} style={canvasStyle} />
      <canvas ref={coinRef} width={clip.width} height={clip.height} style={canvasStyle} />
    </div>
  );
}
