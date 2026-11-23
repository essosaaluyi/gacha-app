"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { keepBehindTable } from "@/components/battle/tableCards";
import { createSpotlightArms, type SpotlightArms } from "@/lib/spotlight-arm/runtime";
import { getDrawLamp, subscribeDrawLamp } from "./drawLampStore";
import { useCabinetPlace } from "./SlotCabinetLights";

// The four 3D spotlight machines at the corners of the battle screen (owner, 2026-11-23). They
// follow the hand's lamps (drawLampStore): out when the turn's plan brings them, dark until the
// hand tells, then in the hand's colour. The canvas covers the screen's picture plus the strip of
// frame the arms come out of; anything beyond it is behind the frame and the HUD.
//
// It decides nothing. Presentation only.

/** How far the arms' region reaches past the screen element, in stage pixels (the Blender preview). */
const REACH = { x: 12, y: 2 };

export default function CabinetSpotlightArms() {
  const { place, anchor } = useCabinetPlace();
  const lamp = useSyncExternalStore(subscribeDrawLamp, getDrawLamp, () => null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const armsRef = useRef<SpotlightArms | null>(null);

  const region = place && {
    x: place.x - REACH.x,
    y: place.y - REACH.y,
    w: place.w + REACH.x * 2,
    h: place.h + REACH.y * 2,
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !region) return;
    const arms = createSpotlightArms(canvas, () => arms.setState(toState(getDrawLamp())));
    armsRef.current = arms;
    const fit = () => {
      const shown = canvas.getBoundingClientRect().width;
      arms.setRegion(region, shown > 0 ? shown / region.w : 1);
    };
    fit();
    window.addEventListener("resize", fit);
    return () => {
      window.removeEventListener("resize", fit);
      arms.dispose();
      armsRef.current = null;
    };
    // The region only changes when the screen moves; its numbers are the dependency.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [region?.x, region?.y, region?.w, region?.h]);

  useEffect(() => {
    armsRef.current?.setState(toState(lamp));
  }, [lamp]);

  return (
    <>
      <span ref={anchor} hidden />
      {place && region && createPortal(
        <div ref={keepBehindTable} style={{ position: "absolute", inset: 0, zIndex: 31, pointerEvents: "none" }} aria-hidden="true">
          <canvas
            ref={canvasRef}
            style={{ position: "absolute", left: region.x, top: region.y, width: region.w, height: region.h, visibility: "hidden" }}
          />
        </div>,
        place.stage,
      )}
    </>
  );
}

function toState(lamp: ReturnType<typeof getDrawLamp>) {
  return { out: Boolean(lamp), colour: lamp?.colour ?? null };
}
