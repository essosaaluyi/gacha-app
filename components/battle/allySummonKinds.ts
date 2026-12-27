// PROVISIONAL — the ally summon cut's weapons (AllySummonCut). Each weapon is its own set of
// renders from Codex's Turn-02-R1.blend at the same 2:1 camera (frames 1-140 intro, 141-240 a 5 s
// hover loop), a phase-matched clip per hover step for the attack, the wall hit (win / lose), the
// title layers and the aura's mask and screen tracks. Versioned files: never overwrite, bump.
import type { AllySummonKind, DefenseWallKind } from "@/lib/battle-pixi/state/allySummonStore";
import { SPEAR_AURA_TRACK } from "./spearAuraTrack";
import { SPEAR_THROW_TRACK } from "./spearThrowTrack";
import { BOW_AURA_TRACK } from "./bowAuraTrack";
import { BOW_SHOT_TRACK } from "./bowShotTrack";

export type AuraTrack = { first: number; last: number; ref: number; m: number[] };
export type ShotTrack = { clips: number; len: number; step: number; m: number[] };
/** One piece per glyph: the clip polygon's x at the title canvas top (two edges) and bottom (two
 *  edges), then the glyph's centre, all in % of the 2120x560 canvas. */
export type Glyph = [number, number, number, number, number, number];

export type AllySummonArt = {
  label: string;
  intro: string;
  loop: string;
  poster: string;
  /** The attack clips back to back, clip k starting on hover-loop frame 141 + 5k. */
  shot: string;
  shotClips: number;
  /** Length of one clip in the shot video (s). */
  shotClipS: number;
  /** Hover phase step between clips (s). */
  shotStepS: number;
  /** The weapon has left the picture: cut to the wall (s into the clip). */
  shotCutS: number;
  /** The aura fades out over these clip frames. */
  auraOut: [number, number];
  /** Intro frames over which the aura comes up (default: AllySummonCut's AURA_IN). */
  auraIn?: [number, number];
  /** Per wall (owner 2026-12-17: stone or glass; outputs/glass-wall-v1 for the glass). */
  hit: Record<DefenseWallKind, { win: string; lose: string }>;
  /** The result (badge / dim) shows this long into the hit shot; the cut closes at hitEndS. */
  hitResultS: { win: number; lose: number };
  hitEndS: { win: number; lose: number };
  /** The hit point in the hit video (fraction of 1776x888): the badge comes out there. */
  hitAt: { x: number; y: number };
  fire: string;
  letters: string;
  glyphs: Glyph[];
  mask: string;
  auraTrack: AuraTrack;
  shotTrack: ShotTrack;
  /** How far the aura reaches beyond the mask (default 1, the spear's). */
  auraSpread?: number;
  /** false: the old soft haze instead of the white outline and short dense glow (SpearAura rim). */
  auraRim?: boolean;
  /** The aura stays on the weapon through its shot clip (the bow, which does not leave). */
  auraHoldsOnShot?: boolean;
};

const ART = "/images/battle-assets/ally-summon";
const VID = "/videos/battle-assets";

// The wall judge v4 (outputs/ally-summon-spear-v1/hit/wall_judge.py, the defense cut v9 angle): the
// camera follows the flight with a pan and a zoom, landing on the cut's framing as the weapon sticks at
// 0.7 s, 3 s of break-or-bounce tease, the result at 3.75 s. Both weapons share it.
const HIT_RESULT_S = { win: 3.85, lose: 3.9 };
const HIT_END_S = { win: 7.6, lose: 6.4 };
const HIT_AT = { x: 491 / 1776, y: 278 / 888 };

export const ALLY_SUMMON_ART: Record<AllySummonKind, AllySummonArt> = {
  // VERMILION SPEAR (Card 1): outputs/ally-summon-spear-v1 (render_spear_v2.py v6, throw_spear.py v2,
  // hit/wall_judge.py v4). Title "ANCIENT SPEAR!!" (build-title-fire-anim.cjs name=ancient-spear).
  spear: {
    label: "ANCIENT SPEAR!!",
    intro: `${VID}/ally-summon-spear-intro.v7.mp4`,
    loop: `${VID}/ally-summon-spear-loop.v6.mp4`,
    poster: `${ART}/ally-summon-spear-poster.v1.webp`,
    shot: `${VID}/ally-summon-spear-throw.v2.mp4`,
    shotClips: 20,
    shotClipS: 0.65,
    shotStepS: 0.25,
    shotCutS: 0.47,
    auraOut: [5, 8],
    // v7 emergence: the spear lands white at frame 113 and the white burns off by 126.
    auraIn: [118, 128],
    hit: {
      stone: {
        win: `${VID}/ally-summon-spear-wall-break.v6.mp4`,
        lose: `${VID}/ally-summon-spear-wall-bounce.v6.mp4`,
      },
      glass: {
        win: `${VID}/ally-summon-spear-glass-break.v2.mp4`,
        lose: `${VID}/ally-summon-spear-glass-bounce.v2.mp4`,
      },
      shield: {
        win: `${VID}/ally-summon-spear-shield-break.v3.mp4`,
        lose: `${VID}/ally-summon-spear-shield-bounce.v3.mp4`,
      },
    },
    hitResultS: HIT_RESULT_S,
    hitEndS: HIT_END_S,
    hitAt: HIT_AT,
    fire: `${ART}/ancient-spear-anim-fire-white.v1.webp`,
    letters: `${ART}/ancient-spear-anim-title-white.v1.webp`,
    // outputs/ally-summon-spear-v1/title/letter-cuts.cjs (the title's own camera and warp)
    glyphs: [
      [0, 25.55, 12.8, 0, 14.19, 64.14],
      [25.55, 29.94, 20.06, 12.8, 20.76, 61.71],
      [29.94, 34.61, 27.19, 20.06, 27.13, 59.37],
      [34.61, 36.24, 29.59, 27.19, 31.25, 59.37],
      [36.24, 40.98, 36.6, 29.59, 35.33, 59.37],
      [40.98, 45.8, 43.72, 36.6, 41.47, 59.37],
      [45.8, 51.81, 52.6, 43.72, 47.79, 59.37],
      [51.81, 57.54, 61.06, 52.6, 56.59, 59.37],
      [57.54, 62.27, 68.05, 61.06, 62.67, 59.37],
      [62.27, 67.01, 75.06, 68.05, 68.74, 59.37],
      [67.01, 71.74, 82.45, 75.06, 75.01, 60.03],
      [71.74, 76.1, 89.86, 82.45, 81.57, 62.46],
      [76.1, 77.52, 92.47, 89.86, 86.01, 64.1],
      [77.52, 100, 100, 92.47, 88.32, 64.95],
    ],
    mask: `${ART}/spear-aura-mask.v2.webp`,
    auraTrack: SPEAR_AURA_TRACK,
    shotTrack: SPEAR_THROW_TRACK,
  },
  // ZENITH BOW (Card 3, owner 2026-12-16 "弓が引かれた時に光の矢ができて放つ"):
  // outputs/ally-summon-bow-v1 (render_bow.py: the bow twirls out of the card and hovers; each shot
  // clip draws the string while light motes gather into an arrow on it, holds, and looses it off the
  // top right; arrow_judge.py: the light arrow hits the wall). Title "ZENITH BOW!!", padded to the
  // spear title's letter height (title/remap.cjs maps the letter cuts). v2 (owner 2026-12-16 "敵に向いて
  // ピンッと立たせて"): the bow stands upright, the arrow level at the enemy. v3 (2026-12-17 "C が
  // 一番近い"): the arrow turned 45° toward the viewer (render_v3.sh, AIM_YAW=-45).
  bow: {
    label: "ZENITH BOW!!",
    intro: `${VID}/ally-summon-bow-intro.v4.mp4`,
    loop: `${VID}/ally-summon-bow-loop.v3.mp4`,
    poster: `${ART}/ally-summon-bow-poster.v1.webp`,
    shot: `${VID}/ally-summon-bow-shot.v4.mp4`,
    shotClips: 20,
    shotClipS: 1.4,
    shotStepS: 0.25,
    // loosed on clip frame 19, out of the picture by frame 23
    shotCutS: 1.15,
    auraOut: [19, 23],
    // v4 emergence (as the spear's v7): lands white at frame 113, the white burns off by 126.
    auraIn: [118, 128],
    hit: {
      stone: {
        win: `${VID}/ally-summon-bow-wall-break.v3.mp4`,
        lose: `${VID}/ally-summon-bow-wall-bounce.v3.mp4`,
      },
      glass: {
        win: `${VID}/ally-summon-bow-glass-break.v3.mp4`,
        lose: `${VID}/ally-summon-bow-glass-bounce.v3.mp4`,
      },
      shield: {
        win: `${VID}/ally-summon-bow-shield-break.v3.mp4`,
        lose: `${VID}/ally-summon-bow-shield-bounce.v3.mp4`,
      },
    },
    hitResultS: HIT_RESULT_S,
    hitEndS: HIT_END_S,
    hitAt: HIT_AT,
    fire: `${ART}/zenith-bow-anim-fire-white.v1.webp`,
    letters: `${ART}/zenith-bow-anim-title-white.v1.webp`,
    glyphs: [
      [0, 30.3, 21.26, 0, 21.01, 63.91],
      [30.3, 35.27, 28.89, 21.26, 28.11, 60.5],
      [35.27, 40.64, 36.56, 28.89, 34.87, 59.13],
      [40.64, 42.45, 39.14, 36.56, 39.36, 59.13],
      [42.45, 48.05, 47.14, 39.14, 44, 59.13],
      [48.05, 54.5, 56.37, 47.14, 50.88, 59.13],
      [54.5, 61, 65.66, 56.37, 60.37, 59.13],
      [61, 66.3, 73.3, 65.66, 67.1, 59.13],
      [66.3, 71.62, 81.68, 73.3, 74.21, 61.47],
      [71.62, 73.25, 84.47, 81.68, 79.23, 63.89],
      [73.25, 100, 100, 84.47, 81.74, 65.1],
    ],
    mask: `${ART}/bow-aura-mask.v3.webp`,
    auraTrack: BOW_AURA_TRACK,
    shotTrack: BOW_SHOT_TRACK,
    // owner 2026-12-22 "弓の周りのオーラがでかすぎる": a tighter glow than the spear's
    auraSpread: 0.4,
    // owner 2026-12-23: the bow keeps its outline and glow while it draws, until the loose
    auraHoldsOnShot: true,
  },
};
