"use client";

import { Suspense, useEffect } from "react";
import BattleScreen from "@/components/battle/BattleScreen";
import CardDeal3D from "./CardDeal3D";
import DrawKnob3D from "./DrawKnob3D";
import TableLights from "./TableLights";
import StageLayer from "./StageLayer";
import "./slotOverride"; // publishes the Cabinet A bays; BattlePixiStage picks them up on this path only

/**
 * Cabinet A test play, "picture first" (owner 2026-11-28).
 * The real battle runs unchanged; this page lays the Cabinet A still (tools/blender/cab_a_web_still.py)
 * under the 1920x1080 stage and hides the old cabinet's decoration on this page only. The live parts stay
 * live: the battle screen, the dealt cards, the hand, the HUD numbers and every button. The game's three
 * table bays are moved onto the rendered sockets (slotOverride.ts), so cards, targets and traces follow.
 * The DRAW handle (DrawKnob3D) and the dealt cards (CardDeal3D) are live three.js parts drawn through the same
 * camera as the still. The table's tilt and the card flips are not 3D yet.
 */
const IMG = "/images/cabinet-a";
/** The cabinet still (and its lamp-off pocket crop). */
const VER = "v31";
/** The DRAW handle, its environment and the rig, unchanged since v7. */
const RIG_VER = "v7";
/** The table sockets that turn over at the next DRAW (cab_a_web_sockets.py). */
const SOCKET_VER = "v7";

const CSS = `
html.cabA-test .battle-cabinet-shell { background: #0b0e12; }
html.cabA-test .battle-cabinet-stage {
  background: #0b0e12 url(${IMG}/cabinet-a-test.${VER}.webp) 0 0 / 1920px 1080px no-repeat !important;
}
/* a Chance on the target (CardDeal3D): every light in the cabinet fails for an instant, twice — the still
   swaps to its lights-off render (cab_a_web_impact.py lightsoff=1) and the live lights on the page go dark */
html.cabA-test.cabA-lightsoff .battle-cabinet-stage {
  background-image: url(${IMG}/cabinet-a-lightsoff.v10.webp) !important;
}
html.cabA-test.cabA-lightsoff .battle-cabinet-stage [class*="frameLight"],
html.cabA-test.cabA-lightsoff .battle-cabinet-stage [class*="dock"]::after { opacity: 0.15 !important; }
/* the stage's two gold rails (y 78 and 710) ran straight across the screen (owner 2026-11-29: impossible as
   built): only on the side columns, stopping short of the screen bezel (x 315-1595) */
html.cabA-test .battle-cabinet-stage::before,
html.cabA-test .battle-cabinet-stage::after {
  -webkit-mask-image: linear-gradient(90deg, #000 0 292px, transparent 310px 1600px, #000 1618px);
  mask-image: linear-gradient(90deg, #000 0 292px, transparent 310px 1600px, #000 1618px);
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
html.cabA-test [class*="CabinetPlayerDock-module__"] { background: none !important; border-color: transparent !important; box-shadow: none !important; }
html.cabA-test .bcab-deck::before, html.cabA-test .bcab-deck::after,
html.cabA-test .bcab-ticker::before, html.cabA-test .battle-game-counter::before,
html.cabA-test [class*="CabinetPlayerDock-module__"]::before,
html.cabA-test [class*="CabinetPlayerDock-module__"]::after { display: none !important; }
html.cabA-test .battle-hud-frame,
html.cabA-test [class*="CabinetPlayerDock-module__empty"],
html.cabA-test [class*="CabinetPlayerDock-module__label"] { visibility: hidden !important; }

/* player card reader: the rendered window is 2:3 at centre (179, 360); the game's card is 220x330 */
html.cabA-test [class*="CabinetPlayerDock-module"][class*="__frameBase"],
html.cabA-test [class*="CabinetPlayerDock-module"][class*="__label"],
html.cabA-test [class*="CabinetPlayerDock-module"][class*="__empty"],
html.cabA-test [class*="CabinetPlayerDock-module"][class*="__throat"],
html.cabA-test [class*="CabinetPlayerDock-module"][class*="__lip"] { visibility: hidden !important; }
html.cabA-test [class*="CabinetPlayerDock-module"][class*="__card"] { translate: 11px 24px; }
/* the dock's glass sheen (owner 2026-12-02) on the rendered window: 2:3, 236x354 at centre (179, 360), i.e.
   15,75 inside the game's target box (which starts at 46,108); the panels-see-through rule above would strip it */
html.cabA-test [class*="CabinetPlayerDock-module"][class*="__glass"] {
  inset: auto !important; left: 15px !important; top: 75px !important; width: 236px !important; height: 354px !important;
  border-radius: 8px !important; background: var(--sheen) !important; box-shadow: var(--sheen-edge) !important;
}
/* DRAW's charge (three white lights running down from the top centre, owner 2026-11-28: bring it back) on the
   rendered left module's outline, measured on the picture: x 50-299, y 86-655. The game draws it round its own
   column (x 26-310, y 84-710; the SVG box starts 12 px outside that, at 14,72), so it is moved and scaled onto
   the module. The always-on stripe band stays hidden. */
html.cabA-test [class*="CabinetPlayerDock-module"][class*="__frameLight"] {
  visibility: visible !important; transform-origin: 12px 12px; transform: translate(24px, 2px) scale(0.877, 0.909);
}

/* top row: each live readout onto its rendered pill (cab_a_shell.build_top_row, game px) */
html.cabA-test .bcab-svc-quit {
  position: relative; left: -75px; top: -4px; width: 172px !important; height: 44px !important;
  background: transparent !important; border-color: transparent !important; box-shadow: none !important;
}
html.cabA-test .bcab-top-hud-points { translate: -32px -2px; }
/* BGM / volume sat on the COUNTER pill; the white bar to its right is free */
html.cabA-test .bcab-svc-cluster { translate: 118px -3px; }
html.cabA-test .bcab-top-hud-games { translate: 99px -2px; }
html.cabA-test .bcab-top-hud-round .battle-progress-roadmap {
  width: 750px !important; max-width: none !important; translate: 66px -4px;
}
/* round pills: the picture has the pills and the links between them; the live stations keep their centres
   (each is placed by its centre) and take each pill's size and chamfered shape, with no frame of their own */
html.cabA-test .battle-progress-roadmap > div:not(.battle-progress-station) { display: none !important; }
html.cabA-test .battle-progress-station {
  isolation: isolate; height: 38px !important; width: 80px !important; max-width: none !important;
  background: transparent !important; border-color: transparent !important; box-shadow: none !important; border-radius: 0 !important;
}
/* sizes and centres measured on the rendered picture (dark face of each pill), 2026-11-28 */
html.cabA-test .battle-progress-station:nth-child(2) { width: 71px !important; height: 37px !important; translate: -0.5px -1.5px; }
html.cabA-test .battle-progress-station:nth-child(3) { width: 77px !important; height: 39px !important; translate: 0.5px -2.5px; }
html.cabA-test .battle-progress-station:nth-child(4) { width: 77px !important; height: 39px !important; translate: 0.5px -2.5px; }
html.cabA-test .battle-progress-station:nth-child(5) { width: 77px !important; height: 39px !important; translate: 1.5px -2.5px; }
html.cabA-test .battle-progress-station:nth-child(6) { width: 78px !important; height: 40px !important; translate: 0 -2px; }
html.cabA-test .battle-progress-station:nth-child(7) { width: 82px !important; height: 40px !important; translate: 1px -2px; }
html.cabA-test .battle-progress-station-current::before,
html.cabA-test .battle-progress-station-current::after {
  content: ""; position: absolute; z-index: -1; pointer-events: none;
  clip-path: polygon(8px 0, calc(100% - 8px) 0, 100% 8px, 100% calc(100% - 8px), calc(100% - 8px) 100%, 8px 100%, 0 calc(100% - 8px), 0 8px);
}
html.cabA-test .battle-progress-station-current::before { inset: 0; background: #7fe9ff; filter: drop-shadow(0 0 6px #48d6ff); }
html.cabA-test .battle-progress-station-current::after { inset: 2px; background: linear-gradient(180deg, #123846, #0a1c25); }

/* right panel: the picture already has the DATA COUNTER plate, AUTO plate, DRAW and log window */
html.cabA-test .bcab-led-panel { overflow: visible !important; background: none !important; border: none !important; box-shadow: none !important; }
html.cabA-test .bcab-led-panel::before, html.cabA-test .bcab-led-panel::after { display: none !important; }
html.cabA-test .bcab-led-panel .bcab-data-btn {
  left: 36px !important; top: 30px !important; width: 192px !important; height: 40px !important;
  color: #1d232a !important; font: 600 15px/40px Rajdhani, sans-serif !important; letter-spacing: .12em;
  background: transparent !important; border: none !important; box-shadow: none !important;
}
html.cabA-test .bcab-led-panel .bcab-auto {
  left: 20px !important; top: 92px !important; width: 220px !important; height: 36px !important;
  display: flex !important; align-items: center; justify-content: space-around;
  color: #e8f2f8 !important; font: 700 14px Rajdhani, sans-serif !important; letter-spacing: .08em;
}
html.cabA-test .bcab-led-panel .bcab-auto > * { visibility: visible !important; position: static !important; }
html.cabA-test .bcab-led-panel .bcab-auto-led { width: 12px; height: 12px; border-radius: 50%; background: #2a3540; }
html.cabA-test .bcab-led-panel .bcab-auto.bcab-auto-on .bcab-auto-led { background: #8fe6ff; box-shadow: 0 0 10px #48d6ff; }
html.cabA-test .bcab-led-panel .bcab-ticker {
  left: 22px !important; top: 424px !important; width: 226px !important; height: 126px !important;
  background: transparent !important; border: none !important; box-shadow: none !important;
  padding: 6px 10px !important; font-size: 13px !important; line-height: 19px !important;
}
/* the log window holds six whole lines: one line each (long ones end in "…"), never half a line at the edge */
html.cabA-test .bcab-led-panel .bcab-ticker .bcab-ticker-line {
  white-space: nowrap !important; overflow: hidden !important; text-overflow: ellipsis !important;
  height: 19px !important; line-height: 19px !important; font-size: 13px !important;
}

/* the deal: CardDeal3D draws the cards (out of the outlet slit, onto the sockets); the old DOM deal layer and the
   card backs waiting in the old mouth are hidden. The outlet itself stays as the pull hit area. */
html.cabA-test .battle-cabinet-stage > div[aria-hidden="true"][style*="z-index: 60"],
html.cabA-test [class*="CabinetPlayerDock-module"][class*="__backs"],
html.cabA-test [class*="CabinetPlayerDock-module"][class*="__pullArrow"] { visibility: hidden !important; }

/* DRAW: the handle itself is live three.js (DrawKnob3D); this button is only its invisible hit area */
html.cabA-test .bcab-led-panel .bcab-draw-btn {
  left: 35px !important; top: 157px !important; width: 190px !important; height: 230px !important;
  background: none !important; border: none !important; box-shadow: none !important; transform: none !important;
  filter: none !important; border-radius: 50% !important; cursor: grab; outline: none !important;
  -webkit-tap-highlight-color: transparent;
}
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
      <Suspense fallback={null}>
        <BattleScreen />
      </Suspense>
      <StageLayer>
        {(stage) => (
          <>
            <TableLights stage={stage} />
            <CardDeal3D ver={RIG_VER} stillVer={VER} socketVer={SOCKET_VER} stage={stage} />
            <DrawKnob3D ver={RIG_VER} stillVer={VER} stage={stage} />
          </>
        )}
      </StageLayer>
    </>
  );
}
