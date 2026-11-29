"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

import styles from "./EnemyAttackCounter.module.css";

/**
 * Rage aura (owner 2026-11-29, replaces the anger mark): a thin red aura welling up from the enemy's feet
 * while its attack meter is at zero. Sized from the enemy's own silhouette (the opaque part of its image),
 * so every enemy gets an aura that fits its body without per-enemy setup. Mounted into the enemy actor so
 * it moves and scales with the stage.
 */

const SAMPLE_W = 96;

type Box = { host: HTMLElement; left: number; top: number; width: number; height: number };

function findBody(): Box | null {
  const host = document.querySelector<HTMLElement>(".battle-spawn-actor-enemy");
  const img = host?.querySelector<HTMLImageElement>("img.battle-spawn-character");
  if (!host || !img || !img.complete || !img.naturalWidth) return null;
  const hostRect = host.getBoundingClientRect();
  const imgRect = img.getBoundingClientRect();
  if (!hostRect.width || !imgRect.width) return null;
  const scale = hostRect.width / (host.offsetWidth || hostRect.width);

  const h = Math.max(1, Math.round((SAMPLE_W * img.naturalHeight) / img.naturalWidth));
  const canvas = document.createElement("canvas");
  canvas.width = SAMPLE_W;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(img, 0, 0, SAMPLE_W, h);
  let data: Uint8ClampedArray;
  try {
    data = ctx.getImageData(0, 0, SAMPLE_W, h).data;
  } catch {
    return null;
  }
  let x0 = SAMPLE_W, x1 = -1, y0 = h, y1 = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < SAMPLE_W; x++) {
      if (data[(y * SAMPLE_W + x) * 4 + 3] <= 96) continue;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  }
  if (x1 < 0) return null;
  const toLocalX = (f: number) => (imgRect.left + f * imgRect.width - hostRect.left) / scale;
  const toLocalY = (f: number) => (imgRect.top + f * imgRect.height - hostRect.top) / scale;
  const left = toLocalX(x0 / SAMPLE_W), right = toLocalX((x1 + 1) / SAMPLE_W);
  const top = toLocalY(y0 / h), bottom = toLocalY((y1 + 1) / h);
  return { host, left, top, width: right - left, height: bottom - top };
}

export default function EnemyRageAura() {
  const [body, setBody] = useState<Box | null>(null);

  useEffect(() => {
    const update = () => setBody(findBody());
    update();
    const timer = window.setInterval(update, 1500);
    window.addEventListener("resize", update);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("resize", update);
    };
  }, []);

  if (!body) return null;
  // A little wider than the body, rising a little above it; the base sits on the feet.
  const w = body.width * 1.25, h = body.height * 1.15;
  const box = { left: body.left + body.width / 2 - w / 2, top: body.top + body.height - h, width: w, height: h };
  const wisps = Array.from({ length: 7 }, (_, i) => i);
  return createPortal(
    <>
      <div className={styles.aura} style={box} aria-hidden>
        <div className={styles.auraBase} />
        {wisps.map((i) => <div key={i} className={styles.auraWisp} style={{ ["--i" as string]: i }} />)}
      </div>
      <div className={`${styles.aura} ${styles.auraFront}`} style={box} aria-hidden>
        {wisps.slice(0, 4).map((i) => <div key={i} className={styles.auraWisp} style={{ ["--i" as string]: i * 2 + 1 }} />)}
      </div>
    </>,
    body.host,
  );
}
