"use client";
/* eslint-disable @next/next/no-img-element -- Existing local card backs. */
import { useEffect, useRef, useState, type RefObject } from "react";
import CardFrame from "@/components/gacha/CardFrame";
import { resolvePlayerCardBack } from "@/lib/cards/cardAssets";
import styles from "./CabinetPlayerDock.module.css";
import { CABINET_PLAYER_DOCK_BACK_QUADS, CABINET_PLAYER_DOCK_OUTLET } from "./CabinetPlayerDock.geometry";
import { cardQuadCssMatrix, type CardQuad } from "@/lib/battle-pixi/presentation/cardQuadProjection";

export type CabinetPlayerDockProps = {
  dropTargetRef: RefObject<HTMLDivElement | null>;
  activeCard: { name: string; image: string; rarity: string } | null;
  acceptingDrop: boolean;
  dropActive?: boolean;
  onInspect: () => void;
  outletPhase: "empty" | "prepared" | "dealing";
  preparedCount?: 0 | 1 | 2 | 3;
  onPull?: () => void;
  backImages?: readonly string[];
  /** A draw is being decided: the frame's light runs a loading sweep. */
  loading?: boolean;
};

// The light ring around the whole left column, in the dock's own coordinates (see .dock::after):
// the ::after box is 276×618 at (-8,-8) and the light sits 2–6px outside it.
const RING = { x: -12, y: -12, w: 284, h: 626, r: 14 };
const SVG_ORIGIN = { x: -16, y: -16 };
const rx = (x: number) => x - SVG_ORIGIN.x, ry = (y: number) => y - SVG_ORIGIN.y;
// One half of the ring, from the top centre round one side to the bottom centre (dir -1 = left).
function halfRing(dir: 1 | -1) {
  const { x, y, w, h, r } = RING, cx = x + w / 2, edge = dir === 1 ? x + w : x, inner = edge - dir * r;
  const sweep = dir === 1 ? 1 : 0;
  return `M ${rx(cx)} ${ry(y)} H ${rx(inner)} A ${r} ${r} 0 0 ${sweep} ${rx(edge)} ${ry(y + r)} V ${ry(y + h - r)} A ${r} ${r} 0 0 ${sweep} ${rx(inner)} ${ry(y + h)} H ${rx(cx)}`;
}

/** One loading sweep, in ms. Must match the dockSweep animation in CabinetPlayerDock.module.css. */
const SWEEP_MS = 1200;

/**
 * The draw's decision is shorter than a sweep (about 0.75s), so once started the sweep always runs to
 * the end of its current lap instead of being cut off half way round.
 */
function useLatchedLoading(loading: boolean) {
  const [shown, setShown] = useState(false);
  const startedAt = useRef(0);
  useEffect(() => {
    if (loading) {
      const frame = requestAnimationFrame(() => {
        setShown((was) => { if (!was) startedAt.current = performance.now(); return true; });
      });
      return () => cancelAnimationFrame(frame);
    }
    const elapsed = performance.now() - startedAt.current;
    const timer = window.setTimeout(() => setShown(false), SWEEP_MS - (elapsed % SWEEP_MS));
    return () => window.clearTimeout(timer);
  }, [loading]);
  return shown;
}

function DockFrameLight({ loading: requested }: { loading: boolean }) {
  const loading = useLatchedLoading(requested);
  return <svg className={styles.frameLight} data-loading={loading || undefined} aria-hidden="true"
    style={{ left: SVG_ORIGIN.x, top: SVG_ORIGIN.y }} width={RING.w + 8} height={RING.h + 8}>
    <defs>
      <pattern id="dockStripes" width="14" height="14" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <rect width="14" height="14" fill="#ffffff70" />
        <rect width="7" height="14" fill="#ffffff" />
        <animateTransform attributeName="patternTransform" type="translate" additive="sum" from="0 0" to="14 0" dur="1.6s" repeatCount="indefinite" />
      </pattern>
    </defs>
    <rect className={styles.frameBase} x={rx(RING.x)} y={ry(RING.y)} width={RING.w} height={RING.h} rx={RING.r} />
    {loading && <>
      <path className={styles.frameSweep} d={halfRing(-1)} pathLength={100} />
      <path className={styles.frameSweep} d={halfRing(1)} pathLength={100} />
    </>}
  </svg>;
}
export default function CabinetPlayerDock({ dropTargetRef, activeCard, acceptingDrop, dropActive = false, onInspect, outletPhase, preparedCount = 3, onPull, backImages, loading = false }: CabinetPlayerDockProps) {
  const outlet = CABINET_PLAYER_DOCK_OUTLET;
  const pullStart = useRef<{ pointerId: number; x: number; y: number } | null>(null);
  return <>
    <section className={styles.dock} aria-label="味方カードの召喚ドック" data-drop-active={dropActive}>
      <DockFrameLight loading={loading} />
      <div ref={dropTargetRef} className={styles.target}>
        <span className={styles.label}>PLAYER CARD</span>
        {activeCard ? <button type="button" className={styles.card} onClick={onInspect} aria-label={`${activeCard.name}のカード概要を開く`}>
          <CardFrame src={activeCard.image} alt={activeCard.name} rarity={activeCard.rarity} plain />
        </button> : <div className={styles.empty}><span aria-hidden="true">＋</span><strong>{acceptingDrop ? "手札をここへ" : "PLAYER CARD"}</strong>{acceptingDrop && <small>ドラッグして召喚</small>}</div>}
      </div>
    </section>
    <section className={styles.outlet} style={{ left: outlet.x, top: outlet.y, width: outlet.width, height: outlet.height }} aria-label={outletPhase === "prepared" ? `排出口に裏向きカード${preparedCount}枚をセット済み` : "カード排出口"} data-phase={outletPhase} data-prepared-count={outletPhase === "prepared" ? preparedCount : 0}>
      <div className={styles.throat} aria-hidden="true" />
      {outletPhase === "prepared" && <div className={styles.backs} aria-hidden="true"
        data-pullable={Boolean(onPull)}
        onPointerDown={event => {
          if (!onPull || !event.isPrimary || event.button !== 0 || !(event.target instanceof HTMLImageElement)) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          pullStart.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY };
        }}
        onPointerUp={event => {
          const start = pullStart.current;
          if (start?.pointerId !== event.pointerId) return;
          pullStart.current = null;
          const down = event.clientY - start.y;
          if (down >= 24 && down >= Math.abs(event.clientX - start.x)) onPull?.();
        }}
        onLostPointerCapture={event => {
          if (pullStart.current?.pointerId === event.pointerId) pullStart.current = null;
        }}
      >{[2, 1, 0].filter(index => index < preparedCount).map(index => {
        const quad = CABINET_PLAYER_DOCK_BACK_QUADS[index].map((value,i) => value - (i%2 ? outlet.y+outlet.border : outlet.x+outlet.border)) as unknown as CardQuad;
        return <img key={index} src={resolvePlayerCardBack(backImages?.[index])} alt="" draggable={false} style={{ left: 0, top: 0, width: 132, height: 198, transformOrigin: "0 0", transform: cardQuadCssMatrix(quad), zIndex: 3 - index }} />;
      })}</div>}
      {onPull && <span className={styles.pullArrow} aria-hidden="true" />}
      <div className={styles.lip} aria-hidden="true" />
    </section>
  </>;
}
