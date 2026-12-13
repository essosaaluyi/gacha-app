"use client";

import { Suspense, useEffect } from "react";
import BattleScreen from "@/components/battle/BattleScreen";
import dock from "@/components/battle/cabinet/CabinetPlayerDock.module.css";
import DrawKnob3D from "./DrawKnob3D";
import OrbitTable from "./OrbitTable";
import StageLayer from "./StageLayer";
import "./slotOverride";
import mount from "./orbit-draw.json";

// ORBIT's 1920×1080 render leaves the LCD, reader, counters and controls empty for live game data.
// The right panel begins at (1610, 88) in stage pixels.
const CSS = `
html.cabA-test .battle-cabinet-shell { background: #0b0e12; }
html.cabA-test .battle-cabinet-stage {
  background: #0b0e12 url(/images/cabinet-a/orbit-title.v4.webp) 0 0 / 1920px 1080px no-repeat !important;
}
html.cabA-test .battle-cabinet-stage::before,
html.cabA-test .battle-cabinet-stage::after { display: none; }
html.cabA-test .bcab-deck { overflow: visible; }
html.cabA-test .bcab-card-table { background: none; }
@media (max-width: 1200px), (max-height: 600px) {
  html.cabA-test .bcab-stake { right: 6px; gap: 6px; padding: 4px 6px; }
  html.cabA-test .bcab-stake-row { gap: 4px; }
  html.cabA-test .bcab-stake-label { font-size: 10px; letter-spacing: .04em; }
  html.cabA-test .bcab-stake-value { font-size: 16px; }
}
/* old cabinet decoration: hidden on this page only */
html.cabA-test .bcab-lower-led-panel,
html.cabA-test .bcab-table-3d,
html.cabA-test .bcab-niche-canvas,
html.cabA-test .bcab-grille,
html.cabA-test .bcab-logo,
html.cabA-test [class*="SlotCabinetLights-module__"] { display: none !important; }

/* old panels made see-through so the picture shows; their live content (numbers, cards, text) stays */
html.cabA-test .bcab-top-hud,
html.cabA-test .bcab-deck,
html.cabA-test :is(.${dock.dock}, .${dock.target}, .${dock.outlet}) { background: none !important; border-color: transparent !important; box-shadow: none !important; }
html.cabA-test .bcab-deck::before, html.cabA-test .bcab-deck::after,
html.cabA-test .bcab-ticker::before, html.cabA-test .battle-game-counter::before,
html.cabA-test :is(.${dock.dock}, .${dock.target}, .${dock.outlet})::before,
html.cabA-test :is(.${dock.dock}, .${dock.target}, .${dock.outlet})::after { display: none !important; }
html.cabA-test .battle-hud-frame,
html.cabA-test .${dock.outlet} { visibility: hidden !important; }
/* The RFID reader's centre is at (165, 320), including the empty summon target. */
html.cabA-test .${dock.frameBase},
html.cabA-test .${dock.label},
html.cabA-test .${dock.empty},
html.cabA-test .${dock.throat},
html.cabA-test .${dock.lip} { visibility: hidden !important; }
html.cabA-test .${dock.card} {
  translate: -3px -16px; scale: .924;
}
html.cabA-test .${dock.glass} {
  inset: auto !important; left: 15px !important; top: 56px !important; width: 208px !important; height: 312px !important;
  border-radius: 8px !important; background: var(--sheen) !important; box-shadow: var(--sheen-edge) !important;
}
html.cabA-test .${dock.frameLight} {
  visibility: visible !important; transform-origin: 12px 12px; transform: translate(5px, -9px) scale(.947, 1.01);
}
html.cabA-test .bcab-bezel { left: 383px; right: 395px; top: 18px; }
html.cabA-test .bcab-bezel .bcab-svc-btn {
  background: #07131c99; color: #e3f6ff; border-color: #b4e4fb55; border-radius: 9px;
}
html.cabA-test .bcab-bezel .bcab-svc-btn:hover { background: #255471; }
html.cabA-test .bcab-bezel .bcab-svc-quit { padding: 8px 12px; font-weight: 700; color: white; }
html.cabA-test .bcab-top-hud { left: 548px; top: 6px; width: 830px; padding: 4px; }
html.cabA-test .bcab-top-hud-round { padding-top: 0; }
html.cabA-test .battle-progress-station { border-radius: 10px !important; }
html.cabA-test .battle-progress-station-label { height: 68%; }
html.cabA-test .battle-progress-station:last-child > span:last-child { font-size: 13px !important; }
html.cabA-test .battle-progress-station-current {
  box-shadow: 0 0 0 2px #bcf4ff, 0 0 14px #53c8ff9c;
}
html.cabA-test .battle-progress-station-current > span:first-child { visibility: hidden; }
html.cabA-test .battle-progress-station:last-child { max-width: 80px !important; }
html.cabA-test .bcab-led-panel { overflow: visible !important; background: none !important; border: none !important; box-shadow: none !important; }
html.cabA-test .bcab-led-panel::before, html.cabA-test .bcab-led-panel::after { display: none !important; }
html.cabA-test .bcab-led-panel .bcab-data-btn, html.cabA-test .bcab-led-panel .bcab-auto {
  top: 18px !important; width: 110px !important; min-height: 0 !important; height: 50px !important;
  padding: 0 !important; color: #e2faff !important; font: 700 17px/1 Rajdhani, sans-serif !important;
  border: none !important; background: none !important; box-shadow: none !important;
  border-radius: 15px; letter-spacing: .06em;
}
html.cabA-test .bcab-led-panel .bcab-data-btn { left: 20px !important; font-size: 0 !important; }
html.cabA-test .bcab-led-panel .bcab-data-btn::before { content: "DATA"; font-size: 17px; }
html.cabA-test .bcab-led-panel .bcab-auto {
  left: 138px !important; display: flex !important; align-items: center; justify-content: center; gap: 6px;
}
html.cabA-test .bcab-led-panel .bcab-auto > * { visibility: visible !important; position: static !important; }
html.cabA-test .bcab-led-panel .bcab-auto-led { flex: none; width: 9px; height: 9px; border-radius: 50%; background: #344650; }
html.cabA-test .bcab-led-panel .bcab-auto.bcab-auto-on .bcab-auto-led { background: #8fe6ff; box-shadow: 0 0 10px #48d6ff; }
html.cabA-test .bcab-led-panel .bcab-auto-label, html.cabA-test .bcab-led-panel .bcab-auto-state { font-size: 15px; color: #d5faff; letter-spacing: .02em; }
html.cabA-test .bcab-led-panel .bcab-ticker {
  left: 22px !important; top: 432px !important; width: 218px !important; height: 142px !important;
  background: linear-gradient(130deg,#0b1c29e6,#04101cfa) !important; border: none !important; box-shadow: inset 0 0 16px #03080c !important;
  padding: 8px 10px !important; border-radius: 12px; font-size: 14px !important; line-height: 21px !important;
}
html.cabA-test .orbit-progress {
  display: grid; place-content: center; justify-items: center; row-gap: 6px;
  color: #aff5ff; font-family: Consolas, monospace; letter-spacing: .18em;
}
html.cabA-test .orbit-progress strong { color: #fff5ca; font-size: 30px; line-height: 1.25; }
html.cabA-test .orbit-progress > div { display: flex; gap: 6px; }
html.cabA-test .orbit-progress i { width: 46px; height: 5px; background: #284053; border-radius: 3px; }
html.cabA-test .orbit-progress i[data-lit="true"] { background: #91f5ff; box-shadow: 0 0 10px #59e3ff; }
html.cabA-test .bcab-led-panel .bcab-ticker .bcab-ticker-line:nth-last-child(n+7) { display: none; }
html.cabA-test .bcab-led-panel .bcab-ticker .bcab-ticker-line {
  white-space: nowrap !important; overflow: hidden !important; text-overflow: ellipsis !important;
  height: 21px !important; line-height: 21px !important; font-size: 14px !important;
}
html.cabA-test .${dock.backs},
html.cabA-test .${dock.pullArrow} { visibility: hidden !important; }
html.cabA-test .bcab-led-panel .bcab-draw-btn {
  left: ${mount.center[0] - 1610 - 123}px !important; top: ${mount.center[1] - 88 - 123}px !important;
  width: 246px !important; height: 246px !important;
  background: none !important; border: none !important; box-shadow: none !important; transform: none !important;
  filter: none !important; border-radius: 50% !important; cursor: pointer;
  -webkit-tap-highlight-color: transparent;
}
html.cabA-test .bcab-led-panel .bcab-draw-btn:focus-visible { outline: 3px solid #83f2ff !important; }
html.cabA-test .bcab-led-panel .bcab-draw-btn:disabled { cursor: default; }
html.cabA-test .bcab-led-panel .bcab-draw-btn:active { cursor: grabbing; }
html.cabA-test .bcab-led-panel .bcab-draw-btn::before,
html.cabA-test .bcab-led-panel .bcab-draw-btn::after { content: none !important; display: none !important; }
`;

export default function CabinetATest() {
  useEffect(() => {
    const root = document.documentElement;
    root.classList.add("cabA-test");
    return () => root.classList.remove("cabA-test");
  }, []);
  return (
    <>
      <style>{CSS}</style>
      {/* The table portals into BattleScreen's deck only after that subtree hydrates. */}
      <Suspense fallback={null}>
        <BattleScreen orbit />
        <StageLayer>
          {(stage) => (
            <>
              <OrbitTable stage={stage} />
              <DrawKnob3D ver="v7" stage={stage} />
            </>
          )}
        </StageLayer>
      </Suspense>
    </>
  );
}
