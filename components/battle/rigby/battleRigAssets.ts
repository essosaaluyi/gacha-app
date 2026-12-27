import { R1_RIG_ASSET } from "./r1Assets";

export const BATTLE_RIGS = {
  r1: { asset: R1_RIG_ASSET, width: 556, height: 417, x: 278, y: 396.5 },
  sr2: {
    asset: "/rigby2d/sr2/sr2-red-torn-dragon-rear-idle.v1",
    width: 640, height: 360, x: 264.5, y: 250,
  },
  ssr2: {
    asset: "/rigby2d/ssr2/ssr2-blood-man-rear-idle.v4",
    width: 312, height: 468, x: 156, y: 450,
  },
} as const;

export type BattleRigId = keyof typeof BATTLE_RIGS;
