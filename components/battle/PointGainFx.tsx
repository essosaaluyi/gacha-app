"use client";

import { useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { createPortal } from "react-dom";
import { getWalletState, subscribeWallet } from "@/lib/wallet/walletStore";
import { getBonusModeState, subscribeBonusMode } from "@/lib/battle-pixi/state/bonusModeStore";
import styles from "./PointGainFx.module.css";

/**
 * Owner 2026-11-29: every time points are gained it must be seen. "+N P" appears at the battle screen's top
 * left, then is drawn into the Total readout along a glowing trace; the Total counts up as it arrives. During
 * a bonus the running bonus total sits at the battle screen's top left and pops with each win.
 *
 * Works for every source (chance points, coin, bonus collection) because it watches the wallet itself.
 * `onStart(from)` / `onArrive(from, to)` tell the Total readout to hold, then count up.
 */

const HOLD_MS = 650;
const FLY_MS = 620;

type Flight = { id: number; amount: number; from: DOMRect; to: DOMRect };

const screenEl = () => document.querySelector<HTMLElement>(".bcab-screen") ?? document.querySelector<HTMLElement>(".battle-cabinet-stage");

export default function PointGainFx({ targetRef, onStart, onArrive }: {
  targetRef: React.RefObject<HTMLElement | null>;
  /** a gain has started flying in: hold the Total at this value */
  onStart: (from: number) => void;
  onArrive: (from: number, to: number) => void;
}) {
  const [flights, setFlights] = useState<Flight[]>([]);
  const [bonus, setBonus] = useState(() => getBonusModeState());
  const [bonusPop, setBonusPop] = useState<{ id: number; amount: number } | null>(null);
  const [mounted, setMounted] = useState(false);
  const last = useRef<number | null>(getWalletState().loaded ? getWalletState().points : null);
  const start = useRef(onStart);
  useEffect(() => { start.current = onStart; }, [onStart]);
  const lastBonus = useRef(getBonusModeState().bonusTotalPoints);
  const arrive = useRef(onArrive);
  useEffect(() => { arrive.current = onArrive; }, [onArrive]);
  useEffect(() => { setMounted(true); }, []);

  useEffect(() => subscribeWallet(() => {
    const { points, loaded } = getWalletState();
    if (!loaded) return;
    const before = last.current;
    last.current = points;
    if (before === null || points === before) return;
    if (points < before) { arrive.current(before, points); return; }   // a spend: no fanfare, just show it
    const screen = screenEl(), target = targetRef.current;
    if (!screen || !target) { arrive.current(before, points); return; }
    const s = screen.getBoundingClientRect();
    const from = new DOMRect(s.left + s.width * 0.03, s.top + s.height * 0.05, 1, 1);
    start.current(before);
    const flight = { id: Date.now() + Math.random(), amount: points - before, from, to: target.getBoundingClientRect() };
    setFlights((f) => [...f, flight]);
    window.setTimeout(() => arrive.current(before, points), HOLD_MS + FLY_MS);
    window.setTimeout(() => setFlights((f) => f.filter((x) => x.id !== flight.id)), HOLD_MS + FLY_MS + 500);
  }), [targetRef]);

  useEffect(() => subscribeBonusMode(() => {
    const state = getBonusModeState();
    setBonus(state);
    const gained = state.bonusTotalPoints - lastBonus.current;
    lastBonus.current = state.bonusTotalPoints;
    if (gained > 0) setBonusPop({ id: Date.now(), amount: gained });
  }), []);

  if (!mounted) return null;
  const screen = screenEl();
  const inBonus = bonus.active && bonus.bonusTotalPoints >= 0 && bonus.phase === "bonus";
  return createPortal(
    <div className={styles.layer} aria-hidden="true">
      {inBonus && screen && (() => {
        const s = screen.getBoundingClientRect();
        return (
          <div className={styles.bonusBox} style={{ left: s.left + s.width * 0.02, top: s.top + s.height * 0.04, fontSize: Math.max(12, s.height * 0.045) }}>
            <span className={styles.bonusLabel}>BONUS</span>
            <span className={styles.bonusValue} key={bonus.bonusTotalPoints}>{bonus.bonusTotalPoints.toLocaleString()}<small>P</small></span>
            {bonusPop && <span key={bonusPop.id} className={styles.bonusPop}>+{bonusPop.amount.toLocaleString()}</span>}
          </div>
        );
      })()}
      {flights.map((f) => {
        const dx = f.to.left + f.to.width / 2 - f.from.left, dy = f.to.top + f.to.height / 2 - f.from.top;
        // a curve that rises out of the screen and bends down into the Total readout
        const c1x = dx * 0.15, c1y = -Math.max(60, Math.abs(dy) * 0.6), c2x = dx * 0.75, c2y = dy - 80;
        const path = `M 0 0 C ${c1x} ${c1y} ${c2x} ${c2y} ${dx} ${dy}`;
        return (
          <div key={f.id} className={styles.flight} style={{ left: f.from.left, top: f.from.top,
            "--hold": `${HOLD_MS}ms`, "--fly": `${FLY_MS}ms` } as CSSProperties}>
            <svg className={styles.trace} style={{ overflow: "visible" }} width="1" height="1">
              <path d={path} pathLength={100} />
            </svg>
            <span className={styles.amount} style={{ offsetPath: `path("${path}")` } as CSSProperties}>+{f.amount.toLocaleString()}<small>P</small></span>
          </div>
        );
      })}
    </div>,
    document.body,
  );
}
