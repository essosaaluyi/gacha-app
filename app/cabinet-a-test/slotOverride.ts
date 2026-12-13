/**
 * ORBIT frame 64. The artwork on each carrier is 1.36 x 2.04 at scale 0.8,
 * 0.0368 above the deck. Project its corners onto the original Pixi surface
 * so the game's hit tests, target and impact effects follow the glass.
 */
import poses from "./OrbitTablePoses.json";

export const PIXI_TABLE_RECT = { left: 468, top: 559, width: 984, height: 732 };

const m = poses[poses.length - 1].matrix;
export const orbitBays = [-1.91, 0, 1.91].map(x =>
  [[-1, 1], [1, 1], [1, -1], [-1, -1]].flatMap(([sx, sy]) => {
    const y = sy * 0.816, z = 0.0368;
    const k = 3600 / (-m[14] - y * m[6] - z * m[10]);
    return [960 + (x + sx * 0.544 + m[12]) * k, 540 - (y * m[5] + z * m[9] + m[13]) * k];
  })
);

export const CABINET_A_SLOT_QUADS = orbitBays.map((q) =>
  q.map((v, i) =>
    i % 2 === 0
      ? ((v - PIXI_TABLE_RECT.left) / PIXI_TABLE_RECT.width) * 1200
      : ((v - PIXI_TABLE_RECT.top) / PIXI_TABLE_RECT.height) * 500
  )
);

if (typeof window !== "undefined") {
  (window as unknown as { __CABINET_SLOT_QUADS__?: number[][] }).__CABINET_SLOT_QUADS__ = CABINET_A_SLOT_QUADS;
}

// OrbitTable draws the cards. Pixi owns the hit targets and reveal events.
if (typeof window !== "undefined") {
  (window as unknown as { __CABINET_3D_CARDS__?: boolean }).__CABINET_3D_CARDS__ = true;
}
