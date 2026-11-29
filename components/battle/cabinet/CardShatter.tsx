"use client";

import { useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import CardFrame from "@/components/gacha/CardFrame";
import styles from "./CardShatter.module.css";

/**
 * Owner 2026-11-29: when the player's card is lost it shatters instead of just vanishing. The card shows a
 * flash of cracks from an impact point, then breaks into shards (the card itself, clipped to polygons) that
 * fly out, spin, drop and fade. Rendered in place of the card in the dock's card slot.
 */

type Shard = { clip: string; dx: number; dy: number; rot: number; delay: number };

const SHATTER_MS = 1250;

function makeShards(): Shard[] {
  // impact a little above centre; rings of points round it, cut into wedges between neighbouring rays
  const cx = 46 + Math.random() * 8, cy = 40 + Math.random() * 8;
  const rays = 9;
  const angles = Array.from({ length: rays }, (_, i) => (i / rays) * Math.PI * 2 + (Math.random() - 0.5) * 0.35);
  const rings = [0, 22 + Math.random() * 6, 48 + Math.random() * 8, 140];
  const at = (a: number, r: number): [number, number] => [cx + Math.cos(a) * r, cy + Math.sin(a) * r * 1.4];
  const shards: Shard[] = [];
  for (let i = 0; i < rays; i++) {
    const a0 = angles[i], a1 = angles[(i + 1) % rays] + (i === rays - 1 ? Math.PI * 2 : 0);
    for (let k = 0; k < rings.length - 1; k++) {
      const r0 = rings[k], r1 = rings[k + 1];
      const pts = r0 === 0 ? [[cx, cy], at(a0, r1), at(a1, r1)] : [at(a0, r0), at(a0, r1), at(a1, r1), at(a1, r0)];
      const mid = (a0 + a1) / 2, dist = (r0 + r1) / 2;
      const push = 40 + dist * 1.6 + Math.random() * 40;
      shards.push({
        clip: `polygon(${pts.map(([x, y]) => `${x.toFixed(1)}% ${y.toFixed(1)}%`).join(", ")})`,
        dx: Math.cos(mid) * push,
        dy: Math.sin(mid) * push * 0.8,
        rot: (Math.random() - 0.5) * 220,
        delay: Math.random() * 60 + k * 25,
      });
    }
  }
  return shards;
}

export default function CardShatter({ card, onDone }: { card: { name: string; image: string; rarity: string }; onDone: () => void }) {
  const [shards] = useState(makeShards);
  const [breaking, setBreaking] = useState(false);
  // the parent re-renders often: keep its latest callback without restarting the timers
  const done = useRef(onDone);
  useEffect(() => { done.current = onDone; }, [onDone]);
  useEffect(() => {
    const crack = window.setTimeout(() => setBreaking(true), 160);
    const end = window.setTimeout(() => done.current(), SHATTER_MS + 200);
    return () => { window.clearTimeout(crack); window.clearTimeout(end); };
  }, []);
  return (
    <div className={styles.root} aria-hidden="true">
      {!breaking && <div className={styles.whole}>
        <CardFrame src={card.image} alt="" rarity={card.rarity} plain />
        <div className={styles.flash} />
      </div>}
      {breaking && shards.map((s, i) => (
        <div key={i} className={styles.shard} style={{
          clipPath: s.clip, "--dx": `${s.dx}px`, "--dy": `${s.dy}px`, "--rot": `${s.rot}deg`,
          "--delay": `${s.delay}ms`, "--ms": `${SHATTER_MS}ms`,
        } as CSSProperties}>
          <CardFrame src={card.image} alt="" rarity={card.rarity} plain />
        </div>
      ))}
    </div>
  );
}
