import { currentCardFrontImage } from "@/lib/cards/cardAssets";
import framing from "./premiumCutInPortraitFraming.json";
import previousPoseFraming from "./legacyPoseCutInFraming.json";

const ROOT = "/images/battle-assets/cut-ins/portraits.v2";
const PREVIOUS_POSE_ROOT = "/images/battle-assets/cut-ins/portraits.v3";
type PlayerCode = keyof typeof framing;
type PreviousPoseCode = keyof typeof previousPoseFraming;

export function getPlayerCutInPortrait(asset: string) {
  const code = currentCardFrontImage(asset).match(/^\/images\/cards\/player\/([^/]+)\//)?.[1];
  if (!code || !Object.hasOwn(framing, code)) return null;
  const filename = "/" + code.toLowerCase() + ".webp";
  if (Object.hasOwn(previousPoseFraming, code)) {
    return { src: PREVIOUS_POSE_ROOT + filename, framing: previousPoseFraming[code as PreviousPoseCode] };
  }
  return { src: ROOT + filename, framing: framing[code as PlayerCode] };
}

export function getEnemyCutInPortrait(asset: string) {
  const id = currentCardFrontImage(asset).match(/^\/images\/cards\/enemy\/enemy(1[0-3]|[1-9])\/card\.v3\.webp$/)?.[1];
  return id ? ROOT + "/e" + id + ".webp" : asset;
}
