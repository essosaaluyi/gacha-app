import { useCallback, useEffect, useRef, useState } from "react";
import {
  getBattlePointsState,
  initializeBattlePoints,
  subscribeBattlePoints,
} from "@/lib/battle-pixi/state/battlePointsStore";
import { useBonusOpeningHidden } from "@/lib/battle-pixi/state/useBonusOpeningHidden";
import BattleDigitStrip from "./BattleDigitStrip";
import PointGainFx from "./PointGainFx";

export default function BattlePoints() {
  const [state, setState] = useState(getBattlePointsState());
  const hiddenForOpening = useBonusOpeningHidden();
  // Owner 2026-11-29: a gain is seen arriving. While "+N" flies in (PointGainFx) the Total keeps its old
  // value, then counts up to the new one.
  const [override, setOverride] = useState<number | null>(null);
  const totalRef = useRef<HTMLDivElement>(null);
  const tween = useRef(0);

  useEffect(() => {
    const unsubscribe = subscribeBattlePoints(() => {
      setState(getBattlePointsState());
    });

    void initializeBattlePoints();

    return () => { unsubscribe(); cancelAnimationFrame(tween.current); };
  }, []);

  const onStart = useCallback((from: number) => {
    cancelAnimationFrame(tween.current);
    setOverride(from);
  }, []);
  const onArrive = useCallback((from: number, to: number) => {
    cancelAnimationFrame(tween.current);
    if (to <= from) { setOverride(null); return; }
    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / 650);
      setOverride(Math.round(from + (to - from) * (1 - Math.pow(1 - t, 3))));
      if (t < 1) tween.current = requestAnimationFrame(step);
      else setOverride(null);
    };
    tween.current = requestAnimationFrame(step);
  }, []);
  const fx = <PointGainFx targetRef={totalRef} onStart={onStart} onArrive={onArrive} />;

  // Hidden for the bonus opening. The wallet keeps updating underneath; only
  // the readout stands down, so nothing has to be re-synced when it returns.
  if (hiddenForOpening) return fx;

  return (
    <>
      {fx}
      <div className="battle-points-plaque" aria-label={`Total ${state.points} points`}>
        <img className="battle-hud-frame" src="/images/battle-ui/production/v1/transparent/points-plaque-frame-v1.png" alt="" />
        <div className="battle-points-content">
          <div className="battle-points-total" ref={totalRef}>
            <span className="battle-points-label">Total</span>
            {state.loaded ? (
              <BattleDigitStrip value={override ?? state.points} style="crown-ledger" className="battle-points-value" />
            ) : (
              <span className="battle-points-loading" aria-hidden="true">...</span>
            )}
            <span className="battle-points-unit">P</span>
          </div>
          <div className="battle-points-earned">
            <span>Battle</span>
            <strong>+{state.sessionEarnedPoints}</strong>
          </div>
        </div>
      </div>
    </>
  );
}
