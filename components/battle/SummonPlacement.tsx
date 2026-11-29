"use client";

import { useEffect, useMemo, useState } from "react";
import type { CSSProperties } from "react";
import CardFrame from "@/components/gacha/CardFrame";
import styles from "./BattleSummonPanel.module.css";

/** A rectangle in the hand overlay's own (cabinet-local, normally 1920x1080) coordinates. */
export type LocalRect = { x: number; y: number; w: number; h: number };

/** Dock card size (CabinetPlayerDock .card: 220 wide, 2:3). */
const CARD_W = 220;
const CARD_H = 330;

/** Owner 2026-11-29: the summon card is laid on the dock by hand, then the dock "reads" it. */
export const PLACE_TRAVEL_MS = 620;
export const PLACE_LOWER_MS = 340;
export const READ_MS = 1300;
export const PLACEMENT_TOTAL_MS = PLACE_TRAVEL_MS + PLACE_LOWER_MS + READ_MS;

/** Where the dock shows its card: exactly centred in the drop target (CabinetPlayerDock .target is a centring flex box). */
export function dockCardRect(target: LocalRect): LocalRect {
  return { x: target.x + (target.w - CARD_W) / 2, y: target.y + (target.h - CARD_H) / 2, w: CARD_W, h: CARD_H };
}

/**
 * Shown while a hand card can be summoned: where to put it. Soft when idle, bright and
 * pulsing while a card is being dragged, solid once the card is over the dock.
 */
export function DropHint({ target, dragging, over }: { target: LocalRect; dragging: boolean; over: boolean }) {
  return (
    <div className={styles.hint} data-dragging={dragging || undefined} data-over={over || undefined} aria-hidden="true">
      <div className={styles.hintFrame} style={{ left: target.x, top: target.y, width: target.w, height: target.h }} />
      <div className={styles.hintArrow} style={{ left: target.x + target.w + 18, top: target.y + target.h / 2 }}>
        <span className={styles.hintText}>{over ? "RELEASE!" : "PLACE IT HERE"}</span>
        <svg viewBox="0 0 120 60" className={styles.hintArrowSvg}>
          <path d="M4 30 L44 4 V20 H116 V40 H44 V56 Z" />
        </svg>
      </div>
    </div>
  );
}

const TRACE_COLORS = ["#3dff9e", "#ffb347", "#b46bff", "#40d8ff", "#ff5fa2"];

type Trace = { d: string; color: string; delay: number; width: number };

/** Right-angle circuit traces leaving the placed card and running round the dock. */
function makeTraces(card: LocalRect, bounds: LocalRect): Trace[] {
  const traces: Trace[] = [];
  const grid = 12;
  const snap = (v: number) => Math.round(v / grid) * grid;
  const clampX = (v: number) => Math.max(bounds.x + 10, Math.min(bounds.x + bounds.w - 10, v));
  const clampY = (v: number) => Math.max(bounds.y + 10, Math.min(bounds.y + bounds.h - 10, v));
  for (let i = 0; i < 22; i++) {
    // Start on the card's edge, heading outward.
    const side = i % 4;
    let x = side === 0 ? card.x : side === 1 ? card.x + card.w : card.x + Math.random() * card.w;
    let y = side === 2 ? card.y : side === 3 ? card.y + card.h : card.y + Math.random() * card.h;
    x = snap(x); y = snap(y);
    let horizontal = side < 2;
    let dir = side === 0 || side === 2 ? -1 : 1;
    let d = `M ${x} ${y}`;
    const turns = 3 + Math.floor(Math.random() * 3); // owner 2026-11-29 (2nd): short and fine
    for (let t = 0; t < turns; t++) {
      const step = snap(14 + Math.random() * 40);
      if (horizontal) x = clampX(x + dir * step); else y = clampY(y + dir * step);
      d += ` L ${x} ${y}`;
      horizontal = !horizontal;
      dir = Math.random() < 0.5 ? -1 : 1;
    }
    traces.push({ d, color: TRACE_COLORS[i % TRACE_COLORS.length], delay: Math.random() * 420, width: 0.22 + Math.random() * 0.2 }); // owner 2026-11-29: hairlines
  }
  return traces;
}

/**
 * The card travels from where it was dropped, lifted like it is held, is lowered and pressed
 * onto the dock, then coloured LED traces run out of it round the dock ("reading" the card).
 */
/** dest: the dock's own card slot (CabinetPlayerDock [data-card-slot]), measured, so it lands exactly there. */
export function PlacementFlight({ image, rarity, from, dest, bounds }: { image: string; rarity: string; from: { x: number; y: number }; dest: LocalRect; bounds: LocalRect }) {
  const traces = useMemo(() => makeTraces(dest, bounds), [dest.x, dest.y, bounds.x, bounds.y, bounds.w, bounds.h]); // eslint-disable-line react-hooks/exhaustive-deps
  const [reading, setReading] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setReading(true), PLACE_TRAVEL_MS + PLACE_LOWER_MS);
    return () => window.clearTimeout(timer);
  }, []);
  const vars = {
    "--from-x": `${from.x - (dest.x + dest.w / 2)}px`,
    "--from-y": `${from.y - (dest.y + dest.h / 2)}px`,
    "--travel-ms": `${PLACE_TRAVEL_MS}ms`,
    "--lower-ms": `${PLACE_LOWER_MS}ms`,
    left: dest.x, top: dest.y, width: dest.w, height: dest.h,
  } as CSSProperties;
  return (
    <div className={styles.placement} aria-hidden="true">
      {reading && <svg className={styles.traces} style={{ "--read-ms": `${READ_MS}ms`, clipPath: `inset(${bounds.y}px calc(100% - ${bounds.x + bounds.w}px) calc(100% - ${bounds.y + bounds.h}px) ${bounds.x}px)` } as CSSProperties}>
        {traces.map((trace, i) => <g key={i} style={{ "--trace-color": trace.color, "--trace-delay": `${trace.delay}ms` } as CSSProperties}>
          <path className={styles.traceGlow} d={trace.d} pathLength={100} strokeWidth={trace.width * 3} />
          <path className={styles.traceLine} d={trace.d} pathLength={100} strokeWidth={trace.width} />
        </g>)}
      </svg>}
      <div className={styles.placedShadow} style={vars} />
      <div className={styles.placedCard} style={vars} data-reading={reading || undefined}>
        {/* The same markup as the dock card, so the hand-over to the real card does not jump. */}
        <span style={{ display: "flex", alignItems: "center", justifyContent: "center", width: "100%", height: "100%" }}>
          <CardFrame src={image} alt="" rarity={rarity} plain />
        </span>
      </div>
    </div>
  );
}
