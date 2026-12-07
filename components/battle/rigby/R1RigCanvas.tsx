"use client";

import { useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import type { R1RigControls } from "./r1RigRenderer";

export type R1RigStatus = "loading" | "ready" | "unavailable";

export function R1RigCanvas({ controls, className, style, onStatus }: {
  controls?: R1RigControls;
  className?: string;
  style?: CSSProperties;
  onStatus?: (status: R1RigStatus) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const inputs = useRef(controls);
  const [status, setStatus] = useState<R1RigStatus>("loading");

  useEffect(() => { inputs.current = controls; }, [controls]);
  useEffect(() => { onStatus?.(status); }, [onStatus, status]);

  useEffect(() => {
    if (!canvas.current) return;
    const target = canvas.current;
    const abort = new AbortController();
    const fail = () => {
      if (!abort.signal.aborted) setStatus("unavailable");
    };
    void import("./r1RigRenderer")
      .then(({ mountR1Rig }) => mountR1Rig(target, () => inputs.current ?? {}, fail, abort.signal))
      .then(() => {
        if (!abort.signal.aborted) setStatus("ready");
      }, fail);
    return () => abort.abort();
  }, []);

  return <canvas
    ref={canvas}
    aria-hidden="true"
    className={className}
    data-r1-rig={status}
    style={{ ...style, visibility: status === "ready" ? undefined : "hidden" }}
  />;
}
