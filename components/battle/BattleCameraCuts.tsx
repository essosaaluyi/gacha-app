"use client";

import { useEffect, useRef } from "react";
import {
  canRequestBattleDraw,
  subscribeBattlePresentationFlow,
} from "@/lib/battle-pixi/state/battlePresentationFlowStore";

// While the battle waits for a draw, the field is shown as a short edit of
// three shots on a loop — a wide of both fighters, then a close shot of the
// player's side, then of the enemy's — each panning sideways while it holds,
// and dissolving into the next. (Owner reference, 2026-12-08: a
// three-shot idle loop of about 3.1 s / 2.3 s / 2.3 s; ours is held a little
// longer. Owner 2026-12-12: make the sideways move easy to see, and fade
// between shots instead of cutting; then: overlap the two shots, not a dip
// through dark.)
//
// The dissolve: at the change, the two layers are copied as they stand (the
// video's current frame drawn to a canvas) into a box above them, and that
// frozen copy fades out over the new shot. Only the outgoing shot holds still,
// and only for the fade.
//
// It is a 2D camera over the existing layers: the background video and the
// fighters are zoomed and panned together by the same amount, so they stay
// registered. The HUD and every overlay are left where they are. Anything
// other than waiting for a draw snaps back to the plain wide shot.
//
// BattlePanorama sways the same two layers with `transform`; this uses the
// independent `scale` and `translate` properties so the two compose.

type Shot = {
  /** How long the shot holds, ms. */
  holdMs: number;
  /** Zoom at the start and end of the hold (1 = the normal wide frame). */
  scale: [number, number];
  /** Point of the frame kept at the centre, start and end, as fractions. */
  center: [[number, number], [number, number]];
};

// The sideways travel a shot can have is limited by its zoom: the window is
// 1/scale of the frame wide, and it may not leave the frame. The wide shot is
// therefore held a little in (1.18) so it has room to pan.
const SHOTS: readonly Shot[] = [
  // Wide: both fighters, panning left to right.
  { holdMs: 4200, scale: [1.18, 1.2], center: [[0.43, 0.55], [0.57, 0.55]] },
  // Player side: the big figure at the left, panning right toward the enemy.
  // (The figure runs off the bottom even in the wide, so this sits on the
  // bottom edge to keep as much of it in as the zoom allows.)
  { holdMs: 2800, scale: [1.5, 1.52], center: [[0.34, 1], [0.46, 1]] },
  // Enemy side: the figure at the right-middle, panning back to the left.
  { holdMs: 2800, scale: [1.85, 1.9], center: [[0.73, 0.46], [0.6, 0.47]] },
];

/** Length of the dissolve from one shot into the next. */
const XFADE_MS = 650;
/** How long the first shot of a wait takes to ease in from the plain frame. */
const SETTLE_MS = 900;

const smoothstep = (x: number) => x * x * (3 - 2 * x);

const SCREEN = ".battle-cabinet-screen .bcab-screen";
const LAYERS = [".battle-background-layer", ".battle-spawn-scene"] as const;

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Keep the zoomed window inside the frame so no edge ever shows. */
function clampCenter(c: number, scale: number) {
  const half = 0.5 / scale;
  return Math.min(1 - half, Math.max(half, c));
}

function cutsDisabledByQuery() {
  try {
    return new URLSearchParams(window.location.search).get("cuts") === "0";
  } catch {
    return false;
  }
}

/** Copy both layers as they stand into `box` and fade the copy out. */
function dissolveFrom(screen: HTMLElement, box: HTMLElement) {
  box.getAnimations().forEach((animation) => animation.cancel());
  const copies: HTMLElement[] = [];
  for (const selector of LAYERS) {
    const el = screen.querySelector<HTMLElement>(selector);
    if (!el) continue;
    const copy = el.cloneNode(true) as HTMLElement;
    copy.removeAttribute("aria-label");
    // A cloned <video> starts blank; stand its current frame in on a canvas,
    // which takes the same class and so the same cover fit.
    const videos = el.querySelectorAll("video");
    copy.querySelectorAll("video").forEach((clonedVideo, i) => {
      const video = videos[i];
      const canvas = document.createElement("canvas");
      canvas.className = clonedVideo.className;
      canvas.width = video?.videoWidth || 1;
      canvas.height = video?.videoHeight || 1;
      try {
        if (video) canvas.getContext("2d")?.drawImage(video, 0, 0);
      } catch {
        // No frame to copy yet; the still behind it shows through.
      }
      clonedVideo.replaceWith(canvas);
    });
    copies.push(copy);
  }
  box.replaceChildren(...copies);
  const fade = box.animate([{ opacity: 1 }, { opacity: 0 }], {
    duration: XFADE_MS,
    easing: "ease-in-out",
    fill: "forwards",
  });
  fade.onfinish = () => box.replaceChildren();
}

export default function BattleCameraCuts() {
  const dissolveRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (cutsDisabledByQuery()) return;

    const ownBox = dissolveRef.current;
    let frame = 0;
    let idle = canRequestBattleDraw();
    // The edit restarts from the wide shot every time the wait begins.
    let idleSince = performance.now();
    const unsubscribe = subscribeBattlePresentationFlow(() => {
      const next = canRequestBattleDraw();
      if (next && !idle) idleSince = performance.now();
      idle = next;
    });

    const cycleMs = SHOTS.reduce((sum, shot) => sum + shot.holdMs, 0);
    const touched = new Set<HTMLElement>();
    // Which shot was shown last frame, to spot the change; null when not idle.
    let lastShot: number | null = null;

    const clear = (el: HTMLElement) => {
      el.style.removeProperty("scale");
      el.style.removeProperty("translate");
    };

    const tick = (now: number) => {
      frame = window.requestAnimationFrame(tick);
      const screen = document.querySelector<HTMLElement>(SCREEN);
      if (!screen) return;

      let scale = 1;
      let cx = 0.5;
      let cy = 0.5;
      const box = dissolveRef.current;
      if (idle) {
        const elapsed = now - idleSince;
        let t = elapsed % cycleMs;
        let shot = SHOTS[0];
        let index = 0;
        for (const [i, candidate] of SHOTS.entries()) {
          shot = candidate;
          index = i;
          if (t < candidate.holdMs) break;
          t -= candidate.holdMs;
        }
        // The layers still hold the outgoing shot here, so copy them now.
        const shotNumber = Math.floor(elapsed / cycleMs) * SHOTS.length + index;
        if (lastShot !== null && shotNumber !== lastShot && box) dissolveFrom(screen, box);
        lastShot = shotNumber;
        const p = Math.min(1, t / shot.holdMs);
        scale = lerp(shot.scale[0], shot.scale[1], p);
        cx = lerp(shot.center[0][0], shot.center[1][0], p);
        cy = lerp(shot.center[0][1], shot.center[1][1], p);

        // The very first shot of a wait starts from the plain frame the
        // battle was just showing, so it eases in from there.
        const firstShot = elapsed < SHOTS[0].holdMs;
        // Its pan also starts from the middle, so it never doubles back.
        if (firstShot) {
          const k = smoothstep(Math.min(1, elapsed / SETTLE_MS));
          scale = lerp(1, scale, k);
          cx = lerp(0.5, shot.center[1][0], p);
          cy = lerp(0.5, cy, k);
        }
        cx = clampCenter(cx, scale);
        cy = clampCenter(cy, scale);
      } else if (lastShot !== null) {
        lastShot = null;
        // Leaving the wait goes straight to the plain frame, no dissolve.
        box?.getAnimations().forEach((animation) => animation.cancel());
        box?.replaceChildren();
      }

      for (const selector of LAYERS) {
        const el = screen.querySelector<HTMLElement>(selector);
        if (!el) continue;
        if (scale === 1) {
          if (touched.has(el)) {
            clear(el);
            touched.delete(el);
          }
          continue;
        }
        // `translate` then `scale` both act about the element's own
        // transform-origin (BattlePanorama moves the field's), so solve for
        // the translate that puts (cx, cy) at the centre of the frame:
        //   p' = o + t + s(p - o)  and we want  p' = W/2 + s(p - c).
        const w = el.clientWidth;
        const h = el.clientHeight;
        const [ox, oy] = getComputedStyle(el)
          .transformOrigin.split(" ")
          .map((v) => parseFloat(v));
        const tx = w / 2 - ox + scale * (ox - cx * w);
        const ty = h / 2 - oy + scale * (oy - cy * h);
        el.style.scale = scale.toFixed(4);
        el.style.translate = `${tx.toFixed(2)}px ${ty.toFixed(2)}px`;
        touched.add(el);
      }
    };
    frame = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(frame);
      unsubscribe();
      touched.forEach(clear);
      ownBox?.replaceChildren();
    };
  }, []);

  // Same stacking level as the fighters and after them, so the fading copy
  // sits over both live layers and under the HUD and every overlay.
  return (
    <div
      ref={dissolveRef}
      aria-hidden="true"
      style={{ position: "absolute", inset: 0, zIndex: 12, pointerEvents: "none" }}
    />
  );
}
