import layout from "./cabinet-a-layout.json";

/**
 * Cabinet A test play: hands the game the rendered sockets as its three table bays.
 * BattlePixiStage (configureCabinetTableBays) reads it when it mounts, on /cabinet-a-test only.
 * cabinet-a-layout.json is written by tools/blender/cab_a_web_layout.py (game px, TL TR BR BL).
 * The Pixi table plane (1200x500) is shown at stage rect (468, 559) 984x732 on the cabinet page,
 * measured on the live page; the game's own projection helpers use the same rect.
 */
export const PIXI_TABLE_RECT = { left: 468, top: 559, width: 984, height: 732 };

export const CABINET_A_SLOT_QUADS = layout.sockets.map((q) =>
  q.map((v, i) =>
    i % 2 === 0
      ? ((v - PIXI_TABLE_RECT.left) / PIXI_TABLE_RECT.width) * 1200
      : ((v - PIXI_TABLE_RECT.top) / PIXI_TABLE_RECT.height) * 500
  )
);

if (typeof window !== "undefined") {
  (window as unknown as { __CABINET_SLOT_QUADS__?: number[][] }).__CABINET_SLOT_QUADS__ = CABINET_A_SLOT_QUADS;
}

// CardDeal3D draws the table cards in 3D; the game keeps its 2D cards as click targets but does not draw them.
if (typeof window !== "undefined") {
  (window as unknown as { __CABINET_3D_CARDS__?: boolean }).__CABINET_3D_CARDS__ = true;
}
