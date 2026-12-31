import { R1_RIG_ASSET } from "./r1Assets";

export const BATTLE_RIGS = {
  r1: { asset: R1_RIG_ASSET, width: 556, height: 417, x: 278, y: 396.5 },
  ur1: {
    asset: "/rigby2d/ur1/ur1-mami-rear-idle.v2",
    width: 416, height: 612, x: 208, y: 606,
  },
  ur2: {
    asset: "/rigby2d/ur2/ur2-double-striker-rear-idle.v3",
    width: 360, height: 263, x: 180, y: 250,
  },
  sr2: {
    asset: "/rigby2d/sr2/sr2-red-torn-dragon-rear-idle.v2",
    width: 640, height: 360, x: 264.5, y: 250,
  },
  ssr2: {
    asset: "/rigby2d/ssr2/ssr2-blood-man-rear-idle.v4",
    width: 312, height: 468, x: 156, y: 450,
  },
  ssr3: {
    asset: "/rigby2d/ssr3/ssr3-ghost-of-emperor-rear-idle.v6",
    width: 406, height: 605, x: 168, y: 462,
  },
} as const;

export type BattleRigId = keyof typeof BATTLE_RIGS;
