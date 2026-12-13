import { currentCardFrontImage } from "@/lib/cards/cardAssets";
import framing from "./premiumCutInPortraitFraming.json";
import previousPoseFraming from "./legacyPoseCutInFraming.json";

const ROOT = "/images/battle-assets/cut-ins/portraits.v2";
const PREVIOUS_POSE_ROOT = "/images/battle-assets/cut-ins/portraits.v3";
type PlayerCode = keyof typeof framing;
type PreviousPoseCode = keyof typeof previousPoseFraming;

export type PortraitCropEdges = { left?: number; top?: number; right?: number; bottom?: number };
type PlayerCutInPortrait = { src: string; framing: number[]; cropEdges?: PortraitCropEdges };

const ABANDONED_DOLL_CUT_IN: PlayerCutInPortrait = {
  src: PREVIOUS_POSE_ROOT + "/ur3-counter.v1.webp",
  framing: [0.48177, 0.4608, 732],
  cropEdges: { bottom: 0.993 },
};

// Some original bust illustrations end in a straight cut. These are coordinates in the image.
const croppedEdges: Partial<Record<PlayerCode, PortraitCropEdges>> = {
  R3: { top: 0.007, bottom: 0.943 },
  R4: { left: 0.042, bottom: 0.863 },
  SR1: { bottom: 0.993 },
  SR2: { left: 0.122 },
  SR3: { bottom: 0.993 },
  SR4: { left: 0.042, bottom: 0.882 },
  SSR1: { left: 0.088, bottom: 0.943 },
  SSR2: { bottom: 0.993 },
  SSR3: { right: 0.995, bottom: 0.993 },
  SSR4: { left: 0.042, bottom: 0.863 },
  UR1: { left: 0.095, bottom: 0.943 },
  UR2: { left: 0.235, bottom: 0.943 },
};

export function getPlayerCutInPortrait(asset: string): PlayerCutInPortrait | null {
  const code = currentCardFrontImage(asset).match(/^\/images\/cards\/player\/([^/]+)\//)?.[1];
  if (!code || !Object.hasOwn(framing, code)) return null;
  if (code === "UR3") return ABANDONED_DOLL_CUT_IN;
  const filename = "/" + code.toLowerCase() + ".webp";
  const cropEdges = croppedEdges[code as PlayerCode];
  if (Object.hasOwn(previousPoseFraming, code)) {
    return { src: PREVIOUS_POSE_ROOT + filename, framing: previousPoseFraming[code as PreviousPoseCode], cropEdges };
  }
  return { src: ROOT + filename, framing: framing[code as PlayerCode], cropEdges };
}

export function getEnemyCutInPortrait(asset: string) {
  const id = currentCardFrontImage(asset).match(/^\/images\/cards\/enemy\/enemy(1[0-3]|[1-9])\/card\.v3\.webp$/)?.[1];
  return id ? ROOT + "/e" + id + ".webp" : asset;
}
