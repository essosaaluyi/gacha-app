"use client";

import { useEffect, useState, type ReactNode } from "react";

/**
 * A fixed 1920x1080 box laid exactly over BattleScreen's stage and scaled the same way. The stage belongs to
 * BattleScreen, so nothing is inserted into it (that breaks hydration); live parts of the test cabinet draw here.
 * Pointer events pass through.
 */
export default function StageLayer({ children }: { children: (stage: HTMLElement) => ReactNode }) {
  const [stage, setStage] = useState<HTMLElement | null>(null);
  const [frame, setFrame] = useState<{ left: number; top: number; scale: number } | null>(null);
  const [gated, setGated] = useState(false);

  useEffect(() => {
    let raf = 0;
    let ro: ResizeObserver | null = null;
    let el: HTMLElement | null = null;
    let mo: MutationObserver | null = null;
    let so: MutationObserver | null = null;
    const follow = () => {
      if (!el) return;
      const r = el.getBoundingClientRect();
      setFrame((f) => (f && f.left === r.left && f.top === r.top && f.scale === r.width / 1920
        ? f : { left: r.left, top: r.top, scale: r.width / 1920 }));
    };
    const find = () => {
      el = document.querySelector<HTMLElement>(".battle-cabinet-stage");
      if (!el) { raf = requestAnimationFrame(find); return; }
      setStage(el);
      follow();
      ro = new ResizeObserver(follow);
      ro.observe(el);
      // this layer sits above the stage, so it would show through the stage's own dark start cover: dim with it
      const gate = () => setGated(Boolean(el?.querySelector(".battle-audio-start-gate")));
      // BattleScreen scales the stage with a transform set after first paint; a ResizeObserver never sees a
      // transform change (the layout box is still 1920x1080), so follow the stage's style attribute as well
      mo = new MutationObserver(gate);
      mo.observe(el, { childList: true, subtree: true });
      so = new MutationObserver(follow);
      so.observe(el, { attributes: true, attributeFilter: ["style"] });
      gate();
      window.addEventListener("resize", follow);
    };
    raf = requestAnimationFrame(find);
    return () => { cancelAnimationFrame(raf); ro?.disconnect(); mo?.disconnect(); so?.disconnect(); window.removeEventListener("resize", follow); };
  }, []);

  // the 3D layers size their canvases from the stage scale; tell them when it changes
  useEffect(() => { if (frame) window.dispatchEvent(new Event("cabinet-a:scale")); }, [frame]);

  if (!stage || !frame) return null;
  return (
    <div
      aria-hidden="true"
      style={{
        position: "fixed", left: frame.left, top: frame.top, width: 1920, height: 1080, zIndex: 60,
        transform: `scale(${frame.scale})`, transformOrigin: "0 0", pointerEvents: "none",
        filter: gated ? "brightness(0.1)" : "none", transition: "filter 300ms linear",
      }}
    >
      {children(stage)}
    </div>
  );
}
