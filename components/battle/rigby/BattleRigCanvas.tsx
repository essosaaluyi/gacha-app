"use client";

import { useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import type { BattleRigId } from "./battleRigAssets";
import type { BattleRigControls } from "./battleRigRenderer";

export type BattleRigStatus = "loading" | "ready" | "unavailable";

export function BattleRigCanvas({ rig, controls, className, style, onStatus }: {
  rig: BattleRigId;
  controls?: BattleRigControls;
  className?: string;
  style?: CSSProperties;
  onStatus?: (status: BattleRigStatus) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const inputs = useRef(controls);
  const [status, setStatus] = useState<BattleRigStatus>("loading");

  useEffect(() => { inputs.current = controls; }, [controls]);
  useEffect(() => { onStatus?.(status); }, [onStatus, status]);

  useEffect(() => {
    if (!canvas.current) return;
    const target = canvas.current;
    const abort = new AbortController();
    const fail = () => {
      if (!abort.signal.aborted) setStatus("unavailable");
    };
    void import("./battleRigRenderer")
      .then(({ mountBattleRig }) => mountBattleRig(target, rig, () => inputs.current ?? {}, fail, abort.signal))
      .then(() => {
        if (!abort.signal.aborted) setStatus("ready");
      }, fail);
    return () => abort.abort();
  }, [rig]);

  return <canvas
    ref={canvas}
    aria-hidden="true"
    className={className}
    data-battle-rig={rig}
    data-rig-status={status}
    data-r1-rig={rig === "r1" ? status : undefined}
    style={{ ...style, visibility: status === "ready" ? undefined : "hidden" }}
  />;
}
