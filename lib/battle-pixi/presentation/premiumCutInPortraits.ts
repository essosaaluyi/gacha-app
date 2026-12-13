import { currentCardFrontImage } from "@/lib/cards/cardAssets";
import framing from "./premiumCutInPortraitFraming.json";
import previousPoseFraming from "./legacyPoseCutInFraming.json";

const ROOT = "/images/battle-assets/cut-ins/portraits.v2";
const PREVIOUS_POSE_ROOT = "/images/battle-assets/cut-ins/portraits.v3";
const ABANDONED_DOLL_CUT_IN = {
  src: PREVIOUS_POSE_ROOT + "/ur3-storyboard.v1.webp",
  framing: [0.42781, 0.42245, 835],
};
type PlayerCode = keyof typeof framing;
type PreviousPoseCode = keyof typeof previousPoseFraming;

export function getPlayerCutInPortrait(asset: string) {
  const code = currentCardFrontImage(asset).match(/^\/images\/cards\/player\/([^/]+)\//)?.[1];
  if (!code || !Object.hasOwn(framing, code)) return null;
  if (code === "UR3") return ABANDONED_DOLL_CUT_IN;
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
