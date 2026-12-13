import { currentCardFrontImage } from "@/lib/cards/cardAssets";
import framing from "./premiumCutInPortraitFraming.json";

const ROOT = "/images/battle-assets/cut-ins/portraits.v2";
type PlayerCode = keyof typeof framing;

export function getPlayerCutInPortrait(asset: string) {
  const code = currentCardFrontImage(asset).match(/^\/images\/cards\/player\/([^/]+)\//)?.[1];
  if (!code || !Object.hasOwn(framing, code)) return null;
  return { src: ROOT + "/" + code.toLowerCase() + ".webp", framing: framing[code as PlayerCode] };
}

export function getEnemyCutInPortrait(asset: string) {
  const id = currentCardFrontImage(asset).match(/^\/images\/cards\/enemy\/enemy(1[0-3]|[1-9])\/card\.v3\.webp$/)?.[1];
  return id ? ROOT + "/e" + id + ".webp" : asset;
}
