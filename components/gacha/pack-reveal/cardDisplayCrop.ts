/** Measured display-only bounds of the 15 current fronts. Originals stay untouched.
 * R: remove pale matte outside the bronze frame. SR/SSR/UR: remove white/alpha
 * margins and stray scan blocks outside their printed metallic perimeter.
 * SR1/SSR1/UR1 already have alpha removal, so use their surviving alpha bounds.
 */
type Profile = { width: number; height: number; left: number; top: number; right: number; bottom: number };

const aspectRatio = 2 / 3;
export const CARD_DISPLAY_CORNER_RATIO = 0.025;
const rx = CARD_DISPLAY_CORNER_RATIO * 100;
const ry = Number((rx * aspectRatio).toFixed(5));
const arc = `A${rx} ${ry} 0 0 1`;

export const CARD_DISPLAY_FRAME = {
  aspectRatio,
  clipPath: `inset(0 round ${rx}% / ${ry}%)`,
  outlinePath: `M${rx} 0H${100 - rx}${arc} 100 ${ry}V${100 - ry}${arc} ${100 - rx} 100H${rx}${arc} 0 ${100 - ry}V${ry}${arc} ${rx} 0Z`,
};

export const CARD_DISPLAY_FACE_BACKGROUND = "#10141b";

const R: Profile = { width: 600, height: 900, left: 11, top: 11, right: 10, bottom: 10 };
const METAL: Profile = { width: 600, height: 900, left: 24, top: 16, right: 24, bottom: 12 };
const LARGE: Profile = { width: 1024, height: 1536, left: 40, top: 24, right: 40, bottom: 24 };
const PROFILES: Record<string, Profile> = {
  R1: R, R2: R, R3: R, R4: R,
  SR1: { ...METAL, top: 22, bottom: 17 }, SR2: METAL, SR3: METAL, SR4: METAL,
  SSR1: { ...METAL, bottom: 17 }, SSR2: METAL, SSR3: METAL, SSR4: METAL,
  UR1: { ...METAL, left: 23, right: 23, top: 13, bottom: 12 }, UR2: LARGE, UR3: LARGE,
};

// The v2 fronts (lib/cards/cardAssets.ts) clear the ground round the card but
// leave the card where it was on the canvas, so the same bounds hold for them.
function profile(image: string) {
  const id = image.match(/\/images\/cards\/player\/(R[1-4]|SR[1-4]|SSR[1-4]|UR[1-3])\/card(?:\.v2)?\.(?:webp|png)(?:[?#].*)?$/)?.[1];
  return id ? PROFILES[id] : undefined;
}

export function getCardDisplayCrop(image: string) {
  const p = profile(image);
  return p ? { left: p.left / p.width, top: p.top / p.height, right: p.right / p.width, bottom: p.bottom / p.height } : null;
}
