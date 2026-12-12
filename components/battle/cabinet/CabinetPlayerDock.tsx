"use client";
/* eslint-disable @next/next/no-img-element -- Existing local card backs. */
import { useEffect, useRef, useState, type CSSProperties, type RefObject } from "react";
import CardFrame from "@/components/gacha/CardFrame";
import CardShatter from "./CardShatter";
import { resolvePlayerCardBack } from "@/lib/cards/cardAssets";
import styles from "./CabinetPlayerDock.module.css";
import { CABINET_DRAW_CHARGE_MS, CABINET_PLAYER_DOCK_BACK_QUADS, CABINET_PLAYER_DOCK_OUTLET } from "./CabinetPlayerDock.geometry";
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
  /** DRAW was pressed: the frame charges (three lights fill it from the top) before the cards come out. */
  loading?: boolean;
};

// The light ring around the whole left column, in the dock's own coordinates (see .dock::after):
// the ::after box is 276×618 at (-8,-8) and the light sits 2–6px outside it.
const RING = { x: -12, y: -12, w: 284, h: 626, r: 14 };
const SVG_ORIGIN = { x: -16, y: -16 };
const rx = (x: number) => x - SVG_ORIGIN.x, ry = (y: number) => y - SVG_ORIGIN.y;
// One half of a ring (the frame ring grown by `out` px), from the top centre round one side to the
// bottom centre (dir -1 = left).
function halfRing(dir: 1 | -1, out = 0) {
  const x = RING.x - out, y = RING.y - out, w = RING.w + out * 2, h = RING.h + out * 2, r = RING.r + out;
  const cx = x + w / 2, edge = dir === 1 ? x + w : x, inner = edge - dir * r;
  const sweep = dir === 1 ? 1 : 0;
  return `M ${rx(cx)} ${ry(y)} H ${rx(inner)} A ${r} ${r} 0 0 ${sweep} ${rx(edge)} ${ry(y + r)} V ${ry(y + h - r)} A ${r} ${r} 0 0 ${sweep} ${rx(inner)} ${ry(y + h)} H ${rx(cx)}`;
}

/** The three charge rails, outer to inner, in px outside the frame ring; they fill one after another. */
const CHARGE_RAILS = [6, 0, -6] as const;

/**
 * DRAW charges the frame once for CABINET_DRAW_CHARGE_MS (the stage holds the cards until it is full).
 * Starts on each new draw and always runs its full length, however long the draw is being decided.
 */
function useCharge(loading: boolean) {
  const [charge, setCharge] = useState(0);
  const [shown, setShown] = useState(false);
  const was = useRef(false);
  useEffect(() => {
    const rising = loading && !was.current;
    was.current = loading;
    if (!rising) return;
    const frame = requestAnimationFrame(() => { setCharge((n) => n + 1); setShown(true); });
    const timer = window.setTimeout(() => setShown(false), CABINET_DRAW_CHARGE_MS);
    return () => { cancelAnimationFrame(frame); window.clearTimeout(timer); };
  }, [loading]);
  return shown ? charge : 0;
}

function DockFrameLight({ loading }: { loading: boolean }) {
  const charge = useCharge(loading);
  return <svg className={styles.frameLight} data-loading={charge > 0 || undefined} aria-hidden="true"
    style={{ left: SVG_ORIGIN.x - 8, top: SVG_ORIGIN.y - 8, "--charge-ms": `${CABINET_DRAW_CHARGE_MS}ms` } as CSSProperties}
    width={RING.w + 24} height={RING.h + 24} viewBox={`-8 -8 ${RING.w + 24} ${RING.h + 24}`}>
    <defs>
      <pattern id="dockStripes" width="14" height="14" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <rect width="14" height="14" fill="#ffffff40" />
        <rect width="7" height="14" fill="#ffffffc0" />
        <animateTransform attributeName="patternTransform" type="translate" additive="sum" from="0 0" to="14 0" dur="1.6s" repeatCount="indefinite" />
      </pattern>
    </defs>
    <rect className={styles.frameBase} x={rx(RING.x)} y={ry(RING.y)} width={RING.w} height={RING.h} rx={RING.r} />
    {charge > 0 && <g key={charge} className={styles.charge}>
      {CHARGE_RAILS.map((out, rail) => ([-1, 1] as const).map((dir) => <g key={`${rail}${dir}`} style={{ "--rail": rail } as CSSProperties}>
        <path className={styles.railFill} d={halfRing(dir, out)} pathLength={100} />
        <path className={styles.railHead} d={halfRing(dir, out)} pathLength={100} />
      </g>))}
    </g>}
  </svg>;
}
export default function CabinetPlayerDock({ dropTargetRef, activeCard, acceptingDrop, dropActive = false, onInspect, outletPhase, preparedCount = 3, onPull, backImages, loading = false }: CabinetPlayerDockProps) {
  const outlet = CABINET_PLAYER_DOCK_OUTLET;
  const pullStart = useRef<{ pointerId: number; x: number; y: number } | null>(null);
  // the card that was in the dock: when it is taken away (lost), it shatters where it stood
  const [lastCard, setLastCard] = useState(activeCard);
  const [shattering, setShattering] = useState<CabinetPlayerDockProps["activeCard"]>(null);
  if (activeCard?.image !== lastCard?.image || !activeCard !== !lastCard) {
    setLastCard(activeCard);
    if (lastCard && !activeCard) setShattering(lastCard);
  }
  return <>
    <section className={styles.dock} aria-label="味方カードの召喚ドック" data-drop-active={dropActive}>
      <DockFrameLight loading={loading} />
      <div ref={dropTargetRef} className={styles.target}>
        <span className={styles.label}>PLAYER CARD</span>
        {/* Where the card will sit, laid out like the card itself (page offsets included), so a card being
            placed by hand can land exactly there. */}
        {!activeCard && shattering && <span className={styles.card} style={{ position: "absolute", left: "50%", top: "50%", marginLeft: -110, marginTop: -165, height: 330, pointerEvents: "none" }}>
          <CardShatter key={shattering.image} card={shattering} onDone={() => setShattering(null)} />
        </span>}
        {!activeCard && <span className={styles.card} data-card-slot aria-hidden="true" style={{ position: "absolute", left: "50%", top: "50%", marginLeft: -110, marginTop: -165, height: 330, visibility: "hidden", pointerEvents: "none" }} />}
        {activeCard ? <button type="button" className={styles.card} onClick={onInspect} aria-label={`${activeCard.name}のカード概要を開く`}>
          <CardFrame src={activeCard.image} alt={activeCard.name} rarity={activeCard.rarity} plain />
        </button> : <div className={styles.empty}><span aria-hidden="true">＋</span><strong>{acceptingDrop ? "手札をここへ" : "PLAYER CARD"}</strong>{acceptingDrop && <small>ドラッグして召喚</small>}</div>}
        {/* The dock's glass, in front of the card: broad diagonal sheens like the table's (owner 2026-12-02). */}
        <span className={styles.glass} aria-hidden="true" />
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
