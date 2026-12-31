"use client";
import { TWO_STEP_DEAL_MS as CABINET_EJECT3D_DURATION_MS } from "@/components/battle/cabinet/CabinetTwoStepCards";
import { CABINET_DRAW_CHARGE_MS } from "@/components/battle/cabinet/CabinetPlayerDock.geometry";
import { endDrawLamp, planDrawLamp } from "@/components/battle/slotfx/drawLampStore";
import { getPendingBattleHand, savePendingBattleHand, clearPendingBattleHand } from "@/lib/battle-pixi/state/pendingBattleHandStore";
import { activeDelay, createPresentationClock, type CabinetDealPhase } from "@/lib/battle-pixi/presentation/cabinetDealSequence";
import { createOrbitTable, ORBIT_DEAL_MS, ORBIT_FLIP_MS, ORBIT_RETURN_MS, orbitFeedEnd, orbitFootprints } from "@/lib/battle-pixi/presentation/orbitTable";
import { isDrawSequenceActive } from "@/lib/battle-pixi/state/drawSequenceGuard";
import { foldAwayCard, rideSlotFlip, type FoldQuad } from "@/lib/battle-pixi/stage/foldAwayCard";
import { getCabinetTable3D } from "@/lib/table-3d/tableBridge";
import { parseFatalPreview, rollEnemyFatal, enemyFatalEscape, enemyFatalSurvives } from "@/lib/battle-pixi/core/enemyFatalRoll";
import { commitFatalPlan, getFatalPresentation, setFatalStops, setFatalPresentationPhase,
  takeFatalPlan, clearFatalPresentation, isFatalPresentationResolving, type FatalPlan } from "@/lib/battle-pixi/state/fatalPresentationStore";
import { buildBattleSnapshot } from "@/lib/battle-pixi/state/battleSessionSync";
import { saveBattleSession } from "@/lib/battle-pixi/state/battleSessionStore";
import { getBattlePresentationFlow } from "@/lib/battle-pixi/state/battlePresentationFlowStore";
import { isCardOverviewOpen, subscribeCardOverview } from "@/lib/battle-pixi/config/cardOverview";
import { setBattleState } from "@/lib/battle-pixi/state/battleStateStore";
import { revealCard } from "@/lib/battle-pixi/presentation/cardRevealSystem";
import { animateCabinetManualReveal, cabinetPresentQuad } from "@/lib/battle-pixi/presentation/cabinetManualReveal";
import { useEffect, useRef } from "react";
import {
  Application,
  Assets,
  BlurFilter,
  Sprite,
  PerspectiveMesh,
  Container,
  Graphics,
  Rectangle,
  Texture,
} from "pixi.js";

import { STAGE, UI } from "@/lib/battle-pixi/config";
import { PresentationContext } from "@/lib/battle-pixi/presentation/presentationContext";
import type { drawBattleResult } from "@/lib/battle-pixi/core/resultLottery";
import { FACE_FRAME_RADIUS, battleSymbolFaceRim, battleSymbolImage } from "@/lib/battle-pixi/presentation/battleSymbolImages";
import { arrangeBarChanceCards } from "@/lib/battle-pixi/core/barChanceReveal";
import { rollDrawTell } from "@/lib/battle-pixi/presentation/drawTell";
import { rollSpotlightPlan } from "@/lib/battle-pixi/presentation/spotlightPlan";
import { recordDrawOutcome } from "@/lib/battle-pixi/state/drawCostStore";
import {
  animateTo,
  animateTransformTo,
} from "@/lib/battle-pixi/presentation/animations";
import type { AnimationGuard } from "@/lib/battle-pixi/presentation/animations";
import { projectPixiPointToCabinet, projectPixiQuadToCabinet, projectCabinetQuadToPixi, CABINET_TABLE_DEPTH_SCALE } from "@/lib/battle-pixi/presentation/cabinetTableGeometry";
import {
  playSfx,
  playTripleChanceSurgeSfx,
} from "@/lib/audio/sfxStore";
import { PLAYER_CARD_BACK_IMAGE } from "@/lib/cards/cardAssets";
import type { Card } from "@/lib/gacha/pullLogic";
import { formatBattleRoundLabel, type BattleEnemy } from "@/lib/battle-pixi/config/enemyConfig";
import {
  getEnemyCharacterName,
  getPlayerCharacterName,
} from "@/lib/battle-pixi/config/characterNames";
import { addBattleLog } from "@/lib/battle-pixi/state/battleLogStore";
import { addBattlePoints } from "@/lib/battle-pixi/state/battlePointsStore";
import { evaluateResult } from "@/lib/battle-pixi/core/evaluateResult";
import {
  readCompletedHandFlash,
  readReelTenpai,
} from "@/lib/battle-pixi/core/reelComboRules";
import {
  generateReelRails,
  generateReelTraces,
  seedPointsAroundCard,
  type ReelTrace,
} from "@/lib/battle-pixi/presentation/reelTracePaths";
import {
  clearReelCombo,
  clearReelTenpai,
  showReelTenpai,
} from "@/lib/battle-pixi/state/reelComboStore";

import { getEnemyAttackCounter, setEnemyAttackCounter } from "@/lib/battle-pixi/state/enemyAttackCounterStore";

import { rollAttackAttempt } from "@/lib/battle-pixi/core/attackAttemptSystem";
import { rollFakeoutPresentation } from "@/lib/battle-pixi/core/fakeoutPresentationLottery";
import {
  clearResurrection,
  isResurrectionArmed,
  isResurrectionGlitchPending,
  promoteResurrectionToGlitchPending,
  triggerResurrectionReveal,
} from "@/lib/battle-pixi/state/resurrectionStore";
import { logEvent } from "@/lib/events/gameEventStore";
import { patchConfig } from "@/lib/game-config/patchConfig";

import {
  getAttackFakeoutState,
  startAttackFakeout,
  consumeFakeoutTurn,
  overrideFakeoutToSuccess,
  clearAttackFakeout,
} from "@/lib/battle-pixi/state/attackFakeoutStore";

import {
  isFatalModeActive,
  hasFatalModeHit,
  getFatalModeGamesLeft,
  startFatalMode,
  registerFatalModeHit,
  consumeFatalModeTurn,
  restorePlayerFatal,
  getGuaranteedFatalBonusType,
  setGuaranteedFatalBonusType,
} from "@/lib/battle-pixi/state/fatalModeStore";

import {
  isEnemyAttackModeActive,
  startEnemyAttackMode,
  resetEnemyAttackMode,
  consumeEnemyAttackModeTurn,
  registerPlayerCounter,
  registerEnemyAttackReset,
  getEnemyFatalShieldResolution,
  holdEnemyFatalShieldResolution,
} from "@/lib/battle-pixi/state/enemyAttackModeStore";
import {
  awardDefenseShield,
  clearDefenseShield,
  consumeDefenseShieldForFatal,
  getDefenseShieldState,
  revealDefenseShield,
  restoreDefenseShield,
  type DefenseShieldGrade,
} from "@/lib/battle-pixi/state/defenseShieldStore";

import {
  loadNextRoundEnemy,
  getCurrentEnemy,
  getNormalBattleRounds,
  subscribeCurrentEnemy,
} from "@/lib/battle-pixi/state/currentEnemyStore";

import {
  getCurrentRound,
  nextRound,
  subscribeRound,
} from "@/lib/battle-pixi/state/roundStore";
import { getPlayerWinRateForRound } from "@/lib/battle-pixi/state/playerWinRateStore";

import { showRoundInsert } from "@/lib/battle-pixi/state/roundInsertStore";
import {
  hideAttackLandReveal,
  revealAttackLandWinner,
  startAttackLandStruggle,
  getAttackLandRevealState,
} from "@/lib/battle-pixi/state/attackLandRevealStore";
import {
  armPlayerFatalModeOpening,
  cancelPlayerFatalModeOpening,
  startPlayerFatalModeOpening,
} from "@/lib/battle-pixi/state/playerFatalModeOpeningStore";
import { onFatalModeDraw } from "@/lib/battle-pixi/state/fatalAttackCutStore";
import { showFatalCutIn } from "@/lib/battle-pixi/state/fatalCutInStore";
import { fatalChildHitRate, rollFatalCutIn, type FatalCutInTier } from "@/lib/battle-pixi/presentation/fatalCutInPlan";
import {
  getEnemyFaceoffImage,
  getPlayerFaceoffImage,
} from "@/lib/battle-pixi/presentation/attackFaceoffAssets";
import {
  hideDefenseChallenge,
  isDefenseChallengeBlocking,
  isDefenseChallengeShowing,
  resolveDefenseChallenge,
  rollDefenseChallengeLevel,
  showDefenseChallenge,
} from "@/lib/battle-pixi/state/defenseChallengeStore";
import { flipAllySummonAura, isAllySummonBlocking, isAllySummonHoldingLever } from "@/lib/battle-pixi/state/allySummonStore";
import {
  hideFakeoutChanceReveal,
  showFakeoutChanceReveal,
  resumeFakeoutChanceReveal,
  rollChanceRevealColor,
  resolveChanceRevealCast,
  hasChanceRevealAssets,
} from "@/lib/battle-pixi/state/fakeoutChanceRevealStore";

import { queueChancePointsGain } from "@/lib/battle-pixi/state/chancePointsRevealStore";
import { chance } from "@/lib/battle-pixi/core/rng";
import type { TurnOutcome } from "@/lib/battle-pixi/core/turnResolver";
import { readTurnSnapshot, resolveTurnForPlay } from "@/lib/battle-pixi/turnForPlay";

import { resetBattleCardsToGroup } from "@/lib/battle-pixi/stage/resetBattleCardsToGroup";
import { clearTableCards, setTableCard } from "@/components/battle/tableCards";
import { handleBattleEnemyDefeated } from "@/lib/battle-pixi/stage/handleBattleEnemyDefeated";
import { handleDrawButtonPress } from "@/lib/battle-pixi/stage/handleDrawButtonPress";
import { resolveNestedBonusGame } from "@/lib/battle-pixi/stage/handleNestedBonusDraw";

import {
  consumeArmedBonusPresentation,
  getBonusPresentationState,
  playPendingBonusRevealVideo,
  playPendingChestBeat,
  showQueuedBonusResult,
} from "@/lib/battle-pixi/state/bonusPresentationStore";
import { getBonusModeState } from "@/lib/battle-pixi/state/bonusModeStore";
import {
  isNestedBonusActive,
  getNestedBonusState,
} from "@/lib/battle-pixi/state/nestedBonusStore";
import {
  armMagicCircleChanceText,
  hideMagicCircle,
} from "@/lib/battle-pixi/state/magicCircleStore";
import {
  hideChanceIconOverlay,
  rollChanceIconOverlay,
} from "@/lib/battle-pixi/state/chanceIconOverlayStore";

import {
  loadNextPlayerBattleCard,
  getCurrentPlayerBattleCard,
  getRemainingPlayerBattleCards,
  getPlayerBattleCardIndex,
  subscribePlayerBattleCard,
  markPlayerBattleCardDefeated,
} from "@/lib/battle-pixi/state/playerBattleCardStore";
import { getBattleMode, subscribeBattleMode } from "@/lib/battle-pixi/state/battleModeStore";
import { getBattleState } from "@/lib/battle-pixi/state/battleStateStore";
import { getGameCount } from "@/lib/battle-pixi/state/battleGameStore";
import {
  clearAttackFakeoutInserts,
  showEnemyAttackFakeoutInsert,
  showMissFakeInsert,
  showPlayerAttackFakeoutInsert,
} from "@/lib/battle-pixi/state/attackFakeoutInsertStore";
import {
  getMissFakeCut,
  hideMissFakeCut,
  isMissFakeCut,
  isMissFakeCutPlayingIn,
  isMissFakeCutShowing,
  releaseMissFakeCut,
  rollChanceOpenCut,
  rollMissFake,
  rollMissFakeCameraAtLever,
  rollMissFakeCameraLine,
  showMissFakeCut,
} from "@/lib/battle-pixi/state/missFakeStore";
import {
  canRequestBattleDraw,
  areBattleSummonsReady,
  prepareEnemySummon,
  startEnemySummon,
  preparePlayerSummon,
  clearPlayerSummon,
  setBattlePresentationPhase,
  subscribeBattlePresentationFlow,
} from "@/lib/battle-pixi/state/battlePresentationFlowStore";
import {
  showInterruptCutIn,
  showResultCutIn,
} from "@/lib/battle-pixi/presentation/cutInRules";
import {
  beginBarChanceDistortion,
  clearBarChance,
  getBarChanceState,
  revealBarChanceSymbol,
  startBarChance,
} from "@/lib/battle-pixi/state/barChanceStore";
import {
  armFatalWinCabinetSignal,
  beginCabinetDrawSignals,
  getCabinetSignalState,
  notifyCabinetProgress,
  notifyEnemyDefeatResult,
} from "@/lib/battle-pixi/state/cabinetSignalStore";
import { consumeBarBoostGame } from "@/lib/battle-pixi/state/barProgressionStore";

function formatRoundInsertText(round: number) {
  return formatBattleRoundLabel(round, getNormalBattleRounds());
}

function getRoundEnemyImage(enemyId: string | number) {
  return `/images/round-inserts/enemy${String(enemyId).replace(
    "enemy",
    ""
  )}-round.webp`;
}

type Quad = [
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
];

// Calibrated to the three baked card bays in
// card-table-premium-three-bay.webp. Values are in the 1200x500 Pixi plane
// after the cabinet's 0.82 mount scale. Using the artwork's real corners gives
// cards the same strong depth foreshortening as the physical table.
const DEFAULT_CABINET_TABLE_SLOT_QUADS: readonly Quad[] = [
  [222, 156, 404, 156, 373, 292, 183, 292],
  [508, 156, 689, 156, 707, 292, 492, 292],
  [796, 156, 977, 156, 1013, 292, 823, 292],
];
// Recompute the bays on each mount so ORBIT and the simulator can share this stage.
let CABINET_TABLE_SLOT_QUADS: readonly Quad[] = DEFAULT_CABINET_TABLE_SLOT_QUADS;
// The cabinet draws its own cards. Pixi still owns their input and effects.
let CABINET_3D_CARDS = false;
// --- Table surface plane ----------------------------------------------------
//
// The bays are calibrated to the table artwork, so their outer side edges are
// the most reliable statement of the table's perspective available: extended
// upward they meet at the table's vanishing point. Everything drawn on the
// surface is placed on the plane those edges define, which is what makes it
// foreshorten with the table instead of lying flat on the screen.

/** Where two infinite lines cross, or null when they are parallel. */
function intersectLines(
  ax: number, ay: number, bx: number, by: number,
  cx: number, cy: number, dx: number, dy: number
) {
  const a1 = by - ay;
  const b1 = ax - bx;
  const c1 = a1 * ax + b1 * ay;
  const a2 = dy - cy;
  const b2 = cx - dx;
  const c2 = a2 * cx + b2 * cy;
  const determinant = a1 * b2 - a2 * b1;

  if (Math.abs(determinant) < 1e-6) return null;

  return {
    x: (b2 * c1 - b1 * c2) / determinant,
    y: (a1 * c2 - a2 * c1) / determinant,
  };
}

const TABLE_PLANE_TOP_Y = 60;
const TABLE_PLANE_BOTTOM_Y = 500;
// The near edge reaches past the stage sides so the surface has no visible
// seam where it meets the glass.
const TABLE_PLANE_NEAR_LEFT_X = -20;
const TABLE_PLANE_NEAR_RIGHT_X = 1220;

/** Leftmost bay's left edge and rightmost bay's right edge, extended. */
const computeVanishingPoint = (bays: readonly Quad[]) => intersectLines(
  bays[0][0], bays[0][1],
  bays[0][6], bays[0][7],
  bays[2][2], bays[2][3],
  bays[2][4], bays[2][5]
) ?? { x: 600, y: -1200 };
let TABLE_VANISHING_POINT = computeVanishingPoint(CABINET_TABLE_SLOT_QUADS);

/**
 * The whole table surface as a quad (TL, TR, BR, BL). The far edge is the near
 * edge scaled toward the vanishing point, so both sides genuinely converge on
 * it and the surface covers the table edge to edge.
 */
const computeSurfaceQuad = (): Quad => {
  const farScale =
    (TABLE_PLANE_TOP_Y - TABLE_VANISHING_POINT.y) /
    (TABLE_PLANE_BOTTOM_Y - TABLE_VANISHING_POINT.y);

  const towardVanishing = (x: number) =>
    TABLE_VANISHING_POINT.x + (x - TABLE_VANISHING_POINT.x) * farScale;

  return [
    towardVanishing(TABLE_PLANE_NEAR_LEFT_X), TABLE_PLANE_TOP_Y,
    towardVanishing(TABLE_PLANE_NEAR_RIGHT_X), TABLE_PLANE_TOP_Y,
    TABLE_PLANE_NEAR_RIGHT_X, TABLE_PLANE_BOTTOM_Y,
    TABLE_PLANE_NEAR_LEFT_X, TABLE_PLANE_BOTTOM_Y,
  ];
};
let CABINET_TABLE_SURFACE_QUAD: Quad = computeSurfaceQuad();

/**
 * Maps normalised table space to stage pixels. u runs left to right across the
 * surface, v from the far edge (0) to the near edge (1).
 *
 * The top and bottom edges are horizontal and the sides converge on the
 * vanishing point, so interpolating each edge proportionally puts every
 * constant-u line through that vanishing point too — the horizontal direction
 * is properly projective. v stays linear in y on purpose: the cabinet tilts
 * the table with an affine scaleY in the DOM, so the surface really is evenly
 * spaced in depth and matching that is what keeps the two in register.
 */
function getTableSurfacePoint(u: number, v: number) {
  const quad = CABINET_TABLE_SURFACE_QUAD;
  const leftX = quad[0] + (quad[6] - quad[0]) * v;
  const rightX = quad[2] + (quad[4] - quad[2]) * v;

  return {
    x: leftX + (rightX - leftX) * u,
    y: quad[1] + (quad[7] - quad[1]) * v,
  };
}

/** Inverse of the above: stage pixels back to normalised table space. */
function getTableSurfaceUV(x: number, y: number) {
  const quad = CABINET_TABLE_SURFACE_QUAD;
  const v = (y - quad[1]) / (quad[7] - quad[1]);
  const leftX = quad[0] + (quad[6] - quad[0]) * v;
  const rightX = quad[2] + (quad[4] - quad[2]) * v;

  return { u: (x - leftX) / (rightX - leftX), v };
}

/**
 * The three table sections — one per card, the three "reels". Each is that
 * card's full footprint on the surface, so traces can escape from any side of
 * it and still belong to its own section.
 */
const computeSections = (bays: readonly Quad[]) => bays.map((quad) => {
  // Quad order is TL, TR, BR, BL.
  const topLeft = getTableSurfaceUV(quad[0], quad[1]);
  const topRight = getTableSurfaceUV(quad[2], quad[3]);
  const bottomRight = getTableSurfaceUV(quad[4], quad[5]);
  const bottomLeft = getTableSurfaceUV(quad[6], quad[7]);

  return {
    // The bay is a trapezoid on screen but its near and far edges sit at
    // slightly different u, so take the outermost of each side.
    leftU: Math.min(topLeft.u, bottomLeft.u),
    rightU: Math.max(topRight.u, bottomRight.u),
    topV: topLeft.v,
    bottomV: bottomLeft.v,
  };
});
let CABINET_TABLE_SECTIONS = computeSections(CABINET_TABLE_SLOT_QUADS);

/**
 * How much a circle drawn flat on the table is squashed vertically by the
 * table's tilt. Anything meant to lie ON the surface (rather than stand up off
 * it) has to be scaled by this or it reads as a sticker floating in front.
 *
 * Derived from the middle card bay rather than hard-coded: the bay is a known
 * rectangle whose true proportions are the card art's, so comparing its
 * on-screen shape to that gives the surface's real foreshortening, and it stays
 * correct if the bay quads are ever recalibrated.
 */
const CARD_ART_ASPECT = 900 / 600;

const computeForeshorten = (bays: readonly Quad[]) => {
  const quad = bays[1];
  const apparentWidth = ((quad[2] - quad[0]) + (quad[4] - quad[6])) / 2;
  const apparentHeight = quad[5] - quad[3];

  return apparentHeight / apparentWidth / CARD_ART_ASPECT;
};
let TABLE_SURFACE_FORESHORTEN = computeForeshorten(CABINET_TABLE_SLOT_QUADS);

/**
 * Picks the bays for this mount: the defaults, or the ORBIT sockets
 * published as window.__CABINET_SLOT_QUADS__. Recomputes everything
 * derived from them. Called before the Pixi scene is built, so nothing carries over between pages.
 */
function configureCabinetTableBays() {
  const w = typeof window !== "undefined"
    ? window as Window & { __CABINET_SLOT_QUADS__?: readonly Quad[]; __CABINET_SLOT_QUADS_IN_USE__?: readonly Quad[] }
    : undefined;
  // Exact routes only. Client navigation to /battle-sim retains window properties.
  const path = w?.location.pathname ?? "";
  const override = /^\/(battle|cabinet-a-test)\/?$/.test(path)
    ? w?.__CABINET_SLOT_QUADS__ : undefined;
  CABINET_TABLE_SLOT_QUADS = override?.length === 3 ? override : DEFAULT_CABINET_TABLE_SLOT_QUADS;
  TABLE_VANISHING_POINT = computeVanishingPoint(CABINET_TABLE_SLOT_QUADS);
  CABINET_TABLE_SURFACE_QUAD = computeSurfaceQuad();
  CABINET_TABLE_SECTIONS = computeSections(CABINET_TABLE_SLOT_QUADS);
  TABLE_SURFACE_FORESHORTEN = computeForeshorten(CABINET_TABLE_SLOT_QUADS);
  if (w) w.__CABINET_SLOT_QUADS_IN_USE__ = CABINET_TABLE_SLOT_QUADS;
  CABINET_3D_CARDS = Boolean(override?.length === 3 && (w as { __CABINET_3D_CARDS__?: boolean } | undefined)?.__CABINET_3D_CARDS__);
}

/** Width of the table surface at depth `v`, in stage px. */
function getTableWidthAtV(v: number) {
  const quad = CABINET_TABLE_SURFACE_QUAD;
  const leftX = quad[0] + (quad[6] - quad[0]) * v;
  const rightX = quad[2] + (quad[4] - quad[2]) * v;

  return rightX - leftX;
}

/**
 * Perspective scale at depth `v`, relative to the card row. Further up the
 * table is further away, so anything lying there has to shrink to match.
 */
function getTableDepthScale(v: number) {
  return getTableWidthAtV(v) / getTableWidthAtV(CABINET_TABLE_SECTIONS[1].bottomV);
}

const CABINET_CARD_FLIP_CLOSE_MS = 135;
const CABINET_CARD_FLIP_OPEN_MS = 85;
const CABINET_CARD_LAND_MS = 100;
/** The Fatal Mode 子役 cut-in, this long after the hand's last card is down on the table. */
const FATAL_CUT_IN_AFTER_LAND_MS = 250;
/** Label of a stage layer that must stay over the cabinet's 3D table cards (the Attack-on-target blade). */
const OVER_TABLE_CARDS = "over-table-cards";
const CABINET_CARD_HOVER_LIFT = 20;


function toLocalQuad(
  quad: Quad,
  originX: number,
  originY: number,
  scale: number
): Quad {
  return [
    (quad[0] - originX) / scale,
    (quad[1] - originY) / scale,
    (quad[2] - originX) / scale,
    (quad[3] - originY) / scale,
    (quad[4] - originX) / scale,
    (quad[5] - originY) / scale,
    (quad[6] - originX) / scale,
    (quad[7] - originY) / scale,
  ];
}

function setMeshQuad(card: PerspectiveMesh, quad: Quad) {
  card.setCorners(...quad);
}

function setUprightCardMesh(card: PerspectiveMesh) {
  const halfWidth = card.texture.width / 2;
  // Cancel the DOM table's vertical affine scale while a free card is upright.
  const halfHeight = card.texture.height / (2 * CABINET_TABLE_DEPTH_SCALE);
  setMeshQuad(card, [
    -halfWidth,
    -halfHeight,
    halfWidth,
    -halfHeight,
    halfWidth,
    halfHeight,
    -halfWidth,
    halfHeight,
  ]);
}

function getQuadCenter(quad: Quad) {
  return {
    x: (quad[0] + quad[2] + quad[4] + quad[6]) / 4,
    y: (quad[1] + quad[3] + quad[5] + quad[7]) / 4,
  };
}

function setHoverCardMesh(card: PerspectiveMesh, quad: Quad, scale: number) {
  const topWidth = Math.hypot(quad[2] - quad[0], quad[3] - quad[1]);
  const bottomWidth = Math.hypot(quad[4] - quad[6], quad[5] - quad[7]);
  const projectedWidth = (topWidth + bottomWidth) / 2;
  const projectedHeight =
    Math.max(quad[1], quad[3], quad[5], quad[7]) -
    Math.min(quad[1], quad[3], quad[5], quad[7]);
  const halfWidth = projectedWidth / (2 * scale);
  const halfHeight = projectedHeight / (2 * scale);

  setMeshQuad(card, [
    -halfWidth,
    -halfHeight,
    halfWidth,
    -halfHeight,
    halfWidth,
    halfHeight,
    -halfWidth,
    halfHeight,
  ]);
}

function getLandedCardQuad(cardIndex: number): Quad {
  return [...CABINET_TABLE_SLOT_QUADS[cardIndex]] as Quad;
}

function interpolateEdge(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  amount: number
) {
  const t = Math.max(0, Math.min(1, amount));
  return {
    x: x0 + (x1 - x0) * t,
    y: y0 + (y1 - y0) * t,
  };
}

function getPerspectiveSweepQuad(cardQuad: Quad, progress: number): Quad | null {
  const stripHalfWidth = 0.16;
  const diagonalOffset = 0.11;
  const topLeftT = Math.max(0, progress - stripHalfWidth + diagonalOffset);
  const topRightT = Math.min(1, progress + stripHalfWidth + diagonalOffset);
  const bottomLeftT = Math.max(0, progress - stripHalfWidth - diagonalOffset);
  const bottomRightT = Math.min(1, progress + stripHalfWidth - diagonalOffset);

  if (topLeftT >= topRightT || bottomLeftT >= bottomRightT) return null;

  const topLeft = interpolateEdge(
    cardQuad[0],
    cardQuad[1],
    cardQuad[2],
    cardQuad[3],
    topLeftT
  );
  const topRight = interpolateEdge(
    cardQuad[0],
    cardQuad[1],
    cardQuad[2],
    cardQuad[3],
    topRightT
  );
  const bottomLeft = interpolateEdge(
    cardQuad[6],
    cardQuad[7],
    cardQuad[4],
    cardQuad[5],
    bottomLeftT
  );
  const bottomRight = interpolateEdge(
    cardQuad[6],
    cardQuad[7],
    cardQuad[4],
    cardQuad[5],
    bottomRightT
  );

  return [
    topLeft.x,
    topLeft.y,
    topRight.x,
    topRight.y,
    bottomRight.x,
    bottomRight.y,
    bottomLeft.x,
    bottomLeft.y,
  ];
}

function getPerspectiveQuadPoint(quad: Quad, u: number, v: number) {
  const topX = quad[0] + (quad[2] - quad[0]) * u;
  const topY = quad[1] + (quad[3] - quad[1]) * u;
  const bottomX = quad[6] + (quad[4] - quad[6]) * u;
  const bottomY = quad[7] + (quad[5] - quad[7]) * u;

  return {
    x: topX + (bottomX - topX) * v,
    y: topY + (bottomY - topY) * v,
  };
}

function getPerspectiveEllipsePoints(
  quad: Quad,
  widthScale: number,
  depthScale: number,
  centerV: number,
  segments = 48
) {
  const points: number[] = [];

  for (let index = 0; index < segments; index += 1) {
    const angle = (index / segments) * Math.PI * 2;
    const point = getPerspectiveQuadPoint(
      quad,
      0.5 + Math.cos(angle) * widthScale * 0.5,
      centerV + Math.sin(angle) * depthScale * 0.5
    );

    points.push(point.x, point.y);
  }

  return points;
}

/** A card's width over its height, for corners that are round on the card rather than in u, v. */
const CARD_FRAME_ASPECT = 0.72;
/** A wave's corner radius as a share of its frame's width. */
const CARD_FRAME_CORNER = 0.16;

/**
 * The card's own outline grown about its middle, in the table's perspective,
 * with round corners (owner, 2026-11-17: square ones were too sharp): the
 * rectangle u, v ∈ 0.5 ± scale / 2 of the card, so its sides run along the
 * table's lines to the same vanishing point. What a wave that keeps the shape
 * of the card's frame is drawn on.
 *
 * In two halves, both starting and ending level with the card's middle: `far`
 * runs up the left side, over the far edge and down the right; `near` runs
 * on round the near edge back to the start. `loop` is the whole outline.
 */
function getPerspectiveRoundedFrame(quad: Quad, scale: number, centerV = 0.5) {
  const half = scale * 0.5;
  const left = 0.5 - half;
  const right = 0.5 + half;
  const far = centerV - half;
  const near = centerV + half;
  const ru = CARD_FRAME_CORNER * scale;
  const rv = ru * CARD_FRAME_ASPECT;
  const steps = 6;
  // One corner, as a quarter turn from `from` radians, v growing towards the near edge.
  const corner = (cu: number, cv: number, from: number) =>
    Array.from({ length: steps + 1 }, (_, index) => {
      const angle = from + (index / steps) * (Math.PI / 2);
      return getPerspectiveQuadPoint(quad, cu + Math.cos(angle) * ru, cv + Math.sin(angle) * rv);
    });
  const farHalf = [
    getPerspectiveQuadPoint(quad, left, centerV),
    ...corner(left + ru, far + rv, Math.PI),
    ...corner(right - ru, far + rv, Math.PI * 1.5),
    getPerspectiveQuadPoint(quad, right, centerV),
  ];
  const nearHalf = [
    getPerspectiveQuadPoint(quad, right, centerV),
    ...corner(right - ru, near - rv, 0),
    ...corner(left + ru, near - rv, Math.PI / 2),
    getPerspectiveQuadPoint(quad, left, centerV),
  ];
  return { far: farHalf, near: nearHalf, loop: [...farHalf, ...nearHalf.slice(1, -1)] };
}

const flatPoints = (points: { x: number; y: number }[]) =>
  points.flatMap((point) => [point.x, point.y]);

function animateMeshToTable(
  card: PerspectiveMesh,
  target: Quad,
  duration: number,
  guard: AnimationGuard
) {
  const start = [...card.geometry.corners] as Quad;
  const startTime = performance.now();

  const frame = (now: number) => {
    if (!guard()) return;

    const progress = Math.min((now - startTime) / duration, 1);
    const eased = 1 - Math.pow(1 - progress, 3);
    const current = start.map(
      (value, index) => value + (target[index] - value) * eased
    ) as Quad;

    setMeshQuad(card, current);
    if (progress < 1) requestAnimationFrame(frame);
  };

  requestAnimationFrame(frame);
}

type BattlePixiStageProps = {
  cabinetMode?: boolean;
};

function canUseBattleControls() {
  return !isCardOverviewOpen() && !isFatalPresentationResolving() && getBattleState() === "playing" &&
    (getBattleMode() === "bonus" ||
      (getBattleMode() === "battle" && getCurrentPlayerBattleCard() !== null && areBattleSummonsReady()));
}

// A dialogue buildup game queues BOTH sides up front: the player insert is
// dispatched on the first flip and the enemy insert on the third, so the two
// halves of the exchange bracket the hand.
type PendingFakeoutDialogue = {
  card: Card | null;
  enemy: BattleEnemy | null;
  predeterminedSuccess: boolean;
  playerShown: boolean;
  enemyShown: boolean;
};

export default function BattlePixiStage({
  cabinetMode = false,
}: BattlePixiStageProps) {
  const wrapperRef = useRef<HTMLDivElement | null>(null);

  // Cabinet mode remaps card/slot geometry onto the DOM cabinet pockets
  // (tank outlet handoff + table slot pockets). Hand-tunable in patchConfig.
  const L = cabinetMode ? { ...UI, ...patchConfig.cabinetTable } : UI;

  useEffect(() => {
    let app: Application | null = null;
    let autoPlayTimer: ReturnType<typeof setInterval> | null = null;
    let waitHoldTimer: ReturnType<typeof setTimeout> | null = null;
    let ejectHoldTimer: ReturnType<typeof setTimeout> | null = null;
    let removeExternalDrawControl: (() => void) | null = null;
    let removeExternalAutoControl: (() => void) | null = null;
    let removeRoundIntroControl: (() => void) | null = null;
    let removeBonusConfirmControl: (() => void) | null = null;
    let removeCardSweep: (() => void) | null = null;
    let removeFlowControl: (() => void) | null = null;
    let removePlayerControl: (() => void) | null = null;
    let removeOverviewControl: (() => void) | null = null;
    let disposeHandTimers: (() => void) | null = null;
    let disposeDeal: (() => void) | null = null;
    let removeVisibilityClock: (() => void) | null = null;
    let removeFatalContext: (() => void) | null = null;
    let flightFrame: number | null = null;
    let cancelled = false;

    const init = async () => {
      if (!wrapperRef.current) return;
      configureCabinetTableBays();

      const pixiApp = new Application();
      app = pixiApp;

      await pixiApp.init({
        width: STAGE.WIDTH,
        height: STAGE.HEIGHT,
        backgroundAlpha: 0,
        antialias: true,
      });

      if (cancelled || !wrapperRef.current) {
        pixiApp.destroy(true);
        if (app === pixiApp) app = null;
        return;
      }

      wrapperRef.current.appendChild(pixiApp.canvas);
      pixiApp.canvas.style.width = "100%";
      pixiApp.canvas.style.height = "auto";
      pixiApp.canvas.style.display = "block";
      let dealPhase: CabinetDealPhase | "idle" | "setting" | "set" | "dealing" = "idle";
      /** DRAW pressed again while the cards were being set: deal as soon as they are (owner 2026-11-30). */
      let queuedDealPress = false;
      const mixStartedAt = 0;
      let ejectStartedAt = 0;
      let ejectEndedAt = 0;
      let ejectClock = 0;
      let setCount=0;
      let landingCorners: number[][] | null=null;
      let measuredGeometry: unknown=null;
      // Layout is defined in the original table-card units, independently of the art resolution.
      const backW = 600;
      const backH = 900;
      const emitCabinetPile = (state: "set" | "launching" | "consumed") => {
        const cabinet = wrapperRef.current?.closest(".bcab-air-cabinet");
        const surface = pixiApp.canvas.getBoundingClientRect();
        const cabinetBounds = cabinet?.getBoundingClientRect();
        const handoff = cabinet ? projectPixiPointToCabinet(
          { x: L.CARD_START_X, y: L.CARD_START_Y },
          surface, cabinet.getBoundingClientRect(),
          { width: STAGE.WIDTH, height: STAGE.HEIGHT }
        ) : null;
        const sizedHandoff = handoff && cabinetBounds ? { ...handoff,
          // Rotation precedes the table's non-uniform pitch. Swap the scale
          // axes for the DOM portrait image before rotating it 90 degrees.
          nativeWidth: backW * L.CARD_SCALE,
          nativeHeight: backH * L.CARD_SCALE,
          scaleX: surface.width / STAGE.WIDTH * 1920 / cabinetBounds.width,
          scaleY: surface.height / STAGE.HEIGHT * 1080 / cabinetBounds.height,
        } : null;
        window.dispatchEvent(new CustomEvent("battle:cabinet-pile", { detail: { state, setCount, geometry:measuredGeometry, frontImages:currentBattleResult.cards.map(battleSymbolImage), targetSlot:currentBattleResult.targetSlot, handoff: sizedHandoff, phase: dealPhase, mixStartedAt, ejectStartedAt, ejectEndedAt, ejectClock } }));
      };

      const stage = new Container();
      pixiApp.stage.addChild(stage);

      const tablePlane = new Container();
      stage.addChild(tablePlane);

      // Cabinet mode keeps the canvas flat for exact pointer coordinates.
      // Holder geometry and landed cards receive perspective natively in Pixi.

      // Run state is prepared/restored by BattleScreen before this stage mounts.
      // Asset loading and Strict Mode remounts must never reset its hand/enemy.

      // All eleven stage textures are requested together. Awaiting them one by
      // one made the stage wait for eleven round trips before it could draw.
      const symbolNames = ["Attack", "Defense", "Coin", "Reply", "Bar", "Chance", "Empty"] as const;
      const [tableTexture, holderTexture, drawButtonTexture, cardBackArtTexture, ...symbolList] =
        await Promise.all([
          Assets.load("/images/card-table.webp"),
          Assets.load("/images/card-holder.webp"),
          Assets.load("/images/draw-button.webp"),
          // The table and cabinet pile use the shared card-back artwork.
          Assets.load(PLAYER_CARD_BACK_IMAGE),
          // Lossless WebP: the visible pixels are identical to the old PNGs.
          ...symbolNames.map((name) =>
            Assets.load(battleSymbolImage(name))
          ),
        ]);

      // The DOM disk pile (.bcab-back, 136x198) shows this art inside a 9px
      // rounded rect with a 2px --gold-deep border. Bake the identical framing
      // into the Pixi back texture so table cards match the disk exactly.
      const diskScale = backW / 136;
      const backRadius = 9 * diskScale;
      const backBorder = 2 * diskScale;
      const backArt = new Sprite(cardBackArtTexture);
      backArt.width = backW;
      backArt.height = backH;
      const backMask = new Graphics()
        .roundRect(0, 0, backW, backH, backRadius)
        .fill(0xffffff);
      backArt.mask = backMask;
      const backFrame = new Graphics()
        .roundRect(
          backBorder / 2,
          backBorder / 2,
          backW - backBorder,
          backH - backBorder,
          backRadius - backBorder / 2
        )
        .stroke({ width: backBorder, color: 0x8a6a2f });
      const backComposite = new Container();
      backComposite.addChild(backArt, backMask, backFrame);
      const cardBackTexture = pixiApp.renderer.generateTexture({
        target: backComposite,
        frame: new Rectangle(0, 0, backW, backH),
      });
      backComposite.destroy({ children: true });

      // The faces lose their black rim (owner, 2026-11-18): each is baked from
      // its silver frame in, the corners rounded to that frame, the same way
      // the back is baked above. The card's quad stays the same, so the face
      // fills it a few percent wider than the art, which does not show.
      const faceWithoutRim = (texture: Texture, symbol: string) => {
        const rim = battleSymbolFaceRim(symbol);
        if (!rim) return texture;
        const width = texture.width - rim.left - rim.right;
        const height = texture.height - rim.top - rim.bottom;
        const art = new Sprite(texture);
        art.x = -rim.left;
        art.y = -rim.top;
        const mask = new Graphics().roundRect(0, 0, width, height, FACE_FRAME_RADIUS).fill(0xffffff);
        art.mask = mask;
        const composite = new Container();
        composite.addChild(art, mask);
        const face = pixiApp.renderer.generateTexture({ target: composite, frame: new Rectangle(0, 0, width, height) });
        composite.destroy({ children: true });
        return face;
      };

      const symbolTextures = Object.fromEntries(
        symbolNames.map((name, index) => [name, cabinetMode ? faceWithoutRim(symbolList[index], name) : symbolList[index]])
      ) as Record<(typeof symbolNames)[number], Texture>;

      // Target indicator.
      //
      // Which slot the attack is aimed at had no visual at all -- only a
      // red debug circle behind a query flag. This is that read, built as a
      // small LED pip sitting above the targeted bay: concentric rings from a
      // wide soft bloom down to a hard bright core, the way a lit indicator
      // blooms on a phone screen. Additive blending is what makes the layers
      // accumulate into glow rather than stack as flat discs.
      const TARGET_PIP_COLOR = 0xff5a4a;
      const TARGET_PIP_CORE = 0xffe9df;
      // Generous, because the surface squash flattens it to roughly half this
      // in height once it is laid onto the table.
      const TARGET_PIP_RADIUS = 8.5;

      const targetMarker = new Container();
      targetMarker.visible = false;
      targetMarker.eventMode = "none";

      const targetGlow = new Graphics();
      targetGlow.blendMode = "add";
      // Widest to tightest. Each ring is faint on its own; overlaid additively
      // they build the soft falloff a single circle cannot give.
      [
        { r: TARGET_PIP_RADIUS * 3.4, a: 0.1 },
        { r: TARGET_PIP_RADIUS * 2.5, a: 0.14 },
        { r: TARGET_PIP_RADIUS * 1.8, a: 0.2 },
        { r: TARGET_PIP_RADIUS * 1.25, a: 0.3 },
      ].forEach(({ r, a }) => {
        targetGlow.circle(0, 0, r).fill({ color: TARGET_PIP_COLOR, alpha: a });
      });
      targetMarker.addChild(targetGlow);

      const targetRing = new Graphics();
      targetRing.blendMode = "add";
      targetRing
        .circle(0, 0, TARGET_PIP_RADIUS)
        .stroke({ width: 1.6, color: TARGET_PIP_COLOR, alpha: 0.95 });
      targetRing
        .circle(0, 0, TARGET_PIP_RADIUS * 0.42)
        .fill({ color: TARGET_PIP_CORE, alpha: 0.95 });
      targetMarker.addChild(targetRing);

      stage.addChild(targetMarker);

      // Slow breathing pulse, so the pip reads as a live indicator rather than
      // a sticker. Driven off the shared ticker and removed with the stage.
      const targetPulse = () => {
        if (!targetMarker.visible) return;
        const phase = (performance.now() % 1600) / 1600;
        const wave = 0.5 - 0.5 * Math.cos(phase * Math.PI * 2);
        targetGlow.scale.set(0.94 + wave * 0.16);
        targetGlow.alpha = 0.72 + wave * 0.28;
        targetRing.alpha = 0.85 + wave * 0.15;
      };
      pixiApp.ticker.add(targetPulse);

      let cardsAreOut = false;
      let cardsReleased = false;
      let revealedCount = 0;
      let autoPlayEnabled = false;
      let autoProgressBusy = false;
      let dealBusy = false;
      const presentationBlocked = () => document.visibilityState === "hidden" || isCardOverviewOpen() || isDefenseChallengeBlocking() || isAllySummonBlocking() ||
        getBattleMode() === "collection" || getBattlePresentationFlow().phase === "bonus_video";
      const presentationClock = createPresentationClock(() => performance.now(), presentationBlocked);
      // A tap on a delivered card while its neighbours are still feeding waits
      // for all three slots to open. Keep insertion order for BAR CHANCE.
      const orbit = cabinetMode && CABINET_3D_CARDS ? createOrbitTable(index => {
        if (cancelled || presentationBlocked() || !cardsAreOut || revealed[index]) return;
        const proxy = cardHitProxies[index];
        if (proxy?.eventMode === "static") proxy.emit("pointertap", undefined as never);
        else if (proxy && orbit && orbit.state.elapsed >= orbitFeedEnd(index)) {
          orbit.state.queued.add(index);
          orbit.refresh();
        }
      }) : null;
      if (orbit) disposeDeal = orbit.dispose;
      document.addEventListener("visibilitychange", presentationClock.synchronize);
      removeVisibilityClock = () => document.removeEventListener("visibilitychange", presentationClock.synchronize);
      const pumpFlightClock = () => {
        if (cancelled) return;
        const time = presentationClock.now();
        if (orbit && dealPhase === "dealing") {
          orbit.state.elapsed = Math.min(ORBIT_DEAL_MS, time - ejectClock);
          orbit.refresh();
        }
        window.dispatchEvent(new CustomEvent("battle:cabinet-flight-clock", { detail: { time } }));
        if (dealBusy && ejectStartedAt > 0) flightFrame = window.requestAnimationFrame(pumpFlightClock);
        else flightFrame = null;
      };

      let pendingPlayerReplacement = false;
      const fatalPreview = parseFatalPreview(process.env.NODE_ENV === "production",
        new URLSearchParams(window.location.search).get("fatal-preview"));
      let fatalSequenceBusy = false;
      let queuedDrawAfterRoundIntro = false;

      const revealed = [false, false, false];
      const settledSlots = [false, false, false];

      // --- Hand lifecycle: generation token + centralized cleanup ----------
      // Every draw is a "hand" with a monotonically increasing id. All of a
      // hand's timers, RAF tweens, and hover tickers are bound to that id;
      // when a new hand begins, the id changes and every stale callback from
      // the previous hand becomes a no-op. This is what stops the three reused
      // sprites from jumping / vanishing / landing in the wrong slot on later
      // draws (requirements 2, 3, 7, 8).
      const CARD_FSM_DEBUG = process.env.NODE_ENV !== "production";
      const CARD_STATE_DEBUG =
        CARD_FSM_DEBUG ||
        (typeof window !== "undefined" &&
          window.location.search.includes("card-debug"));

      // Engine-internal battle-log lines: what the attack cycle already decided,
      // and how far the buildup has left to run. Both spoil the presentation
      // they narrate -- the Bible's whole point is that the result may be
      // predetermined while the presentation still builds anticipation.
      //
      // Opt-in only, and deliberately NOT keyed to NODE_ENV: the dev server is
      // where the presentation actually gets playtested, so leaving these on in
      // development would hide the very problem this gate exists to fix. Add
      // ?battle-debug to the URL when you need to see what the engine decided.
      const BATTLE_LOG_DEBUG =
        typeof window !== "undefined" &&
        window.location.search.includes("battle-debug");

      type CardPhase =
        | "idle"
        | "pile_set"
        | "releasing"
        | "hovering"
        | "flipping"
        | "placed"
        | "clearing";

      // Longer than any legitimate hand (release + three flips + settle is
      // well under 5s), so this only ever fires on a genuinely stuck hand.
      const HAND_WATCHDOG_MS = 15000;

      // Minimum interval between game starts, matching the 4.1s wait every
      // Japanese pachislot cabinet is required to enforce. It caps a spamming
      // player at ~878 games/hour, the same ceiling a real machine has.
      // The browser cabinet is interactive rather than coin-operated.
      const DRAW_WAIT_MS = 0;

      let lastDrawStartedAt = Number.NEGATIVE_INFINITY;
      // Cabinet: the pachislot 4.1s wait, measured from one game's cards
      // leaving the outlet to the next game's (see requestDraw).
      const CABINET_GAME_WAIT_MS = 4100;
      let lastEjectAt = Number.NEGATIVE_INFINITY;
      let chanceWaitUntil = Number.NEGATIVE_INFINITY;
      const getChanceWaitRemaining = () =>
        Math.max(
          0,
          chanceWaitUntil - performance.now(),
          getCabinetSignalState().chanceSweepEndsAt - Date.now()
        );

      let handGeneration = 0;
      let cardPhase: CardPhase = "idle";
      const managedTimeouts = new Set<ReturnType<typeof setTimeout>>();
      const revealMotions = new Set<() => void>();

      const setCardPhase = (next: CardPhase, reason: string) => {
        if (CARD_FSM_DEBUG && next !== cardPhase) {
          console.log(
            `[card-fsm] hand#${handGeneration} ${cardPhase} -> ${next} (${reason})`
          );
        }
        cardPhase = next;
        if (CARD_STATE_DEBUG && typeof window !== "undefined") {
          (window as typeof window & {
            __battleCardDebug?: {
              handGeneration: number;
              cardPhase: CardPhase;
              cardsAreOut: boolean;
              cardsReleased: boolean;
              cards: Array<{
                visible: boolean;
                alpha: number;
                parent: string;
                texture: string;
              }>;
            };
          }).__battleCardDebug = {
            handGeneration,
            cardPhase,
            cardsAreOut,
            cardsReleased,
            cards: drawCards.map((card) => ({
              visible: card.visible,
              alpha: card.alpha,
              parent:
                card.parent === stage
                  ? "stage"
                  : card.parent === cardGroup
                    ? "cardGroup"
                    : card.parent
                      ? "other"
                      : "none",
              texture: String(card.texture?.label ?? card.texture?.source?.label ?? ""),
            })),
          };
        }
      };

      // A setTimeout that is auto-cancelled by beginNewHand and never fires for
      // a superseded hand.
      const handTimeout = (fn: () => void, ms: number) => {
        const gen = handGeneration;
        activeDelay({
          now: () => performance.now(),
          blocked: presentationBlocked,
          cancelled: () => cancelled || gen !== handGeneration,
          schedule: (callback, delay) => {
            const id = setTimeout(() => { managedTimeouts.delete(id); callback(); }, delay);
            managedTimeouts.add(id);
            return id;
          },
        }, ms, fn);
      };

      // Snapshot the current hand id and return a guard for the animation
      // helpers: it flips to false the instant a new hand begins.
      const aliveGuard = () => {
        const gen = handGeneration;
        return () => !cancelled && handGeneration === gen;
      };

      const clearManagedTimeouts = () => {
        revealMotions.forEach(cancel => cancel()); revealMotions.clear();
        managedTimeouts.forEach((id) => clearTimeout(id));
        managedTimeouts.clear();
      };
      // Expose cleanup to the effect teardown (below) so unmount cancels any
      // pending hand timers.
      disposeHandTimers = clearManagedTimeouts;

      let attackTargetGlowLayer: Container | null = null;
      const clearAttackTargetGlow = () => {
        if (!attackTargetGlowLayer) return;
        if (attackTargetGlowLayer.parent === stage) {
          stage.removeChild(attackTargetGlowLayer);
        }
        attackTargetGlowLayer.destroy({ children: true });
        attackTargetGlowLayer = null;
      };

      // The one centralized cleanup every new hand runs through.
      const beginNewHand = (reason: string) => {
        orbit?.reset(cardsReleased && dealPhase === "setting");
        if (orbit) autoProgressBusy = false;
        handGeneration += 1;
        settledSlots.fill(false);
        clearManagedTimeouts();
        clearAttackTargetGlow();
        chanceWaitUntil = Number.NEGATIVE_INFINITY;
        stopAllHoverFloat();
        drawCards.forEach((card) => card.removeAllListeners("pointertap"));
        // Every slot closes with the hand, so a stale proxy can never fire into
        // a new hand.
        cardHitProxies.forEach((proxy) => {
          proxy.removeAllListeners("pointertap");
          proxy.eventMode = "none";
        });
        cardPhase = "idle";
        if (CARD_FSM_DEBUG) {
          console.log(
            `[card-fsm] === begin hand #${handGeneration} (${reason}) === -> idle`
          );
        }
      };

      // No lottery before a paid draw or when restoring a committed hand.
      let currentBattleResult: ReturnType<typeof drawBattleResult> = {
        result: "Empty", cards: ["Empty", "Empty", "Empty"], targetSlot: 0,
      };

      const setCurrentBattleResult = (result: typeof currentBattleResult) => {
        currentBattleResult = result;
        if(cabinetMode && cardsAreOut) persistPendingHand();

        if (result.barChance) {
          const playerCard = getCurrentPlayerBattleCard();
          startBarChance({
            outcome: result.barChance.outcome,
            tone: result.barChance.tone,
            scope: result.barChance.scope,
            bonusType: result.barChance.bonusType,
            characterImage:
              getPlayerFaceoffImage(playerCard?.name) ??
              playerCard?.image ??
              PLAYER_CARD_BACK_IMAGE,
          });
        } else {
          clearBarChance();
        }
      };

      const table = new Sprite(tableTexture);
      table.anchor.set(0.5);
      table.x = L.TABLE_X;
      table.y = L.TABLE_Y;
      table.scale.set(L.TABLE_SCALE);
      // Cabinet mode: the DOM card table is the surface; hide the sprite art.
      table.visible = !cabinetMode;
      tablePlane.addChild(table);

      const slotTargets = [
        { x: L.SLOT1_X, y: L.SLOT1_Y },
        { x: L.SLOT2_X, y: L.SLOT2_Y },
        { x: L.SLOT3_X, y: L.SLOT3_Y },
      ];
      const landedCardQuads = slotTargets.map((_, index) =>
        getLandedCardQuad(index)
      );

      /**
       * The frame the reveal's raised pose is measured in.
       *
       * The table is drawn in perspective, so a card lifted off it is wider
       * than it is tall by the canvas's own aspect, and it must not rise past
       * the top of the glass. Both come from the live rects, and both the deal
       * and the reveal need them — the deal aims at the pose the reveal starts
       * from, so if they disagreed the card would jump the moment it is
       * clicked.
       */
      const revealFrame = () => {
        const surface = pixiApp.canvas.getBoundingClientRect();
        const glass = wrapperRef.current?.closest(".bcab-table-glass")?.getBoundingClientRect();
        return {
          verticalProjection: (surface.height / STAGE.HEIGHT) / (surface.width / STAGE.WIDTH),
          clipTop: glass ? Math.max(0, (glass.top - surface.top) / (surface.height / STAGE.HEIGHT)) : 0,
        };
      };


      // Picking proxies.
      //
      // A PerspectiveMesh has no built-in hit test, and a card's mesh corners
      // are rewritten continuously as it travels, lands and hover-lifts. Any
      // hitArea computed from that geometry is a snapshot that goes stale the
      // moment the mesh moves again — which is why clicking kept breaking.
      //
      // So picking is decoupled from drawing: each slot gets one invisible,
      // FIXED rectangle sized to the landed quad plus the hover lift. It never
      // animates, so it can never drift, and card geometry can change freely
      // without touching input. Only used in cabinet mode; plain Sprites in
      // normal mode already hit-test themselves.
      const cardHitProxies = cabinetMode
        ? landedCardQuads.map((quad) => {
            const xs = [quad[0], quad[2], quad[4], quad[6]];
            const ys = [quad[1], quad[3], quad[5], quad[7]];
            const pad = 14;
            const x = Math.min(...xs) - pad;
            const y = Math.min(...ys) - pad - (orbit ? 0 : CABINET_CARD_HOVER_LIFT);
            const width = Math.max(...xs) + pad - x;
            const height = Math.max(...ys) + pad - y;

            const proxy = new Graphics()
              .rect(x, y, width, height)
              .fill({ color: 0xffffff, alpha: 0 });
            proxy.hitArea = new Rectangle(x, y, width, height);
            proxy.eventMode = "none";
            proxy.cursor = "pointer";
            stage.addChild(proxy);
            return proxy;
          })
        : [];

      // Sweep to flip (owner 2026-11-14): press on a card and drag across the others — left to right or
      // right to left — and every card the pointer crosses is flipped, in order, as if each were tapped.
      // A plain tap is unchanged (the proxy's own pointertap). The sweep only fires a slot's current
      // pointertap handlers, and only while that slot is pickable, so every guard stays where it was
      // (normal hand, fatal-continue hand, chance wait, overview open, already revealed).
      if (cabinetMode) {
        let sweepFrom = -1;
        const slotAt = (clientX: number, clientY: number) => {
          const r = pixiApp.canvas.getBoundingClientRect();
          if (!r.width || !r.height) return -1;
          const x = ((clientX - r.left) * STAGE.WIDTH) / r.width;
          const y = ((clientY - r.top) * STAGE.HEIGHT) / r.height;
          return cardHitProxies.findIndex((p) => p.eventMode === "static" && (p.hitArea as Rectangle).contains(x, y));
        };
        const tapSlot = (index: number) => {
          const proxy = cardHitProxies[index];
          if (proxy?.eventMode === "static") proxy.emit("pointertap", undefined as never);
        };
        const onDown = (e: PointerEvent) => {
          sweepFrom = e.button === 0 && e.target === pixiApp.canvas ? slotAt(e.clientX, e.clientY) : -1;
        };
        const onMove = (e: PointerEvent) => {
          if (sweepFrom < 0) return;
          if (!(e.buttons & 1)) { sweepFrom = -1; return; }
          const over = slotAt(e.clientX, e.clientY);
          if (over < 0 || over === sweepFrom) return;
          // Flip the card being left and everything up to the one entered (covers a fast jump past the middle).
          const step = over > sweepFrom ? 1 : -1;
          for (let i = sweepFrom; i !== over + step; i += step) tapSlot(i);
          sweepFrom = over;
        };
        const onUp = () => { sweepFrom = -1; };
        if (process.env.NODE_ENV !== "production") {
          // QA hook: each slot's hit box in client pixels, whether it is pickable, and whether it is flipped.
          (window as unknown as { __cardSlots?: () => unknown }).__cardSlots = () => {
            const r = pixiApp.canvas.getBoundingClientRect(), k = r.width / STAGE.WIDTH;
            return cardHitProxies.map((p, i) => {
              const h = p.hitArea as Rectangle;
              return { i, pickable: p.eventMode === "static", revealed: revealed[i], cx: Math.round(r.left + (h.x + h.width / 2) * k), cy: Math.round(r.top + (h.y + h.height / 2) * r.height / STAGE.HEIGHT) };
            });
          };
        }
        window.addEventListener("pointerdown", onDown, true);
        window.addEventListener("pointermove", onMove);
        window.addEventListener("pointerup", onUp);
        window.addEventListener("pointercancel", onUp);
        removeCardSweep = () => {
          window.removeEventListener("pointerdown", onDown, true);
          window.removeEventListener("pointermove", onMove);
          window.removeEventListener("pointerup", onUp);
          window.removeEventListener("pointercancel", onUp);
        };
      }

      /** Opens or closes picking for one slot. */
      const setCardPickable = (index: number, pickable: boolean) => {
        const proxy = cardHitProxies[index];
        if (proxy) proxy.eventMode = pickable ? "static" : "none";
      };

      const cardGroup = new Container();
      cardGroup.visible = false;
      cardGroup.x = L.CARD_START_X;
      cardGroup.y = L.CARD_START_Y;
      tablePlane.addChild(cardGroup);

      // A PerspectiveMesh has no built-in hit test, so it needs an explicit
      // hitArea or pointer events pass straight through it. Critically, a
      // landed card's local vertices are rewritten to the table's perspective
      // quad — a completely different coordinate range from the upright card —
      // so any FIXED rectangle drifts out of alignment and clicks silently
      // start missing. This derives the area from the mesh's current local
      // bounds instead, and is re-applied every time a card becomes clickable,
      // so geometry changes can never break picking again.
      const syncCardHitArea = (card: (typeof drawCards)[number]) => {
        const bounds = card.getLocalBounds();
        card.hitArea = new Rectangle(
          bounds.x,
          bounds.y,
          bounds.width,
          bounds.height
        );
      };

      const createCard = () => {
        if (!cabinetMode) return new Sprite(cardBackTexture);

        const card = new PerspectiveMesh({
          texture: cardBackTexture,
          verticesX: 12,
          verticesY: 18,
        });
        setUprightCardMesh(card);
        return card;
      };

      const card1 = createCard();
      const card2 = createCard();
      const card3 = createCard();
      const drawCards = [card1, card2, card3];

      // A card on the table is always in front (owner, 2026-11-18): the
      // lights, frames, waves and flashes the stage throws round a card go
      // under every card on the table, never over one. The layers over the
      // cabinet keep clear of the cards the same way (tableCards.ts).
      const addUnderCards = (child: Container) => {
        // getChildIndex throws for a non-child, and a card is only parented
        // to the stage once it has landed.
        const lowest = drawCards.reduce(
          (low, card) => (card.parent === stage ? Math.min(low, stage.getChildIndex(card)) : low),
          stage.children.length
        );
        stage.addChildAt(child, lowest);
      };
      /** A layer under the cards for the light of an effect whose figure stands over them. */
      const layerUnderCards = () => {
        const under = new Container();
        under.eventMode = "none";
        addUnderCards(under);
        return under;
      };
      const dropLayer = (layer: Container) => {
        if (layer.destroyed) return;
        if (layer.parent === stage) stage.removeChild(layer);
        layer.destroy({ children: true });
      };

      drawCards.forEach((card) => {
        if (card instanceof Sprite) card.anchor.set(0.5);
        card.scale.set(L.CARD_SCALE);
        card.rotation = L.CARD_ROTATION;
        card.texture = cardBackTexture;
        card.visible = false;
        card.eventMode = "none";
        // A PerspectiveMesh does no automatic hit testing, so pointer events
        // passed straight through and the cards could not be flipped.
        syncCardHitArea(card);
        cardGroup.addChild(card);
        // /cabinet-a-test draws this card in 3D: keep it (and its hit area) but never draw it. The
        // reveal code sets alpha freely, so the alpha it renders with is pinned instead.
        if (CABINET_3D_CARDS) Object.defineProperty(card, "localAlpha", { get: () => 0, set: () => {}, configurable: true });
      });

      const holder = new Sprite(holderTexture);
      PresentationContext.holder = holder;
      holder.anchor.set(0.5);
      holder.x = L.HOLDER_X;
      holder.y = L.HOLDER_Y;
      holder.scale.set(L.HOLDER_SCALE);
      // Cabinet mode: the DOM disk (card-holder.png) replaces the sprite.
      holder.visible = !cabinetMode;
      tablePlane.addChild(holder);

      if (!cabinetMode) {
        const drawWell = new Graphics();
        drawWell
          .circle(0, 0, 142)
          .fill({ color: 0x07090c, alpha: 0.94 })
          .circle(0, 0, 136)
          .stroke({ color: 0x3b3020, width: 4, alpha: 0.98 })
          .circle(0, 0, 126)
          .stroke({ color: 0xc9a24b, width: 3, alpha: 0.85 })
          .circle(0, 0, 113)
          .stroke({ color: 0x101a1d, width: 7, alpha: 1 });
        drawWell.x = L.DRAW_BUTTON_X;
        drawWell.y = L.DRAW_BUTTON_Y;
        stage.addChild(drawWell);
      }

      const drawButton = new Sprite(drawButtonTexture);
      drawButton.anchor.set(0.5);
      drawButton.x = L.DRAW_BUTTON_X;
      drawButton.y = L.DRAW_BUTTON_Y;
      drawButton.scale.set(L.DRAW_BUTTON_SCALE);
      drawButton.tint = 0xffffff;
      drawButton.visible = !cabinetMode;
      drawButton.eventMode = cabinetMode ? "none" : "static";
      drawButton.cursor = "pointer";
      stage.addChild(drawButton);

      let progressAfterSummon: (() => void) | null = null;
      const syncDrawAvailability = () => {
        const enabled = !dealBusy && canRequestBattleDraw() && !cardsAreOut && canUseBattleControls();
        drawButton.eventMode = enabled && !cabinetMode ? "static" : "none";
        drawButton.alpha = enabled ? 1 : 0.5;
        drawButton.cursor = enabled ? "pointer" : "default";
      };

      removeFlowControl = subscribeBattlePresentationFlow(() => {
        presentationClock.synchronize();
        syncDrawAvailability();
        progressAfterSummon?.();
      });
      syncDrawAvailability();

      const setDrawButtonPressed = (pressed: boolean) => {
        drawButton.tint = 0xffffff;
        animateTransformTo(
          drawButton,
          {
            y: L.DRAW_BUTTON_Y + (pressed ? 8 : 0),
            scale: L.DRAW_BUTTON_SCALE * (pressed ? 0.92 : 1),
          },
          pressed ? 90 : 140,
          "out"
        );
      };

      // Owner note 2026-11-13: the cards used to blink out of the slots the
      // instant DRAW was pressed. The reference clip hinges each card up out of
      // its slot instead, and with the 3D table the slot itself turns over and
      // takes the card under the table. The real meshes are reset
      // synchronously, so the exit is played by throwaway copies left behind.
      const playCardExit = () => {
        if (!cabinetMode || orbit) return;
        if (CABINET_3D_CARDS) {
          window.dispatchEvent(new CustomEvent("battle:cabinet3d-card", { detail: { type: "exit" } }));
          return;
        }
        drawCards.forEach((card, index) => {
          if (!(card instanceof PerspectiveMesh) || !card.visible) return;
          if (card.parent !== stage) return;
          // The copy takes over the moment it is made. resetBattleCardsToGroup
          // hides the real mesh a line later anyway, but saying so here keeps
          // the two from being drawn on top of each other for a frame, and
          // lets the QA hook play the exit on its own.
          card.visible = false;
          // Staggered left to right, the way the reference clears a row.
          const stagger = index * 45;
          if (getCabinetTable3D()) {
            rideSlotFlip({
              parent: stage,
              texture: card.texture,
              index,
              pixiCanvas: pixiApp.canvas,
              pixiLogical: { width: STAGE.WIDTH, height: STAGE.HEIGHT },
              durationMs: 420 + stagger,
            });
          } else {
            // No 3D table (production still draws the baked one), so the card
            // closes on its own edge instead.
            foldAwayCard({
              parent: stage,
              texture: card.texture,
              quad: [...landedCardQuads[index]] as FoldQuad,
              durationMs: 190 + stagger,
            });
          }
        });
      };
      if (process.env.NODE_ENV !== "production") {
        // QA hook, same as window.__cabinetTable: play the exit on whatever is
        // on the table right now, without having to finish a hand first.
        (window as unknown as { __playCardExit?: () => void }).__playCardExit = playCardExit;
      }

      const resetCardsToGroup = () => {
        clearTableCards();
        if (cardsReleased) playCardExit();

        // Centralized per-hand cleanup (requirement 7): bump the hand id,
        // cancel stale timers, remove hover tickers, and drop pointer handlers
        // so no callback from the previous hand can write to a reused sprite.
        beginNewHand("reset-cards-to-group");

        // The reel layer belongs to the hand that raised it — a new hand must
        // never inherit a REACH from the one before it.
        clearReelCombo();
        resetBattleCardsToGroup({
          drawCards,
          cardGroup,
          cardBackTexture,
          revealed,
          setRevealedCount: (value) => {
            revealedCount = value;
          },
          setCardsReleased: (value) => {
            cardsReleased = value;
          },
          layout: L,
        });
        drawCards.forEach((card) => {
          if (card instanceof PerspectiveMesh) setUprightCardMesh(card);
        });
      };

      let pendingNextRound = false;
      if (
        process.env.NODE_ENV !== "production" &&
        new URLSearchParams(window.location.search).get("start") === "collection"
      ) {
        pendingNextRound = true;
      }
      let pendingEnemyDefeatPresentation: {
        presentation: "default" | "barChance";
        forcedBonusType: "regular" | "super" | "superMax" | null;
      } | null = null;
      // Armed at draw time, played when the cards leave the deck.
      let pendingChanceUpCue = false;
      // Payoff game: the struggle is already on screen from the draw click.
      // This is the winner the third flip will name.
      let pendingStruggleWinner: "player" | "enemy" | null = null;
      // This hand's Attack sits on its target and its roll (made at the draw,
      // in Fatal Mode or out of it) was won. Read only by the landing
      // presentation, which shows it only some of the time; decides nothing.
      let handAttackWon = false;
      let pendingFakeoutDialogue: PendingFakeoutDialogue | null = null;
      // Miss-draw fake close-up (owner 2026-12-14): either side, at lever-on
      // or on flip 1 (this holds the flip-1 ones). Cleared with the inserts on
      // the next draw.
      let pendingMissFakeCamera: {
        side: "player" | "enemy";
        withLine: boolean;
        card: ReturnType<typeof getCurrentPlayerBattleCard>;
        enemy: ReturnType<typeof getCurrentEnemy>;
      } | null = null;
      let missFakeInsertShown = false;
      // Fatal Mode 子役 cut-in rolled at the draw, shown on the third (last) flip.
      let pendingFatalCutIn: FatalCutInTier | null = null;
      let pendingTripleDefenseGrade: DefenseShieldGrade | null = null;
      // This main-battle hand's result lotteries (core/turnResolver.ts). Only
      // trusted while its hand is the one on the table (see turnForHand).
      let currentTurn: TurnOutcome | null = null;
      const turnForHand = () =>
        currentTurn && currentTurn.battle === currentBattleResult ? currentTurn : null;
      // A roll the turn lottery should have made but did not: keep playing
      // with a roll made here, and say so (the resolver missed a branch).
      const missingTurnRoll = (turn: TurnOutcome | null, label: string) => {
        if (turn) console.warn(`[resolveTurn] no ${label} decided for this turn; rolling it here`);
      };

      const handleEnemyDefeated = (
        presentation: "default" | "barChance" = "default",
        forcedBonusType: "regular" | "super" | "superMax" | null = null
      ) => {
        pendingEnemyDefeatPresentation = {
          presentation,
          forcedBonusType,
        };
      };

      const commitEnemyDefeated = () => {
        const pending = pendingEnemyDefeatPresentation;
        if (!pending) return;
        pendingEnemyDefeatPresentation = null;
        resetEnemyAttackMode();
        restorePlayerFatal();
        clearDefenseShield();
        handleBattleEnemyDefeated({
          setPendingNextRound: (value) => {
            pendingNextRound = value;
          },
          presentation: pending.presentation,
          forcedBonusType: pending.forcedBonusType,
        });
        notifyEnemyDefeatResult();
      };

      const drawCardsFromHolder = () => {
        setCardPhase("releasing", "draw-from-holder");
        const alive = aliveGuard();
        cardGroup.x = L.CARD_START_X;
        cardGroup.y = L.CARD_START_Y;
        // Cabinet mode: while the stack is "set" it is represented by the
        // committed DOM cards at the tank outlet (the canvas plane is tilted with the
        // table, the disk is not). Pixi cards stay hidden until they travel
        // onto the table in releaseCardsToTable.
        handTimeout(() => {
          card1.visible = !cabinetMode;
          card1.rotation = L.CARD_ROTATION;
          animateTo(card1, L.CARD_END_X - L.CARD_START_X, 0, 250, alive);
        }, 0);

        handTimeout(() => {
          card2.visible = !cabinetMode;
          card2.rotation = L.CARD_ROTATION;
          animateTo(card2, L.CARD_END_X - L.CARD_START_X - 20, 0, 250, alive);
        }, 160);

        handTimeout(() => {
          card3.visible = !cabinetMode;
          card3.rotation = L.CARD_ROTATION;
          animateTo(card3, L.CARD_END_X - L.CARD_START_X - 40, 0, 250, alive);
        }, 320);
      };

      const showCurrentRoundInsert = () => {
        const round = getCurrentRound();
        const enemy = getCurrentEnemy();

        if (!enemy) return;

        prepareEnemySummon(`${round}:${enemy.id}`);

        showRoundInsert(
          formatRoundInsertText(round),
          getEnemyCharacterName(enemy).label,
          enemy.attackCounter,
          getRoundEnemyImage(enemy.id)
        );
      };

      const preparePendingNextRound = () => {
        if (!pendingNextRound) return false;

        pendingNextRound = false;
        clearFatalPresentation();
        resetEnemyAttackMode();
        restorePlayerFatal();
        // A stored shield belongs to one enemy battle only. Clear it before
        // the next opponent is selected so it cannot leak across rounds.
        clearDefenseShield();

        nextRound();

        const round = getCurrentRound();
        const enemy = loadNextRoundEnemy(round);

        setEnemyAttackCounter(enemy.attackCounter);

        return true;
      };

      const finishBonusSequence = (collectionStarted: boolean) => {
        pendingNextRound = true;
        if (!collectionStarted) {
          setBattlePresentationPhase("next_round_ready", "bonus-finished");
        }
      };

      const finishPlayerDefeat = () => {
        if (!pendingPlayerReplacement) return false;
        pendingPlayerReplacement = false;
        clearPendingBattleHand();
        clearFatalPresentation();
        resetEnemyAttackMode();
        restorePlayerFatal();
        resetCardsToGroup();
        clearDefenseShield();
        const enemy = getCurrentEnemy();
        if (enemy) setEnemyAttackCounter(enemy.attackCounter);
        setBattlePresentationPhase("round_intro", "choose-replacement");
        clearPlayerSummon();
        const hasUnusedCards = loadNextPlayerBattleCard();
        addBattleLog(hasUnusedCards
          ? `Choose a card. Remaining: ${getRemainingPlayerBattleCards()}`
          : "No player cards remaining.", hasUnusedCards ? "normal" : "fail");
        if (!hasUnusedCards) setBattleState("gameOver");
        return true;
      };

      const evaluateCommittedEnemyWindow = (
        result: typeof currentBattleResult, evaluation: ReturnType<typeof evaluateResult>, entered: boolean
      ): FatalPlan["enemy"] => {
        const tripleDefense = result.cards.every(symbol => symbol === "Defense");
        // The turn lottery has already drawn the grade and the shield check
        // for a dealt hand; the dev previews (no turn) still roll here.
        const turn = turnForHand();
        if (tripleDefense && !pendingTripleDefenseGrade) {
          if (!turn?.tripleDefenseGrade) missingTurnRoll(turn, "shield grade");
          pendingTripleDefenseGrade = awardDefenseShield(undefined, turn?.tripleDefenseGrade ?? null);
        }
        const escape = enemyFatalEscape(result.result, evaluation);
        if (escape.counter) registerPlayerCounter();
        if (escape.reset) registerEnemyAttackReset();
        const enemyTurn = consumeEnemyAttackModeTurn();
        if (enemyTurn) {
          // Original semantics: look for one shield during the active
          // window and retain that exact decision, including a failed roll.
          if (!getEnemyFatalShieldResolution()) holdEnemyFatalShieldResolution(consumeDefenseShieldForFatal(undefined, turn?.enemyShield ?? null));
          const shield = getEnemyFatalShieldResolution();
          const plan: FatalPlan["enemy"] = { attack: true, tease: true, shield,
            entered,
            kind: enemyTurn.finished ? "resolution" : entered ? "entry" : "window",
            survived: enemyTurn.finished ? enemyFatalSurvives(shield, enemyTurn.playerCountered, enemyTurn.playerResetEnemyAttack) : undefined };
          addBattleLog("Enemy Fatal window turn " + enemyTurn.turnNumber, "fail");
          return plan;
        }
        return null;
      };

      const completeFatalSequence = (after: () => void) => {
        const plan = getFatalPresentation().plan;
        if (!plan) { after(); return; }
        if (fatalSequenceBusy) return;
        fatalSequenceBusy = true;
        const valid = () => getFatalPresentation().plan?.id === plan.id &&
          plan.enemyKey === `${getCurrentRound()}:${getCurrentEnemy()?.id}` &&
          plan.playerIndex === getPlayerBattleCardIndex() && getBattleMode() === "battle" && getBattleState() === "playing";
        const finish = () => {
          if (!valid()) return;
          const committed = takeFatalPlan(plan.id);
          if (!committed) return;
          fatalSequenceBusy = false;
          if (committed.enemy?.kind === "resolution") {
            const shield = committed.enemy.shield;
            resetEnemyAttackMode();
            if (committed.enemy.survived) {
              addBattleLog(shield ? `${shield.grade.toUpperCase()} Shield survived the enemy sequence.` : "Counter/reset: enemy attack survived.", "success");
              const enemy = getCurrentEnemy();
              if (enemy) setEnemyAttackCounter(enemy.attackCounter);
            } else {
              addBattleLog("Player Defeated!", "fail");
              clearAttackFakeout();
              clearResurrection();
              pendingPlayerReplacement = true;
              // Retire only after the warning and actual attack have played.
              markPlayerBattleCardDefeated();
            }
          }
          if (committed.enemyDefeat) pendingEnemyDefeatPresentation = committed.enemyDefeat;
          after();
          saveBattleSession(buildBattleSnapshot());
        };
        setFatalStops(3);
        if (plan.enemy?.kind === "resolution") {
          setBattlePresentationPhase("tease", "enemy-fatal-resolution");
          const attack = () => {
            if (!valid()) return;
            setFatalPresentationPhase("attack");
            handTimeout(finish, 1800);
          };
          if (plan.enemy.entered) {
            setFatalPresentationPhase("warning");
            handTimeout(attack, 650);
          } else attack();
        } else if (plan.enemy?.attack && plan.enemy.kind === "entry") {
          setBattlePresentationPhase("tease", "enemy-fatal-warning");
          setFatalPresentationPhase("warning");
          handTimeout(() => {
            if (!valid()) return;
            finish();
          }, 650);
        } else if (plan.playerAttack) {
          setBattlePresentationPhase("tease", "player-fatal-attack");
          setFatalPresentationPhase("attack");
          handTimeout(finish, 1800);
        } else {
          finish();
        }
      };

      const invalidateFatalContext = () => {
        const plan = getFatalPresentation().plan;
        if (plan && (getBattleMode() !== "battle" ||
          plan.enemyKey !== `${getCurrentRound()}:${getCurrentEnemy()?.id}` ||
          plan.playerIndex !== getPlayerBattleCardIndex())) {
          clearFatalPresentation();
          fatalSequenceBusy = false;
        }
      };
      const detachFatalContext = [subscribeCurrentEnemy(invalidateFatalContext),
        subscribeRound(invalidateFatalContext), subscribeBattleMode(invalidateFatalContext)];
      removeFatalContext = () => detachFatalContext.forEach(detach => detach());

      const startNewDraw = () => {
        // A successful attack-land struggle arms the next game's opening
        // insert. Consume it only on this first draw click, never on release
        // or on a later card flip.
        // The same press starts this draw's Fatal Mode attack movie, if any.
        onFatalModeDraw(startPlayerFatalModeOpening());
        resetCardsToGroup();
        fatalSequenceBusy = false;
        pendingFakeoutDialogue = null;
        // A miss fake belongs to its own game only.
        pendingMissFakeCamera = null;
        hideMissFakeCut();
        if (missFakeInsertShown) {
          missFakeInsertShown = false;
          clearAttackFakeoutInserts();
        }
        pendingFatalCutIn = null;
        pendingTripleDefenseGrade = null;
        // Last hand's target is stale the moment a new one is dealt; the new
        // one lights up when this hand's result is drawn.
        targetMarker.visible = false;

        // Deadlock guard for a hand that can never finish. The card flip runs
        // on requestAnimationFrame, which the browser suspends completely while
        // the tab is hidden — the setTimeout-driven draw steps keep going, so a
        // backgrounded tab can leave a hand frozen mid-flip. onRevealComplete
        // then never fires, revealedCount never reaches 3, and the handTimeout
        // that clears cardsAreOut never runs, leaving the draw gate shut with
        // no way to reopen it (reopening needs a new draw; a new draw needs the
        // gate). Nothing inside the hand can break that, so this sits outside.
        //
        // beginNewHand also retires the hand id, so if the player returns and
        // the queued rAF finally fires, that stale flip is guarded out instead
        // of completing into a hand that has already been recovered.
        handTimeout(() => {
          if (!cardsAreOut) return;
          // User-controlled reveal is an unbounded wait, not a stalled deal.
          // Keep the paid result and let actual third-stop completion resolve it.
          if (getFatalPresentation().plan || getPendingBattleHand()) {
            return;
          }

          console.warn(
            `[card-fsm] hand#${handGeneration} never completed (phase ${cardPhase}); reopening the draw gate`
          );

          const abandonedAttackFakeout =
            pendingStruggleWinner !== null || pendingFakeoutDialogue !== null;

          if (abandonedAttackFakeout) {
            console.warn(
              `[attack-fakeout] hand#${handGeneration} abandoned; clearing stale dialogue and payoff`
            );
            // A struggle started on this draw would otherwise hang unresolved,
            // since only the third flip can name its winner.
            pendingStruggleWinner = null;
            pendingFakeoutDialogue = null;
            clearAttackFakeoutInserts();
            hideFakeoutChanceReveal();
            hideAttackLandReveal();
            hideDefenseChallenge();
            cancelPlayerFatalModeOpening();
          }

          beginNewHand("watchdog-recovery");
          // A hand abandoned mid-flip can leave REACH up over a line that will
          // never resolve; the recovery has to lift it.
          clearReelCombo();
          cardsAreOut = false;
          cardsReleased = false;
          revealedCount = 0;

          // The cabinet shell tracks the disk pile separately (set -> launching
          // -> consumed) and decides whether the next press draws or releases.
          // Clearing only the engine flags left the shell stuck on "set", so it
          // kept sending release-cards that the engine then ignored — the
          // player could never draw again. Put the shell back to idle too.
          if (cabinetMode) {
            emitCabinetPile("consumed");
          }

          if (!finishPlayerDefeat()) {
            setBattlePresentationPhase("next_round_ready", "watchdog-recovery");
          }
          syncDrawAvailability();
        }, HAND_WATCHDOG_MS);

        preparePendingNextRound();

        if (fatalPreview) {
          const windowPreview = ["attack", "window-reply", "window-chance", "window-defense"].includes(fatalPreview);
          if (!windowPreview && fatalPreview !== "player") { resetEnemyAttackMode(); setEnemyAttackCounter(0); }
          const entered = windowPreview && !isEnemyAttackModeActive();
          if (entered) { setEnemyAttackCounter(0); startEnemyAttackMode(); }
          const rescue = windowPreview && !entered;
          const outcome = rescue && fatalPreview === "window-reply" ? "Reply" :
            rescue && fatalPreview === "window-chance" ? "SingleChance" :
            rescue && fatalPreview === "window-defense" ? "Defense" :
            fatalPreview === "symbol" ? "Reply" : fatalPreview === "player" ? "Attack" : "Empty";
          setCurrentBattleResult({ result: outcome,
            cards: outcome === "Reply" ? ["Reply", "Reply", "Reply"] :
              outcome === "Defense" ? ["Defense", "Defense", "Defense"] :
              outcome === "SingleChance" ? ["Chance", "Empty", "Empty"] :
              outcome === "Attack" ? ["Attack", "Empty", "Empty"] : ["Empty", "Empty", "Empty"], targetSlot: 0 });
          if (rescue && fatalPreview === "window-defense") {
            restoreDefenseShield({ grade: "purple", round: getCurrentRound() });
            pendingTripleDefenseGrade = "purple";
          }
          const previewEnemy = windowPreview
            ? evaluateCommittedEnemyWindow(currentBattleResult, evaluateResult(currentBattleResult), entered)
            : fatalPreview === "player" ? null : {
              attack: false, tease: fatalPreview !== "safe-clear", shield: null, kind: "entry" as const };
          commitFatalPlan({ id: "preview:" + handGeneration, enemyKey: getCurrentRound() + ":" + getCurrentEnemy()?.id,
            playerIndex: getPlayerBattleCardIndex(), enemy: previewEnemy,
            playerAttack: fatalPreview === "player", enemyDefeat: null, result: currentBattleResult, settledSlots,
            tripleDefenseGrade: pendingTripleDefenseGrade });
          drawCardsFromHolder();
          return;
        }

        // Every result lottery of this press, decided before anything is drawn
        // (core/turnResolver.ts). Below, the stage applies the state changes
        // in its usual order and reads the rolls from `turn`.
        const boostedBarOdds = consumeBarBoostGame();
        const turn = resolveTurnForPlay(
          readTurnSnapshot({
            barOdds: boostedBarOdds ?? undefined,
            enemyDefeatPending: pendingEnemyDefeatPresentation !== null,
          })
        );
        currentTurn = turn;
        setCurrentBattleResult(turn.battle);

        // The disc's anticipation cue. It has to be rolled here rather than
        // when the pile sets, because the pile sets *before* this line runs —
        // reading the result any earlier reads the previous hand's.
        //
        // Only the colour leaves the stage. Which symbols are coming never
        // does: a window event is a poor place to put the hand, and the
        // overlay has no business knowing it.
        if (cabinetMode) {
          window.dispatchEvent(
            new CustomEvent("battle:vfx-tell", {
              detail: {
                rung: rollDrawTell({
                  result: currentBattleResult,
                  fatalActive: isFatalModeActive(),
                  fatalGamesLeft: getFatalModeGamesLeft(),
                  fatalAlreadyHit: hasFatalModeHit(),
                }),
              },
            })
          );
        }

        // Chance hands occasionally earn the stronger anticipation cue. The
        // outcome is known here, but every card remains unclickable until the
        // full cabinet wait has elapsed.
        chanceWaitUntil = Number.NEGATIVE_INFINITY;
        beginCabinetDrawSignals({
          cards: currentBattleResult.cards,
          result: currentBattleResult.result,
          barChance: Boolean(currentBattleResult.barChance),
        });
        // The central store owns the wait deadline so a blackout can cancel it
        // immediately; keeping a second local deadline would leave cards
        // locked after the physical sweep had already been cut.

        // v-Next patch: record outcome (prices the next draw + event log)
        recordDrawOutcome(currentBattleResult.result, {
          cards: currentBattleResult.cards,
          targetSlot: currentBattleResult.targetSlot,
        });

        // Owner 2026-11-29: the magic circle (shown now and then over an Empty hand, sometimes turning into
        // CHANCE) is retired; the Empty-slot attack roll itself is unchanged.
        hideMagicCircle();
        rollChanceIconOverlay(currentBattleResult.cards.includes("Chance"));

        // 0725 SE: a predetermined Chance card teases at 60%. Armed here (the
        // outcome is known) but played when the cards are drawn off the deck,
        // not when they are set to the disk.
        // PRESENTATION ROLL
        pendingChanceUpCue =
          currentBattleResult.cards.includes("Chance") && chance(0.6);

        // A lone Chance symbol wins bonus points (rolled by the turn); a win
        // is revealed on the next draw press, not on the game that earned it.
        const chancePointsWon = turn.chancePointsWon;
        queueChancePointsGain(
          chancePointsWon,
          getCurrentPlayerBattleCard()?.name ?? "R1"
        );

        if (chancePointsWon > 0) {
          addBattleLog(`Chance bonus: +${chancePointsWon}P pending`, "chance");
        }

        const activePlayerCard = getCurrentPlayerBattleCard();
        const evaluation = turn.evaluation;
        const fatalModeWasActive = isFatalModeActive();
        handAttackWon = false;

        addBattleLog(
          `Draw / Target Slot: ${currentBattleResult.targetSlot + 1}`,
          "draw"
        );

        let shouldStopBattleEvaluation = false;
        // A fakeout cycle that pays off on this very hand (read for the spotlights below).
        let cyclePaidOff = false;
        let enemyFatalRoll: FatalPlan["enemy"] = null;
        let playerFatalAttack = false;

        const isTripleBarWin = Boolean(
          currentBattleResult.barChance?.scope === "battle" &&
            currentBattleResult.barChance.outcome === "success"
        );

        if (isTripleBarWin) {
          if (fatalModeWasActive) {
            registerFatalModeHit();
          } else {
            startFatalMode({ guaranteedDefeat: true });
            shouldStopBattleEvaluation = true;
          }
          setGuaranteedFatalBonusType(currentBattleResult.barChance?.bonusType ?? "regular");

          addBattleLog(
            "Triple BAR: attack landed and enemy defeat guaranteed.",
            "success"
          );
        }

        // v-Next patch (feature 3): a hidden win is armed — this game must
        // look 100% ordinary; the crack/glitch fires after the cards reveal.
        if (!shouldStopBattleEvaluation && isResurrectionArmed()) {
          promoteResurrectionToGlitchPending();
          addBattleLog(`Cards: ${currentBattleResult.cards.join(" | ")}`);
          addBattleLog("No attack triggered.");
          shouldStopBattleEvaluation = true;
        }

        const fakeoutTurn = shouldStopBattleEvaluation
          ? null
          : consumeFakeoutTurn(rollFakeoutPresentation);

        if (fakeoutTurn) {
          // Every game starts clean: whatever the previous game presented is
          // gone the moment this draw commits.
          clearAttackFakeoutInserts();
          hideFakeoutChanceReveal();
          hideDefenseChallenge();
          pendingFakeoutDialogue = null;

          // Dialogue game: player insert on flip 1, enemy insert on flip 3.
          const armFakeoutDialogue = () => {
            pendingFakeoutDialogue = {
              card: getCurrentPlayerBattleCard(),
              enemy: getCurrentEnemy(),
              predeterminedSuccess: fakeoutTurn.predeterminedSuccess,
              playerShown: false,
              enemyShown: false,
            };
          };

          if (fakeoutTurn.isPayoffGame) {
            // Payoff game (owner 2026-12-14): the enemy's defense challenge cut
            // replaces the electricity struggle. It starts below, once the
            // outcome is read; the third flip resolves it.
            addBattleLog("Break the Wall Barrier!", "fakeout");
          } else if (fakeoutTurn.presentation === "chanceReveal") {
            const crvCard = getCurrentPlayerBattleCard();
            const crvCast = resolveChanceRevealCast(
              // No card in play means no character to present -- an empty
              // name fails the asset gate below instead of falsely casting
              // UR3, whose frames are the only ones authored so far.
              crvCard?.name ?? "",
              rollChanceRevealColor(fakeoutTurn.predeterminedSuccess)
            );

            // Only present when the frames exist -- there is no fallback
            // visual, so an unauthored pair would otherwise 404 its way to a
            // blank screen and still suppress the other chance presentations.
            if (hasChanceRevealAssets(crvCast.character, crvCast.cardColor)) {
              // This screen is the chance-up presentation for the game: clear
              // the other ones so they don't stack behind it. Both were rolled
              // earlier in this draw, before the presentation was known.
              hideChanceIconOverlay();
              hideMagicCircle();

              showFakeoutChanceReveal(crvCast.character, crvCast.cardColor);
            } else {
              // The card-open cut turning to CHANCE; a card without one gets
              // the dialogue, so the game is never empty.
              const cut = currentBattleResult.barChance ? null : rollChanceOpenCut(
                crvCard?.name ?? "",
                fakeoutTurn.predeterminedSuccess
              );
              if (cut) {
                hideChanceIconOverlay();
                hideMagicCircle();
                showMissFakeCut(cut);
              } else {
                armFakeoutDialogue();
              }
            }
          } else {
            armFakeoutDialogue();
          }

          if (CARD_FSM_DEBUG) {
            console.log(
              `[attack-fakeout] hand#${handGeneration} game${fakeoutTurn.gameNumber}/${fakeoutTurn.buildupGames + 1} ${
                fakeoutTurn.isPayoffGame ? "payoff" : fakeoutTurn.presentation
              }`
            );
          }

          if (BATTLE_LOG_DEBUG) {
            addBattleLog(
              `Fakeout ${fakeoutTurn.gameNumber}/${fakeoutTurn.buildupGames + 1}`,
              "fakeout"
            );
          }
          addBattleLog(`Cards: ${currentBattleResult.cards.join(" | ")}`);

          shouldStopBattleEvaluation = true;

          // Override window. The player has the whole cycle — including the
          // payoff game itself — to overturn a predetermined miss: a hand that
          // lands an attack flips the outcome before it is read below.
          if (!getAttackFakeoutState().predeterminedSuccess) {
            let overrideLanded = false;
            let overrideRate = 0;

            if (evaluation.attackOnTarget || evaluation.attackOffTarget || evaluation.chanceAttack) {
              overrideRate = evaluation.attackOnTarget || evaluation.attackOffTarget
                ? evaluation.attackCardRate
                : evaluation.chanceAttackRate;
              if (!turn.fakeoutOverride) missingTurnRoll(turn, "fakeout override");
              overrideLanded = turn.fakeoutOverride?.success ?? rollAttackAttempt(overrideRate).success;
            }

            if (overrideLanded) {
              overrideFakeoutToSuccess();
              addBattleLog("Attack broke through!", "success");
              logEvent({
                kind: "attackRoll",
                detail: {
                  source: "fakeoutOverride",
                  success: true,
                  tier: getCurrentPlayerBattleCard()?.rarity ?? "R",
                  rate: overrideRate,
                },
              });
            }
          }

          if (fakeoutTurn.isPayoffGame) {
            // Read AFTER the override window so a hit on this very game counts.
            const cycleSucceeded = getAttackFakeoutState().predeterminedSuccess;

            logEvent({
              kind: "fakeoutReveal",
              detail: { variant: "cycle", success: cycleSucceeded },
            });

            // The third flip names the winner (finalizePlacement).
            pendingStruggleWinner = cycleSucceeded ? "player" : "enemy";

            // Lever presentation: the enemy summons its Wall Barrier and the
            // expectation row leans on the outcome decided above (PROVISIONAL).
            showDefenseChallenge({
              level: rollDefenseChallengeLevel(cycleSucceeded),
              success: cycleSucceeded,
              enemyImage: getEnemyFaceoffImage(getCurrentEnemy()?.id),
              enemyName: getEnemyCharacterName(getCurrentEnemy()).label,
            });

            if (cycleSucceeded) {
              cyclePaidOff = true;
              addBattleLog("Attack Success Revealed!", "success");
              clearAttackFakeout();

              startFatalMode();
              addBattleLog("Player Fatal Mode Started!", "success");
            } else {
              addBattleLog("Attack Failed.", "fail");
              clearAttackFakeout();
            }
          }
        }

        // The pip lies ON the table just beyond the bay, so it is placed
        // through the surface mapping rather than as a fixed pixel offset:
        // that gives it the bay's own convergence, and the depth scale plus
        // vertical squash make it read as painted on the tilted surface
        // instead of a circle floating in front of it.
        const TARGET_PIP_GAP_V = 0.055;

        const section = CABINET_TABLE_SECTIONS[currentBattleResult.targetSlot];
        const pipU = (section.leftU + section.rightU) / 2;
        const pipV = Math.max(0.1, section.topV - TARGET_PIP_GAP_V);
        const pipPoint = getTableSurfacePoint(pipU, pipV);
        const pipScale = getTableDepthScale(pipV);

        targetMarker.x = pipPoint.x;
        targetMarker.y = pipPoint.y;
        targetMarker.scale.set(pipScale, pipScale * TABLE_SURFACE_FORESHORTEN);
        targetMarker.visible = true;

        stage.setChildIndex(targetMarker, stage.children.length - 1);

        // Only entry changes. Once active, use the original multi-game
        // escape window and ordinary committed cards, without an entry reroll.
        if (!shouldStopBattleEvaluation) {
          let entered = false;
          const protectedOutcome = pendingEnemyDefeatPresentation !== null || getGuaranteedFatalBonusType() !== null ||
            (isFatalModeActive() && getFatalModeGamesLeft() === 1 && hasFatalModeHit());
          // The player's Fatal Mode owns its games: the enemy's window cannot
          // open inside it. The fuse already stops burning there
          // (handleDrawButtonPress), but a fuse that hit 0 just before the
          // player's window would otherwise light on its first Empty. That
          // stopped evaluation before consumeFatalModeTurn, so the player's
          // turn count froze and the attack movie never moved on.
          if (!isFatalModeActive() && !isEnemyAttackModeActive() && getEnemyAttackCounter() <= 0) {
            if (!turn.enemyFatalEntry) missingTurnRoll(turn, "enemy Fatal entry");
            const roll = turn.enemyFatalEntry ?? rollEnemyFatal(currentBattleResult.result, undefined, protectedOutcome);
            enemyFatalRoll = { ...roll, kind: "entry", shield: null };
            if (roll.attack) { startEnemyAttackMode(); entered = true; }
          }
          if (isEnemyAttackModeActive() && !protectedOutcome) {
            const windowPlan = evaluateCommittedEnemyWindow(currentBattleResult, evaluation, entered);
            if (windowPlan) { enemyFatalRoll = windowPlan; shouldStopBattleEvaluation = true; }
          }
        }

        if (!shouldStopBattleEvaluation && isFatalModeActive()) {
          let fatalHit = isTripleBarWin;

          if (!fatalHit && (evaluation.attackOnTarget || evaluation.attackOffTarget)) {
            if (!turn.fatalAttack) missingTurnRoll(turn, "Fatal Mode attack");
            const attackResult = turn.fatalAttack ?? rollAttackAttempt(evaluation.attackCardRate);
            fatalHit = attackResult.success;
            handAttackWon = attackResult.success && evaluation.attackOnTarget;
            logEvent({
              kind: "attackRoll",
              detail: {
                source: evaluation.attackOnTarget
                  ? "fatalAttackOnTarget"
                  : "fatalAttackOffTarget",
                success: attackResult.success,
                tier: getCurrentPlayerBattleCard()?.rarity ?? "R",
                rate: evaluation.attackCardRate,
              },
            });
          } else if (!fatalHit && evaluation.chanceAttack) {
            if (!turn.fatalAttack) missingTurnRoll(turn, "Fatal Mode Chance attack");
            fatalHit = (turn.fatalAttack ?? rollAttackAttempt(evaluation.chanceAttackRate)).success;
          } else if (!fatalHit) {
            fatalHit =
              currentBattleResult.result === "Bar" ||
              currentBattleResult.result === "Reply" ||
              currentBattleResult.result === "Defense";
          }

          playerFatalAttack = fatalHit;
          if (fatalHit) {
            registerFatalModeHit();
          }

          // 子役 cut-in: its colour is an expectancy for this very hit, so it
          // is rolled from the decision just made (fatalCutInPlan.ts).
          pendingFatalCutIn = rollFatalCutIn(currentBattleResult, fatalHit, fatalChildHitRate(
            activePlayerCard?.name ?? "",
            activePlayerCard?.rarity ?? "R",
            getPlayerWinRateForRound(activePlayerCard?.name ?? "", getCurrentRound())
          ));

          const fatalTurn = consumeFatalModeTurn();

          if (fatalTurn) {
            addBattleLog(
              `Player Fatal Mode Turn ${fatalTurn.turnNumber}`,
              "fakeout"
            );

            addBattleLog(`Cards: ${currentBattleResult.cards.join(" | ")}`);

            shouldStopBattleEvaluation = true;

            if (fatalTurn.finished) {
              if (fatalTurn.enemyDefeated) {
                playerFatalAttack = true;
                if (getGuaranteedFatalBonusType()) {
                  handleEnemyDefeated(
                    "barChance",
                    getGuaranteedFatalBonusType()
                  );
                  setGuaranteedFatalBonusType(null);
                } else {
                  handleEnemyDefeated();
                }
              } else {
                setGuaranteedFatalBonusType(null);
                addBattleLog("Enemy Survived!", "fail");
                startEnemyAttackMode();
              }
            }
          }
        }

        if (!shouldStopBattleEvaluation) {
          addBattleLog(`Cards: ${currentBattleResult.cards.join(" | ")}`);

          let attackAttemptSuccess = false;
          let attackRollSource = "";

          if (evaluation.attackOnTarget || evaluation.attackOffTarget) {
            addBattleLog(
              `Attack ${evaluation.attackOnTarget ? "on" : "off"} target: ${evaluation.attackCardRate}%`,
              "draw"
            );
            addBattleLog("Attack Attempt!");

            if (!turn.attack) missingTurnRoll(turn, "attack");
            const attackResult = turn.attack ?? rollAttackAttempt(evaluation.attackCardRate);
            attackAttemptSuccess = attackResult.success;
            attackRollSource = evaluation.attackOnTarget
              ? "attackCardOnTarget"
              : "attackCardOffTarget";
            handAttackWon = attackAttemptSuccess && evaluation.attackOnTarget;
          } else if (evaluation.chanceAttack) {
            addBattleLog(
              `Chance Drawn: ${evaluation.chanceAttackRate}% attack chance`,
              "chance"
            );

            addBattleLog("Attack Attempt!");

            if (!turn.attack) missingTurnRoll(turn, "Chance attack");
            const attackResult = turn.attack ?? rollAttackAttempt(evaluation.chanceAttackRate);
            attackAttemptSuccess = attackResult.success;
            attackRollSource = "chance";
          } else if (evaluation.emptySlotAttack) {
            // v-Next patch (feature 1): an Empty target slot rolls for an
          // attack attempt at the active card's tier rate (R10/SR20/SSR30/UR40).
            if (!turn.attack) missingTurnRoll(turn, "Empty-slot attack");
            const attackResult = turn.attack ?? rollAttackAttempt(
              evaluation.emptySlotAttackRate
            );
            attackAttemptSuccess = attackResult.success;
            attackRollSource = "emptySlot";

            if (attackAttemptSuccess) {
              armMagicCircleChanceText();
              addBattleLog("Attack Attempt!");
            }
          }

          if (attackRollSource) {
            logEvent({
              kind: "attackRoll",
              detail: {
                source: attackRollSource,
                success: attackAttemptSuccess,
                tier: getCurrentPlayerBattleCard()?.rarity ?? "R",
                rate:
                  attackRollSource === "emptySlot"
                    ? evaluation.emptySlotAttackRate
                    : attackRollSource === "chance"
                      ? evaluation.chanceAttackRate
                      : evaluation.attackCardRate,
              },
            });
          }

          // Empty-slot FAILS stay silent (the roll is invisible); everything
          // else feeds the presentation lottery below.
          const presentAttempt =
            evaluation.attackAttempt &&
            !(attackRollSource === "emptySlot" && !attackAttemptSuccess);

          if (presentAttempt) {
            const currentFakeout = getAttackFakeoutState();

            if (currentFakeout.active && attackAttemptSuccess) {
              addBattleLog("Attack broke through!", "success");
              overrideFakeoutToSuccess();
            } else {
              // Every presented attempt arms the same cycle: buildup games,
              // then the payoff game. There is no cycle-shape lottery — the
              // only roll is which presentation each buildup game shows.
              clearAttackFakeoutInserts();
              hideFakeoutChanceReveal();
              startAttackFakeout(attackAttemptSuccess);

              // The same cut a miss plays, opening to CHANCE instead: until the
              // third flip the player cannot tell which it is.
              if (!currentBattleResult.barChance && chance(patchConfig.fakeout.chanceOpenOnAttempt)) {
                const cut = rollChanceOpenCut(
                  getCurrentPlayerBattleCard()?.name ?? "",
                  attackAttemptSuccess
                );
                if (cut) {
                  hideChanceIconOverlay();
                  hideMagicCircle();
                  showMissFakeCut(cut);
                }
              }

              if (BATTLE_LOG_DEBUG) {
                addBattleLog(
                  attackAttemptSuccess
                    ? "Attack predetermined: SUCCESS"
                    : "Attack predetermined: FAIL"
                );
              }
            }
          }

          if (!presentAttempt) {
            addBattleLog("No attack triggered.");

            // Miss-draw fakes (owner 2026-12-14): a plain miss sometimes
            // plays a fake so the game is not dead air. Decides nothing.
            const plainMiss =
              !getAttackFakeoutState().active &&
              !isFatalModeActive() &&
              !isEnemyAttackModeActive() &&
              pendingEnemyDefeatPresentation === null &&
              getBonusModeState().phase === null;

            if (plainMiss) {
              const missCard = getCurrentPlayerBattleCard();
              const missFake = rollMissFake(missCard?.name ?? "");

              // Pachislot timing (owner 2026-12-14): a fake fires at lever-on
              // (this draw press) or on the first flip. A cut starts now and
              // opens its card on the third flip (releaseMissFakeCut).
              if (missFake && isMissFakeCut(missFake)) {
                const cut = getMissFakeCut(missCard?.name ?? "", missFake);
                if (cut) showMissFakeCut(cut);
              } else if (missFake) {
                const camera = {
                  side: (missFake === "allyCamera" ? "player" : "enemy") as
                    | "player"
                    | "enemy",
                  withLine: rollMissFakeCameraLine(),
                  card: missCard,
                  enemy: getCurrentEnemy(),
                };
                if (rollMissFakeCameraAtLever()) {
                  missFakeInsertShown = true;
                  showMissFakeInsert(camera);
                } else {
                  pendingMissFakeCamera = camera;
                }
              }

              if (missFake && BATTLE_LOG_DEBUG) {
                addBattleLog(`Miss fake: ${missFake}`, "fakeout");
              }
            }
          }
        }

        // 0725 SE: this draw is predetermined to defeat the enemy — 25%
        // chance of a vibration tease as the cards set onto the disk.
        // PRESENTATION ROLL
        if (pendingEnemyDefeatPresentation && chance(0.25)) {
          playSfx("vibration");
        }

        if (
          pendingEnemyDefeatPresentation &&
          (fatalModeWasActive || isTripleBarWin)
        ) {
          armFatalWinCabinetSignal();
          notifyCabinetProgress("set");
        }

        if (enemyFatalRoll || playerFatalAttack || pendingEnemyDefeatPresentation) {
          commitFatalPlan({ id: [getCurrentRound(), getGameCount(), handGeneration].join(":"),
            enemyKey: getCurrentRound() + ":" + getCurrentEnemy()?.id, playerIndex: getPlayerBattleCardIndex(),
            enemy: enemyFatalRoll, playerAttack: playerFatalAttack,
            enemyDefeat: pendingEnemyDefeatPresentation, result: currentBattleResult, settledSlots, tripleDefenseGrade: pendingTripleDefenseGrade });
          saveBattleSession(buildBattleSnapshot());
        }
        // The cabinet spotlights (owner 2026-11-23). Rolled once the hand and its attack roll are
        // settled; "won" is everything that has already won internally, including a fakeout cycle
        // that looks ordinary but is predetermined to succeed.
        if (cabinetMode) {
          const fakeout = getAttackFakeoutState();
          const internalWin = isTripleBarWin || playerFatalAttack || cyclePaidOff ||
            Boolean(pendingEnemyDefeatPresentation) || (fakeout.active && fakeout.predeterminedSuccess);
          planDrawLamp(rollSpotlightPlan(currentBattleResult, internalWin));
        }
        drawCardsFromHolder();
      };

      // Diagonal light sweep across the settled hand (celebration beat for
      // an all-identical hand or any hand holding a Chance card). Purely
      // visual: builds a white gradient band, masks it to each card, and
      // slides it corner-to-corner with a slight stagger.
      let shineTexture: Texture | null = null;

      const getShineTexture = () => {
        if (shineTexture) return shineTexture;

        const canvas = document.createElement("canvas");
        canvas.width = 256;
        canvas.height = 256;
        const ctx = canvas.getContext("2d");
        if (!ctx) return null;

        const gradient = ctx.createLinearGradient(0, 0, 256, 0);
        gradient.addColorStop(0, "rgba(255,255,255,0)");
        gradient.addColorStop(0.42, "rgba(255,255,255,0.55)");
        gradient.addColorStop(0.5, "rgba(255,255,255,1)");
        gradient.addColorStop(0.58, "rgba(255,255,255,0.55)");
        gradient.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, 256, 256);

        shineTexture = Texture.from(canvas);
        return shineTexture;
      };

      const runTableShineSweep = () => {
        const texture = getShineTexture();
        if (!texture) return;

        const alive = aliveGuard();

        drawCards.forEach((card, index) => {
          if (!card.visible || card.parent !== stage) return;

          handTimeout(() => {
            if (!alive()) return;

            if (cabinetMode && card instanceof PerspectiveMesh) {
              const band = new PerspectiveMesh({
                texture,
                verticesX: 6,
                verticesY: 10,
              });
              band.blendMode = "add";
              band.alpha = 0;
              band.eventMode = "none";
              stage.addChild(band);

              const sweepStart = performance.now();
              const sweepDuration = 460;
              const cardQuad = landedCardQuads[index];

              const sweepTicker = () => {
                const progress = Math.min(
                  1,
                  (performance.now() - sweepStart) / sweepDuration
                );
                const travel = -0.22 + progress * 1.44;
                const sweepQuad = getPerspectiveSweepQuad(cardQuad, travel);

                if (sweepQuad) {
                  band.visible = true;
                  band.alpha = Math.sin(progress * Math.PI) * 0.72;
                  setMeshQuad(band, sweepQuad);
                } else {
                  band.visible = false;
                }

                if (progress >= 1 || !alive()) {
                  pixiApp.ticker.remove(sweepTicker);
                  stage.removeChild(band);
                  band.destroy();
                }
              };

              pixiApp.ticker.add(sweepTicker);
              return;
            }

            const w = card.width;
            const h = card.height;
            const cornerRadius = w * (9 / 136);

            const sweepContainer = new Container();
            sweepContainer.x = card.x;
            sweepContainer.y = card.y;

            const sweepMask = new Graphics()
              .roundRect(-w / 2, -h / 2, w, h, cornerRadius)
              .fill(0xffffff);

            const band = new Sprite(texture);
            band.anchor.set(0.5);
            band.width = w * 0.9;
            band.height = h * 2.6;
            band.rotation = -0.5;
            band.blendMode = "add";
            band.alpha = 0.9;
            band.x = -w * 1.1;

            sweepContainer.addChild(band, sweepMask);
            band.mask = sweepMask;
            stage.addChild(sweepContainer);

            const sweepStart = performance.now();
            const sweepDuration = 360;

            const sweepTicker = () => {
              const progress = Math.min(
                1,
                (performance.now() - sweepStart) / sweepDuration
              );

              band.x = -w * 1.1 + progress * w * 2.2;

              if (progress >= 1 || !alive()) {
                pixiApp.ticker.remove(sweepTicker);
                stage.removeChild(sweepContainer);
                sweepContainer.destroy({ children: true });
              }
            };

            pixiApp.ticker.add(sweepTicker);
          }, index * 70);
        });
      };

      const runHolderElectricity = (
        cardQuad: Quad,
        alive: AnimationGuard
      ) => {
        const electricity = new Graphics();
        electricity.blendMode = "add";
        electricity.eventMode = "none";
        addUnderCards(electricity);
        const electricityStart = performance.now();
        let lastRedraw = -1;
        const corners = [
          { x: cardQuad[0], y: cardQuad[1] },
          { x: cardQuad[2], y: cardQuad[3] },
          { x: cardQuad[4], y: cardQuad[5] },
          { x: cardQuad[6], y: cardQuad[7] },
        ];

        const pointOnEdge = (edge: number, t: number) => {
          const a = corners[edge % 4];
          const b = corners[(edge + 1) % 4];
          return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
        };

        const electricityTicker = () => {
          const elapsed = performance.now() - electricityStart;
          const progress = Math.min(1, elapsed / 600);
          const redraw = Math.floor(elapsed / 65);
          if (redraw !== lastRedraw) {
            lastRedraw = redraw;
            electricity.clear();
            for (let arc = 0; arc < 7; arc += 1) {
              const edge = (arc + redraw) % 4;
              const start = pointOnEdge(edge, (arc * 0.23 + redraw * 0.11) % 1);
              const end = pointOnEdge(
                edge,
                Math.min(1, ((arc * 0.23 + redraw * 0.11) % 1) + 0.22)
              );
              electricity.moveTo(start.x, start.y);
              for (let step = 1; step <= 4; step += 1) {
                const t = step / 4;
                const jitter = step === 4 ? 0 : (Math.random() - 0.5) * 12;
                electricity.lineTo(
                  start.x + (end.x - start.x) * t + jitter,
                  start.y + (end.y - start.y) * t - jitter * 0.45
                );
              }
              electricity.stroke({
                width: 3,
                color: 0xc9f7ff,
                alpha: (1 - progress) * 0.45,
              });
              electricity.stroke({
                width: 1.2,
                color: 0xffffff,
                alpha: (1 - progress) * 0.95,
              });
            }
          }

          if (progress >= 1 || !alive()) {
            pixiApp.ticker.remove(electricityTicker);
            if (electricity.parent === stage) stage.removeChild(electricity);
            electricity.destroy();
          }
        };
        pixiApp.ticker.add(electricityTicker);
      };

      // One-second white holder shockwave with a 60%-strength echo. Both fronts
      // and the short electrical arcs are derived from the holder quad, so the
      // effect shares the table's vanishing point instead of reading as a flat
      // screen-space oval. The fronts keep the shape of the card's frame
      // (owner, 2026-11-17: no round waves); the far side is the fainter.
      const runChanceImpactWave = (cardIndex: number) => {
        const alive = aliveGuard();
        const card = drawCards[cardIndex];
        const cardQuad = landedCardQuads[cardIndex];

        [0, 120].forEach((delayMs, ring) => {
          handTimeout(() => {
            if (!alive() || !card.visible) return;

            const wave = new Graphics();
            wave.blendMode = "add";
            wave.eventMode = "none";
            addUnderCards(wave);

            const waveStart = performance.now();
            const waveDuration = 1000;

            const waveTicker = () => {
              const progress = Math.min(
                1,
                (performance.now() - waveStart) / waveDuration
              );
              const eased = 1 - Math.pow(1 - progress, 2);

              // From the card's frame out to about twice its size.
              const scale = 1.02 + eased * (ring === 0 ? 1.05 : 0.8);
              const fade = 1 - progress;
              const frame = getPerspectiveRoundedFrame(cardQuad, scale);

              // See-through rather than solid white (owner, 2026-11-17).
              wave.clear();
              const strength = ring === 0 ? 1 : 0.6;
              wave.poly(flatPoints(frame.loop), true).stroke({
                width: Math.max(2, 13 * fade),
                color: 0xffffff,
                alpha: fade * strength * 0.22,
                join: "round",
              });
              wave.poly(flatPoints(frame.far), false).stroke({
                width: Math.max(1, 4 * fade),
                color: 0xe9fbff,
                alpha: fade * strength * 0.38,
                join: "round",
                cap: "round",
              });
              wave.poly(flatPoints(frame.near), false).stroke({
                width: Math.max(1.5, 7 * fade),
                color: 0xffffff,
                alpha: fade * strength * 0.5,
                join: "round",
                cap: "round",
              });

              if (progress >= 1 || !alive()) {
                pixiApp.ticker.remove(waveTicker);
                stage.removeChild(wave);
                wave.destroy();
              }
            };

            pixiApp.ticker.add(waveTicker);
          }, delayMs);
        });
        runHolderElectricity(cardQuad, alive);
      };

      // Correct-target Attack interaction. The socket follows the table plane,
      // while the sword remains upright to the player like a projected sign.
      const runAttackTargetInteraction = (
        cardIndex: number,
        preview?: { quad: Quad; stillAt?: number }
      ) => {
        const alive = aliveGuard();
        const cardQuad = preview?.quad ?? landedCardQuads[cardIndex];
        const center = getQuadCenter(cardQuad);
        const topWidth = Math.hypot(
          cardQuad[2] - cardQuad[0],
          cardQuad[3] - cardQuad[1]
        );
        const bottomWidth = Math.hypot(
          cardQuad[4] - cardQuad[6],
          cardQuad[5] - cardQuad[7]
        );
        const cardWidth = (topWidth + bottomWidth) * 0.5;

        clearAttackTargetGlow();
        const persistentGlowLayer = new Container();
        persistentGlowLayer.eventMode = "none";
        const socketHalo = new Graphics();
        socketHalo.blendMode = "add";
        socketHalo.filters = [new BlurFilter({ strength: 7, quality: 3 })];
        const socketGlow = new Graphics();
        socketGlow.blendMode = "add";
        persistentGlowLayer.addChild(socketHalo, socketGlow);
        addUnderCards(persistentGlowLayer);
        attackTargetGlowLayer = persistentGlowLayer;

        const expandedQuad = (scale: number): Quad => {
          const points = [...cardQuad] as Quad;
          for (let index = 0; index < points.length; index += 2) {
            points[index] = center.x + (points[index] - center.x) * scale;
            points[index + 1] =
              center.y + (points[index + 1] - center.y) * scale;
          }
          return points;
        };

        // Socket: a soft crimson halo under a crisp gold line, with bracket
        // marks on the corners. The halo is blurred rather than stacked from
        // hard strokes, which is what stops it reading as a drawn outline.
        socketHalo.poly(expandedQuad(1.07), true).stroke({
          width: 14,
          color: 0xd81e08,
          alpha: 0.85,
        });
        socketGlow.poly(expandedQuad(1.045), true).stroke({
          width: 3.2,
          color: 0xff5a1a,
          alpha: 0.55,
        });
        socketGlow.poly(expandedQuad(1.03), true).stroke({
          width: 1.2,
          color: 0xffe9b0,
          alpha: 1,
        });
        const bracket = expandedQuad(1.12);
        for (let corner = 0; corner < 4; corner += 1) {
          const at = (index: number) => {
            const wrapped = ((index % 4) + 4) % 4;
            return { x: bracket[wrapped * 2], y: bracket[wrapped * 2 + 1] };
          };
          const here = at(corner);
          const before = at(corner - 1);
          const after = at(corner + 1);
          socketGlow
            .moveTo(
              here.x + (before.x - here.x) * 0.16,
              here.y + (before.y - here.y) * 0.16
            )
            .lineTo(here.x, here.y)
            .lineTo(
              here.x + (after.x - here.x) * 0.16,
              here.y + (after.y - here.y) * 0.16
            )
            .stroke({ width: 2, color: 0xfff1c8, alpha: 0.95, join: "miter" });
        }

        // The strike itself: a blade drops point-first onto the card, lands
        // with a flash and a shock ring that runs out along the table, holds
        // while a glint travels down it, then burns away upward into embers.
        const layer = new Container();
        layer.eventMode = "none";
        // stays over the cabinet's 3D table cards even when a later card is raised above it (placeLayer3d)
        layer.label = OVER_TABLE_CARDS;
        stage.addChild(layer);
        stage.setChildIndex(layer, stage.children.length - 1);

        const additive = (blur = 0) => {
          const graphics = new Graphics();
          graphics.blendMode = "add";
          if (blur > 0) {
            graphics.filters = [new BlurFilter({ strength: blur, quality: 3 })];
          }
          return graphics;
        };

        const rings = additive();
        const pillar = additive(6);
        const embers = additive();
        const flash = additive(12);
        const flashCore = additive();
        // The blade and its embers stand over the card; its light, the flash
        // and the rings running out over the table, lie under the cards.
        const under = layerUnderCards();
        under.addChild(rings, pillar);

        // The blade lands on the near half of the card, which leaves it the
        // most headroom, and it may not rise past the far edge of the felt:
        // above that the cabinet frame covers the stage.
        const strike = {
          x: center.x + ((cardQuad[4] + cardQuad[6]) * 0.5 - center.x) * 0.5,
          y: center.y + ((cardQuad[5] + cardQuad[7]) * 0.5 - center.y) * 0.5,
        };
        const feltTop = getTableSurfacePoint(
          0.5,
          patchConfig.reelMechanics.flash.trace.minV
        ).y;

        // Sword space: the point is the origin and the sword stands above it.
        const sword = new Container();
        // Sized to the card, but never taller than the room above it: the
        // stage ends not far over the table, and a sword cut off at the hilt
        // reads as a mistake.
        const swordScale = Math.min(
          (cardWidth * 1.08) / 110,
          Math.max(0.4, (strike.y - feltTop) / 172)
        );
        const swordGlow = additive(7);
        const swordBody = additive();
        const glint = additive();
        sword.addChild(swordGlow, swordBody, glint);
        sword.x = strike.x;
        layer.addChild(sword, embers);
        under.addChild(flash, flashCore);

        const BLADE_TOP = -118;
        const bladeOutline = [0, 0, -6, -18, -7, BLADE_TOP, 7, BLADE_TOP, 6, -18];
        const guard = [
          -36, -116, -27, -125, -9, -122, 0, -127, 9, -122, 27, -125, 36, -116,
          27, -117.5, 9, -116, 0, -112.5, -9, -116, -27, -117.5,
        ];

        const drawSword = (alpha: number) => {
          swordGlow.clear();
          swordGlow.poly(bladeOutline, true).fill({ color: 0xff2a0a, alpha: alpha * 0.9 });
          swordGlow.poly(bladeOutline, true).stroke({ width: 9, color: 0xff2a0a, alpha: alpha * 0.8 });
          swordGlow.poly(guard, true).stroke({ width: 8, color: 0xff3a10, alpha: alpha * 0.7 });

          swordBody.clear();
          // Two bevels, lit from the left, so the blade has a ridge.
          swordBody
            .poly([0, 0, -6, -18, -7, BLADE_TOP, 0, BLADE_TOP], true)
            .fill({ color: 0xffd58a, alpha: alpha * 0.95 });
          swordBody
            .poly([0, 0, 6, -18, 7, BLADE_TOP, 0, BLADE_TOP], true)
            .fill({ color: 0xd9381c, alpha: alpha * 0.9 });
          swordBody
            .moveTo(0, -8)
            .lineTo(0, BLADE_TOP + 4)
            .stroke({ width: 1.1, color: 0xffffff, alpha: alpha * 0.9 });
          swordBody
            .poly(bladeOutline, true)
            .stroke({ width: 0.7, color: 0xfff3cf, alpha: alpha * 0.95, join: "miter" });
          // Crossguard, grip and pommel.
          swordBody.poly(guard, true).fill({ color: 0xffc04a, alpha: alpha * 0.95 });
          swordBody
            .poly(guard, true)
            .stroke({ width: 0.6, color: 0xfff6dc, alpha: alpha * 0.9 });
          swordBody
            .roundRect(-3.2, -154, 6.4, 28, 2)
            .fill({ color: 0xa81808, alpha: alpha * 0.9 });
          for (let wrap = 0; wrap < 5; wrap += 1) {
            const y = -150 + wrap * 5.2;
            swordBody
              .moveTo(-3.2, y)
              .lineTo(3.2, y + 2.4)
              .stroke({ width: 0.8, color: 0xffcf6a, alpha: alpha * 0.85 });
          }
          swordBody
            .poly([0, -168, 5.5, -160, 0, -152, -5.5, -160], true)
            .fill({ color: 0xffc04a, alpha: alpha * 0.95 });
          swordBody.circle(0, -160, 2.1).fill({ color: 0xffffff, alpha });
        };

        // Embers are seeded once and then only move, so they drift instead of
        // re-rolling every frame.
        const emberSeeds = Array.from({ length: 40 }, (_, index) => {
          const angle = -Math.PI * (0.08 + Math.random() * 0.84);
          const speed = cardWidth * (0.5 + Math.random() * 1.3);
          return {
            x: (Math.random() - 0.5) * cardWidth * 0.5,
            y: (Math.random() - 0.5) * cardWidth * 0.18,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            life: 0.45 + Math.random() * 0.55,
            size: 0.9 + Math.random() * 1.7,
            color: index % 5 === 0 ? 0xffffff : index % 2 === 0 ? 0xffc85a : 0xff4a14,
          };
        });

        const startedAt = performance.now();
        const durationMs = 1250;
        const IMPACT = 0.16;
        const DISSOLVE_FROM = 0.64;

        const interactionTicker = () => {
          const progress = preview?.stillAt ?? Math.min(
            1,
            (performance.now() - startedAt) / durationMs
          );
          const fall = Math.min(1, progress / IMPACT);
          const sinceImpact = Math.max(0, (progress - IMPACT) / (1 - IMPACT));
          const dissolve = Math.max(0, (progress - DISSOLVE_FROM) / (1 - DISSOLVE_FROM));
          const landed = progress >= IMPACT;

          // Plunge: accelerating drop, stretched along its travel.
          const drop = (1 - fall * fall) * -cardWidth * 0.9;
          sword.y = strike.y + drop - dissolve * cardWidth * 0.14;
          sword.scale.set(
            swordScale * (1 - dissolve * 0.35),
            swordScale * (landed ? 1 : 1.3 - fall * 0.3)
          );
          drawSword(Math.min(1, fall * 1.6) * (1 - dissolve) ** 1.5);

          glint.clear();
          const sweep = (progress - 0.26) / 0.26;
          if (sweep > 0 && sweep < 1) {
            const y = BLADE_TOP + 6 + (-(BLADE_TOP + 12)) * sweep;
            const strength = Math.sin(sweep * Math.PI);
            glint
              .poly([-16, y, 0, y - 1.6, 16, y, 0, y + 1.6], true)
              .fill({ color: 0xffffff, alpha: strength });
            glint
              .poly([-1.2, y - 12, 0, y, 1.2, y - 12, 0, y + 12], true)
              .fill({ color: 0xffffff, alpha: strength * 0.8 });
          }

          rings.clear();
          pillar.clear();
          flash.clear();
          flashCore.clear();
          embers.clear();

          if (landed) {
            // Shock rings travel out along the table plane, in the card's own
            // perspective.
            [0, 0.12].forEach((lag, ringIndex) => {
              const local = Math.min(1, Math.max(0, (sinceImpact - lag) / 0.42));
              if (local <= 0 || local >= 1) return;
              const eased = 1 - (1 - local) ** 3;
              rings.poly(expandedQuad(1.05 + eased * (ringIndex ? 0.75 : 1.25)), true).stroke({
                width: 0.6 + (1 - eased) * 3.4,
                color: ringIndex ? 0xff4a14 : 0xffe2a0,
                alpha: (1 - eased) * 0.95,
              });
            });

            const beam = Math.max(0, 1 - sinceImpact / 0.6);
            if (beam > 0) {
              const height = cardWidth * 2.3;
              pillar
                .rect(strike.x - 3 - beam * 7, strike.y - height, 6 + beam * 14, height)
                .fill({ color: 0xff4a14, alpha: beam * 0.5 });
              pillar
                .rect(strike.x - 1.5, strike.y - height, 3, height)
                .fill({ color: 0xfff1d0, alpha: beam * 0.8 });
            }

            const burst = Math.min(1, sinceImpact / 0.22);
            if (burst < 1) {
              const fade = (1 - burst) ** 2;
              flash
                .circle(strike.x, strike.y, cardWidth * (0.18 + burst * 0.75))
                .fill({ color: 0xff7a2a, alpha: fade * 0.6 });
              flashCore
                .circle(strike.x, strike.y, cardWidth * (0.07 + burst * 0.1))
                .fill({ color: 0xffffff, alpha: fade });
              for (let ray = 0; ray < 10; ray += 1) {
                const angle = (ray / 10) * Math.PI * 2 + 0.3;
                const reach = cardWidth * (0.35 + burst * 1.05) * (ray % 2 ? 0.62 : 1);
                // Flattened vertically so the star lies with the table.
                const tipX = strike.x + Math.cos(angle) * reach;
                const tipY = strike.y + Math.sin(angle) * reach * 0.42;
                const nx = -Math.sin(angle) * cardWidth * 0.022;
                const ny = Math.cos(angle) * cardWidth * 0.022 * 0.42;
                flashCore
                  .poly([strike.x + nx, strike.y + ny, tipX, tipY, strike.x - nx, strike.y - ny], true)
                  .fill({ color: 0xfff1c8, alpha: fade * 0.9 });
              }
            }

            emberSeeds.forEach((seed) => {
              const age = sinceImpact / seed.life;
              if (age >= 1) return;
              // Fast out of the strike, then slowing as they rise.
              const travel = 1 - (1 - age) ** 2;
              const x = strike.x + seed.x + seed.vx * travel * seed.life;
              const y = strike.y + seed.y + seed.vy * travel * seed.life - age * cardWidth * 0.25;
              const length = seed.size * (1.5 + (1 - age) * 3.5);
              const heading = Math.atan2(seed.vy, seed.vx);
              const dx = Math.cos(heading) * length;
              const dy = Math.sin(heading) * length;
              const wx = -Math.sin(heading) * seed.size * 0.5;
              const wy = Math.cos(heading) * seed.size * 0.5;
              embers
                .poly([x - dx, y - dy, x + wx, y + wy, x + dx * 0.4, y + dy * 0.4, x - wx, y - wy], true)
                .fill({ color: seed.color, alpha: (1 - age) ** 1.4 });
            });
          }

          if (preview?.stillAt !== undefined) return;

          if (progress >= 1 || !alive()) {
            pixiApp.ticker.remove(interactionTicker);
            dropLayer(layer);
            dropLayer(under);
          }
        };

        // Dev still: one frame held on screen, then cleaned up.
        if (preview?.stillAt !== undefined) {
          interactionTicker();
          pixiApp.render();
          window.setTimeout(() => {
            dropLayer(layer);
            dropLayer(under);
            if (attackTargetGlowLayer === persistentGlowLayer) clearAttackTargetGlow();
          }, 5000);
          return;
        }

        pixiApp.ticker.add(interactionTicker);
      };

      // Dev-only: `__attackFxPreview(slot, stillAt)` runs the strike on a card
      // bay without needing an Attack to land there. `stillAt` (0..1) holds
      // one frame instead of playing it.
      if (process.env.NODE_ENV !== "production" && typeof window !== "undefined") {
        (
          window as Window & { __attackFxPreview?: (slot?: number, stillAt?: number) => string }
        ).__attackFxPreview = (slot = 1, stillAt?: number) => {
          const section = CABINET_TABLE_SECTIONS[slot] ?? CABINET_TABLE_SECTIONS[1];
          const corner = (u: number, v: number) => {
            const point = getTableSurfacePoint(u, v);
            return [point.x, point.y];
          };
          const quad = [
            ...corner(section.leftU, section.topV),
            ...corner(section.rightU, section.topV),
            ...corner(section.rightU, section.bottomV),
            ...corner(section.leftU, section.bottomV),
          ] as Quad;
          runAttackTargetInteraction(slot, { quad, stillAt });
          return `attack fx @ slot ${slot}`;
        };
      }

      // Triple Defense table response. The hologram is deliberately upright
      // while its base ellipse follows the table plane, matching the physical
      // relationship used by the Attack sword interaction.
      const runDefenseShieldTableInteraction = (
        grade: DefenseShieldGrade,
        transferToPlayer: boolean
      ) => {
        const alive = aliveGuard();
        const center = getTableSurfacePoint(0.5, 0.48);
        const baseQuad = landedCardQuads[1];
        const layer = new Container();
        layer.eventMode = "none";
        stage.addChild(layer);
        stage.setChildIndex(layer, stage.children.length - 1);

        // The shield stands over the table; the light it throws on the felt
        // lies under the cards.
        const under = layerUnderCards();
        const groundLight = new Graphics();
        groundLight.blendMode = "add";
        under.addChild(groundLight);

        const bloom = new Graphics();
        bloom.blendMode = "add";
        const shield = new Graphics();
        shield.blendMode = "add";
        const scan = new Graphics();
        scan.blendMode = "add";
        const shieldGroup = new Container();
        shieldGroup.x = center.x;
        shieldGroup.y = center.y - 88;
        shieldGroup.addChild(bloom, shield, scan);
        layer.addChild(shieldGroup);

        const shieldPath = [
          0, -92,
          74, -62,
          68, 12,
          50, 56,
          0, 92,
          -50, 56,
          -68, 12,
          -74, -62,
        ];

        bloom.poly(shieldPath, true).fill({ color: 0x249cff, alpha: 0.22 });
        bloom.poly(shieldPath, true).stroke({
          width: 18,
          color: 0x2ba9ff,
          alpha: 0.25,
        });
        shield.poly(shieldPath, true).fill({ color: 0x0a4b8b, alpha: 0.36 });
        shield.poly(shieldPath, true).stroke({
          width: 7,
          color: 0x7ed8ff,
          alpha: 0.96,
        });
        shield
          .poly([0, -72, 50, -51, 46, 8, 33, 40, 0, 65, -33, 40, -46, 8, -50, -51], true)
          .stroke({ width: 2.5, color: 0xd9f7ff, alpha: 0.8 });
        shield
          .moveTo(0, -71)
          .lineTo(0, 66)
          .stroke({ width: 2, color: 0x6acbff, alpha: 0.5 });

        let transferStarted = false;
        const startedAt = performance.now();
        const durationMs = 980;
        const ticker = () => {
          const elapsed = performance.now() - startedAt;
          const progress = Math.min(1, elapsed / durationMs);
          const dissolve = Math.max(0, (progress - 0.56) / 0.44);
          const pulse = 1 + Math.sin(elapsed / 68) * 0.022;

          shieldGroup.scale.set(pulse * (1 - dissolve * 0.14));
          shieldGroup.alpha = 1 - dissolve;

          groundLight.clear();
          groundLight
            .poly(getPerspectiveEllipsePoints(baseQuad, 2.25, 0.42, 0.48), true)
            .stroke({
              width: 12 - dissolve * 7,
              color: 0x289eff,
              alpha: (1 - dissolve) * 0.32,
            });
          groundLight
            .poly(getPerspectiveEllipsePoints(baseQuad, 1.75, 0.3, 0.48), true)
            .stroke({
              width: 3,
              color: 0xdaf8ff,
              alpha: (1 - dissolve) * 0.78,
            });

          scan.clear();
          const scanY = -76 + ((elapsed / 40) % 1) * 146;
          scan
            .rect(-51, scanY, 102, 3)
            .fill({ color: 0xdfffff, alpha: (1 - dissolve) * 0.56 });

          if (transferToPlayer && !transferStarted && progress >= 0.56) {
            transferStarted = true;
            revealDefenseShield(grade);
          }

          if (progress >= 1 || !alive()) {
            pixiApp.ticker.remove(ticker);
            dropLayer(layer);
            dropLayer(under);
          }
        };

        pixiApp.ticker.add(ticker);
      };

      // Reply is an informational result, so its table response stays small:
      // 3-5 silent white sparks at random positions on the outer frame. The
      // positions are sampled in table-space, keeping the side sparks aligned
      // with the same vanishing point as the physical frame artwork.
      const runReplyFrameSparks = () => {
        const alive = aliveGuard();
        const sparkCount = 3 + Math.floor(Math.random() * 3);
        const startedAt = performance.now();
        const durationMs = 300;
        const sparkLifeMs = 105;

        const sparks = Array.from({ length: sparkCount }, (_, index) => {
          const edge = Math.floor(Math.random() * 4);
          const edgePosition = 0.1 + Math.random() * 0.8;
          const uv =
            edge === 0
              ? { u: edgePosition, v: 0.035 }
              : edge === 1
                ? { u: 0.975, v: edgePosition }
                : edge === 2
                  ? { u: edgePosition, v: 0.955 }
                  : { u: 0.025, v: edgePosition };
          const point = getTableSurfacePoint(uv.u, uv.v);

          return {
            x: point.x,
            y: point.y,
            startMs: index * 28 + Math.random() * 78,
            rotation: Math.random() * Math.PI * 2,
            size: 7 + Math.random() * 5,
            seed: Math.random() * 10,
          };
        });

        const graphics = new Graphics();
        graphics.blendMode = "add";
        graphics.eventMode = "none";
        addUnderCards(graphics);

        let redrawFrame = -1;
        const ticker = () => {
          const elapsed = performance.now() - startedAt;
          const nextFrame = Math.floor(elapsed / 24);

          if (nextFrame !== redrawFrame) {
            redrawFrame = nextFrame;
            graphics.clear();

            sparks.forEach((spark) => {
              const age = elapsed - spark.startMs;
              if (age < 0 || age > sparkLifeMs) return;

              const life = age / sparkLifeMs;
              const alpha = Math.sin(life * Math.PI);
              const rayCount = 4 + ((redrawFrame + Math.floor(spark.seed)) % 3);

              for (let ray = 0; ray < rayCount; ray += 1) {
                const angle =
                  spark.rotation +
                  (ray / rayCount) * Math.PI * 2 +
                  (Math.random() - 0.5) * 0.34;
                const inner = spark.size * 0.15;
                const outer = spark.size * (0.7 + Math.random() * 0.65);
                const mid = (inner + outer) * 0.52;
                const bend = (Math.random() - 0.5) * spark.size * 0.42;

                graphics
                  .moveTo(
                    spark.x + Math.cos(angle) * inner,
                    spark.y + Math.sin(angle) * inner
                  )
                  .lineTo(
                    spark.x + Math.cos(angle) * mid - Math.sin(angle) * bend,
                    spark.y + Math.sin(angle) * mid + Math.cos(angle) * bend
                  )
                  .lineTo(
                    spark.x + Math.cos(angle) * outer,
                    spark.y + Math.sin(angle) * outer
                  )
                  .stroke({
                    width: 2.4,
                    color: 0xdff8ff,
                    alpha: alpha * 0.52,
                  })
                  .stroke({
                    width: 0.9,
                    color: 0xffffff,
                    alpha,
                  });
              }

              graphics.circle(spark.x, spark.y, 1.6).fill({
                color: 0xffffff,
                alpha,
              });
            });
          }

          if (elapsed >= durationMs || !alive()) {
            pixiApp.ticker.remove(ticker);
            if (graphics.parent === stage) stage.removeChild(graphics);
            graphics.destroy();
          }
        };

        pixiApp.ticker.add(ticker);
      };

      // Triple Chance completion: all frame sections illuminate together for
      // one second. The steady near-white gold body is supplemented by short
      // randomized electrical filaments, but there is no traveling direction
      // or staged circuit around the frame.
      const runTripleChanceFrameSurge = () => {
        const alive = aliveGuard();
        const startedAt = performance.now();
        const durationMs = 1000;
        const layer = new Container();
        layer.eventMode = "none";
        addUnderCards(layer);

        const frameGlow = new Graphics();
        frameGlow.blendMode = "add";
        const electricity = new Graphics();
        electricity.blendMode = "add";
        layer.addChild(frameGlow, electricity);

        // The far edge sits on the table's gold rim (stage y ≈ 89, measured
        // against the artwork 2026-11-17). It used to start at v 0.025
        // (y ≈ 71), which stood above the rim and over the bottom of the screen.
        const RIM_V = 0.066;
        const farLeft = getTableSurfacePoint(0.005, RIM_V);
        const farRight = getTableSurfacePoint(0.995, RIM_V);
        const nearLeftWidth = getTableSurfacePoint(0.005, 0.965);
        const nearRightWidth = getTableSurfacePoint(0.995, 0.965);
        const visibleFrontY = getTableSurfacePoint(0.5, 0.76).y;
        // The Pixi surface extends below the rendered table so cards/effects
        // have bleed room. Its side X coordinates still match the gold frame,
        // but its full near-edge Y would outline that invisible bleed area.
        // Combine the physical side width with the visible front-rail depth.
        const frameCorners = [
          farLeft,
          farRight,
          { x: nearRightWidth.x, y: visibleFrontY },
          { x: nearLeftWidth.x, y: visibleFrontY },
        ];
        const frameQuad = frameCorners.flatMap((point) => [point.x, point.y]);
        let redrawFrame = -1;

        const pointOnFrame = (edge: number, position: number) => {
          const from = frameCorners[edge % 4];
          const to = frameCorners[(edge + 1) % 4];
          return {
            x: from.x + (to.x - from.x) * position,
            y: from.y + (to.y - from.y) * position,
          };
        };

        const ticker = () => {
          const elapsed = performance.now() - startedAt;
          const progress = Math.min(1, elapsed / durationMs);
          const attack = Math.min(1, progress / 0.08);
          const release = progress < 0.68 ? 1 : 1 - (progress - 0.68) / 0.32;
          const intensity = attack * Math.max(0, release);
          const pulse = 0.9 + Math.sin(elapsed / 42) * 0.1;

          frameGlow.clear();
          frameGlow.poly(frameQuad, true).stroke({
            width: 42,
            color: 0xffb52f,
            alpha: intensity * pulse * 0.16,
          });
          frameGlow.poly(frameQuad, true).stroke({
            width: 20,
            color: 0xffd967,
            alpha: intensity * pulse * 0.42,
          });
          frameGlow.poly(frameQuad, true).stroke({
            width: 8,
            color: 0xfff1ad,
            alpha: intensity * 0.96,
          });
          frameGlow.poly(frameQuad, true).stroke({
            width: 2.4,
            color: 0xffffff,
            alpha: intensity,
          });

          const nextFrame = Math.floor(elapsed / 52);
          if (nextFrame !== redrawFrame) {
            redrawFrame = nextFrame;
            electricity.clear();

            for (let arc = 0; arc < 14; arc += 1) {
              const edge = (arc + redrawFrame) % 4;
              const startPosition = (arc * 0.173 + redrawFrame * 0.071) % 0.86;
              const endPosition = Math.min(0.98, startPosition + 0.08 + Math.random() * 0.12);
              const from = pointOnFrame(edge, startPosition);
              const to = pointOnFrame(edge, endPosition);

              electricity.moveTo(from.x, from.y);
              for (let step = 1; step <= 4; step += 1) {
                const t = step / 4;
                const jitter = step === 4 ? 0 : (Math.random() - 0.5) * 17;
                electricity.lineTo(
                  from.x + (to.x - from.x) * t + jitter,
                  from.y + (to.y - from.y) * t - jitter * 0.45
                );
              }
              electricity.stroke({
                width: 5,
                color: 0xffc23e,
                alpha: intensity * 0.36,
              });
              electricity.stroke({
                width: 1.4,
                color: 0xffffff,
                alpha: intensity * 0.98,
              });
            }
          }
          electricity.alpha = intensity;

          if (progress >= 1 || !alive()) {
            pixiApp.ticker.remove(ticker);
            if (layer.parent === stage) stage.removeChild(layer);
            layer.destroy({ children: true });
          }
        };

        playTripleChanceSurgeSfx();
        pixiApp.ticker.add(ticker);
      };

      const runBarCardLandingShake = (
        cardIndex: number,
        intensity: number
      ) => {
        const card = drawCards[cardIndex];
        const alive = aliveGuard();
        const originX = card.x;
        const originY = card.y;
        const originRotation = card.rotation;
        const startedAt = performance.now();
        const duration = 210;

        const shakeTicker = () => {
          const progress = Math.min(
            1,
            (performance.now() - startedAt) / duration
          );
          const decay = Math.pow(1 - progress, 2.2);
          const phase = progress * Math.PI * 11;
          card.x = originX + Math.sin(phase) * 5.5 * intensity * decay;
          card.y = originY + Math.sin(phase * 1.37) * 1.8 * intensity * decay;
          card.rotation =
            originRotation + Math.sin(phase * 0.83) * 0.012 * intensity * decay;

          if (progress >= 1 || !alive()) {
            pixiApp.ticker.remove(shakeTicker);
            card.x = originX;
            card.y = originY;
            card.rotation = originRotation;
          }
        };

        pixiApp.ticker.add(shakeTicker);
      };

      const runBarImpactWave = (
        cardIndex: number,
        revealOrder: number,
        success: boolean
      ) => {
        const alive = aliveGuard();
        const cardQuad = landedCardQuads[cardIndex];
        const strength = success ? 1.55 : revealOrder === 2 ? 1.18 : 1;

        [0, 105].forEach((delayMs, echoIndex) => {
          handTimeout(() => {
            if (!alive()) return;
            const wave = new Graphics();
            wave.blendMode = "add";
            wave.eventMode = "none";
            addUnderCards(wave);

            const startedAt = performance.now();
            const duration = success ? 610 : 500;
            const ticker = () => {
              const progress = Math.min(
                1,
                (performance.now() - startedAt) / duration
              );
              const eased = 1 - Math.pow(1 - progress, 2);
              const fade = 1 - progress;
              // The card's frame, spreading out (owner, 2026-11-17: no round
              // waves; round corners, see-through). Kept nearer the card than
              // the old ovals were: a frame grown as wide as they went would
              // run off the top of the table.
              const frame = getPerspectiveRoundedFrame(
                cardQuad,
                1.02 + eased * (success ? 1.1 : 0.75) * strength
              );

              wave.clear();
              wave.poly(flatPoints(frame.loop), true).stroke({
                width: Math.max(2, (success ? 12 : 8) * fade),
                color: echoIndex === 0 ? 0xfff4ce : 0xffc84a,
                alpha: fade * (echoIndex === 0 ? 0.5 : 0.32),
                join: "round",
              });

              if (echoIndex === 0 && progress < 0.5) {
                const flash = 1 - progress / 0.5;
                const tableRipple = getPerspectiveRoundedFrame(
                  cardQuad,
                  1.1 + eased * (success ? 2.6 : 1.7)
                );
                wave.poly(flatPoints(tableRipple.loop), true).stroke({
                  width: success ? 5 : 3,
                  color: 0xffdf80,
                  alpha: flash * (success ? 0.4 : 0.16),
                  join: "round",
                });
              }

              if (progress >= 1 || !alive()) {
                pixiApp.ticker.remove(ticker);
                stage.removeChild(wave);
                wave.destroy();
              }
            };

            pixiApp.ticker.add(ticker);
          }, delayMs);
        });

      };

      // --- Combination flash: circuit traces across the table ----------------
      //
      // The table is a board that has just electrically detected the hand, so
      // the flash is current running through it. Thin digital lines escape the
      // bottom edge of each card and snake outward in right-angle steps.
      //
      // The table is split into three sections, one per card — three reels in
      // slot terms — and each card emits its own traces. Every point is placed
      // in normalised table space and mapped through the surface plane, so the
      // whole burst foreshortens with the table and covers it edge to edge.

      /** Screen-space polyline for a trace, plus its cumulative arc lengths. */
      type PreparedTrace = {
        xs: number[];
        ys: number[];
        lengths: number[];
        totalLength: number;
        color: number;
        widthPx: number;
        delay: number;
        duration: number;
      };

      const prepareTrace = (trace: ReelTrace): PreparedTrace => {
        const xs: number[] = [];
        const ys: number[] = [];
        const lengths: number[] = [0];

        trace.points.forEach((point) => {
          const screen = getTableSurfacePoint(point.u, point.v);
          xs.push(screen.x);
          ys.push(screen.y);
        });

        for (let index = 1; index < xs.length; index += 1) {
          lengths.push(
            lengths[index - 1] +
              Math.hypot(xs[index] - xs[index - 1], ys[index] - ys[index - 1])
          );
        }

        return {
          xs,
          ys,
          lengths,
          totalLength: lengths[lengths.length - 1],
          color: trace.color,
          widthPx: trace.widthPx,
          delay: trace.delay,
          duration: trace.duration,
        };
      };

      /** The point at `distance` along a prepared trace. */
      const pointAtDistance = (trace: PreparedTrace, distance: number) => {
        const { lengths, xs, ys } = trace;

        for (let index = 1; index < lengths.length; index += 1) {
          if (distance <= lengths[index]) {
            const span = lengths[index] - lengths[index - 1];
            const t = span > 0 ? (distance - lengths[index - 1]) / span : 0;

            return {
              x: xs[index - 1] + (xs[index] - xs[index - 1]) * t,
              y: ys[index - 1] + (ys[index] - ys[index - 1]) * t,
              segment: index,
            };
          }
        }

        return {
          x: xs[xs.length - 1],
          y: ys[ys.length - 1],
          segment: lengths.length - 1,
        };
      };

      /**
       * Strokes the part of a trace between two arc-length positions, keeping
       * every right-angle corner in between.
       */
      const strokeTraceSpan = (
        graphics: Graphics,
        trace: PreparedTrace,
        fromDistance: number,
        toDistance: number,
        color: number,
        width: number,
        alpha: number
      ) => {
        if (toDistance <= fromDistance || alpha <= 0.01) return;

        const start = pointAtDistance(trace, fromDistance);
        const end = pointAtDistance(trace, toDistance);

        graphics.moveTo(start.x, start.y);

        for (
          let index = start.segment;
          index < end.segment && index < trace.xs.length;
          index += 1
        ) {
          graphics.lineTo(trace.xs[index], trace.ys[index]);
        }

        graphics.lineTo(end.x, end.y);
        // Square ends and mitred corners: these are tracks, not brush strokes.
        graphics.stroke({ width, color, alpha, cap: "square", join: "miter" });
      };

      /**
       * Runs the trace burst: every card emits its own lines, each drawing
       * itself outward with a bright travelling head and a fading tail, so the
       * table reads as current spreading out from the three detected cards.
       */
      const runComboTraceFlash = (intensity = 1, stillAt?: number) => {
        const config = patchConfig.reelMechanics.flash;
        if (CABINET_3D_CARDS && !orbit) {
          window.dispatchEvent(new CustomEvent("battle:cabinet3d-card", { detail: { type: "flash", intensity, holdMs: config.holdMs } }));
          return;
        }
        const alive = aliveGuard();

        // One seed per trace, spread around each card's whole perimeter so the
        // burst escapes on every side.
        const seeds = (orbit ? orbitFootprints : CABINET_TABLE_SECTIONS).flatMap((section) =>
          seedPointsAroundCard(section, config.trace.perCard)
        );

        const paths = [
          ...generateReelTraces(seeds),
          ...generateReelRails(config.trace.rails),
        ];

        // The ORBIT carriers live below the Pixi stage. Send the original
        // table-space tracks to their glass layer, which owns the occlusion.
        if (orbit) {
          const flash = { traces: paths, intensity, progress: stillAt ?? 0 };
          orbit.state.flash = flash;
          const started = presentationClock.now();
          const tick = () => {
            if (!alive() || orbit.state.flash !== flash) {
              pixiApp.ticker.remove(tick);
              return;
            }
            const elapsed = presentationClock.now() - started;
            flash.progress = stillAt ?? elapsed / config.holdMs;
            if (elapsed >= (stillAt === undefined ? config.holdMs : 5000)) {
              orbit.state.flash = null;
              pixiApp.ticker.remove(tick);
            }
            orbit.refresh();
          };
          pixiApp.ticker.add(tick);
          return;
        }
        const traces = paths.map(prepareTrace);

        const layer = new Graphics();
        layer.blendMode = "add";
        layer.eventMode = "none";

        // Traces run UNDER the cards. They escape from beneath a card on all
        // four sides, so any that pass back across one must read as being
        // below it — drawn on top they would streak over the card face.
        // getChildIndex THROWS for a non-child in Pixi v8 rather than
        // returning -1, and a card is only parented to the stage once it has
        // landed — so the parent check is load-bearing, not defensive.
        const lowestCardIndex = drawCards.reduce((lowest, card) => {
          if (card.parent !== stage) return lowest;
          const index = stage.getChildIndex(card);
          return index < lowest ? index : lowest;
        }, stage.children.length);

        stage.addChildAt(
          layer,
          Math.max(0, Math.min(lowestCardIndex, stage.children.length))
        );

        const burstStart = performance.now();

        const traceTicker = () => {
          const progress = stillAt ?? Math.min(
            1,
            (performance.now() - burstStart) / config.holdMs
          );

          layer.clear();

          traces.forEach((trace) => {
            const local = (progress - trace.delay) / trace.duration;
            if (local <= 0) return;

            // The head runs to the end of the path, then keeps going so the
            // tail is drawn off the end and the trace empties out cleanly.
            const head = Math.min(1 + config.trace.tailFraction, local);
            const tail = Math.max(0, head - config.trace.tailFraction);

            const fromDistance = tail * trace.totalLength;
            const toDistance =
              Math.min(1, head) * trace.totalLength;

            // Fade the whole trace out once it has fully extended.
            const fade = local <= 1 ? 1 : Math.max(0, 1 - (local - 1) * 1.6);
            const alpha = fade * intensity;

            // Coloured glow underneath, then a white-hot hairline on top.
            // On the additive layer the two sum, so the line itself stays
            // thin while reading far brighter than its weight.
            strokeTraceSpan(
              layer, trace, fromDistance, toDistance,
              trace.color, trace.widthPx * config.trace.glowWidth,
              alpha * config.trace.glowAlpha
            );
            strokeTraceSpan(
              layer, trace, fromDistance, toDistance,
              trace.color, trace.widthPx * 2.4, alpha * 0.6
            );
            strokeTraceSpan(
              layer, trace, fromDistance, toDistance,
              0xffffff, trace.widthPx, alpha
            );

            // A hard square node at the head: a charge on a track.
            if (local <= 1) {
              const headPoint = pointAtDistance(trace, toDistance);
              const half = trace.widthPx * 2.2;
              layer
                .rect(headPoint.x - half * 2.4, headPoint.y - half * 2.4, half * 4.8, half * 4.8)
                .fill({ color: trace.color, alpha: alpha * 0.35 });
              layer
                .rect(headPoint.x - half, headPoint.y - half, half * 2, half * 2)
                .fill({ color: 0xffffff, alpha });
            }
          });

          if (progress >= 1 || !alive()) {
            pixiApp.ticker.remove(traceTicker);
            stage.removeChild(layer);
            layer.destroy();
          }
        };

        // Dev still: one frame of the burst held on screen, for judging the
        // look where the page is not being animated.
        if (stillAt !== undefined) {
          traceTicker();
          pixiApp.render();
          window.setTimeout(() => {
            if (layer.destroyed) return;
            stage.removeChild(layer);
            layer.destroy();
          }, 5000);
          return;
        }

        pixiApp.ticker.add(traceTicker);
      };

      // Dev-only: `__reelFlashPreview()` runs the burst on demand so its
      // density, speed and colour can be tuned without waiting for a hand.
      if (process.env.NODE_ENV !== "production" && typeof window !== "undefined") {
        (
          window as Window & { __reelFlashPreview?: (intensity?: number, stillAt?: number) => string }
        ).__reelFlashPreview = (intensity = 1, stillAt?: number) => {
          runComboTraceFlash(intensity, stillAt);
          return `trace flash @ ${intensity}`;
        };
      }

      // Flip 1 speaks for the player, flip 3 answers for the enemy. A held
      // miss-fake close-up (either side) goes on flip 1.
      const showFakeoutDialogueForFlip = (flip: 1 | 3) => {
        const missCamera = pendingMissFakeCamera;
        if (missCamera && flip === 1) {
          pendingMissFakeCamera = null;
          missFakeInsertShown = true;
          showMissFakeInsert(missCamera);
        }

        const dialogue = pendingFakeoutDialogue;
        if (!dialogue) return;

        if (flip === 1) {
          if (dialogue.playerShown) return;
          dialogue.playerShown = true;
          showPlayerAttackFakeoutInsert({
            card: dialogue.card,
            predeterminedSuccess: dialogue.predeterminedSuccess,
          });
        } else {
          if (dialogue.enemyShown) return;
          dialogue.enemyShown = true;
          showEnemyAttackFakeoutInsert({
            enemy: dialogue.enemy,
            predeterminedSuccess: dialogue.predeterminedSuccess,
          });
        }

        if (CARD_FSM_DEBUG) {
          console.log(
            `[attack-fakeout] hand#${handGeneration} flip${flip} ${
              flip === 1 ? "player" : "enemy"
            } insert dispatched`
          );
        }
      };

      const finishRevealedHand = () => {
        clearPendingBattleHand();
        // Celebration shine: all three symbols identical (Empties excluded)
        // or the hand contains a Chance card — sweep 0.5s after settle.
        const handCards = currentBattleResult.cards;
        const identicalHand =
          handCards[0] !== "Empty" &&
          handCards.every((symbol) => symbol === handCards[0]);
        const tripleDefense =
          identicalHand && handCards[0] === "Defense";
        const tripleChance =
          identicalHand && handCards[0] === "Chance";

        if (tripleDefense) {
          // The grade was drawn with the turn (resolveTurn); bonus hands and
          // dev previews have no turn and roll it here.
          const grade = pendingTripleDefenseGrade ??
            awardDefenseShield(undefined, turnForHand()?.tripleDefenseGrade ?? null);
          pendingTripleDefenseGrade = null;
          const transferToPlayer =
            getDefenseShieldState().grade === grade;

          if (transferToPlayer) {
            addBattleLog(
              `${grade.toUpperCase()} Defense Shield stored.`,
              "success"
            );
          }

          runDefenseShieldTableInteraction(grade, transferToPlayer);
        }

        if (tripleChance) {
          runTripleChanceFrameSurge();
        }

        if (
          !currentBattleResult.barChance &&
          (identicalHand || handCards.includes("Chance"))
        ) {
          handTimeout(() => {
            playSfx("tableShine");
            runTableShineSweep();
          }, 500);
        }

        // Combination flash. Read ONCE off the finished hand and timed to
        // land with the shine sweep above, so the card lighting up and the
        // table reacting to it read as one event rather than two.
        const handFlash = readCompletedHandFlash(
          handCards,
          currentBattleResult.targetSlot
        );

        if (handFlash && !currentBattleResult.barChance) {
          clearReelTenpai();
          handTimeout(() => {
            runComboTraceFlash(handFlash.intensity);
          }, patchConfig.reelMechanics.flash.startDelayMs);
        }
        // v-Next patch (feature 3): the "normal" game has fully revealed —
        // fire the crack/glitch after a beat of false calm.
        if (isResurrectionGlitchPending()) {
          setTimeout(() => {
            triggerResurrectionReveal();
          }, patchConfig.resurrection.revealDelayMs);
        }

        const enemyDefeatCommitted = pendingEnemyDefeatPresentation !== null;
        if (enemyDefeatCommitted) {
          commitEnemyDefeated();
        }

        const bonusState = getBonusModeState();
        const bonusSequenceActive = bonusState.active || isNestedBonusActive();

        if (!bonusSequenceActive && revealedCount === 3) {
          const tripleCoin = handCards.every(
            (symbol) => symbol === "Coin"
          );

          if (tripleCoin) {
            const coinPoints = patchConfig.tableCards.tripleCoinPoints;
            void addBattlePoints(coinPoints);
            addBattleLog(`Triple Coin: +${coinPoints}P`, "success");
          }
        }

        if (
          enemyDefeatCommitted &&
          currentBattleResult.barChance?.scope === "battle"
        ) {
          const barChance = currentBattleResult.barChance;
          if (barChance.freeze) {
            handTimeout(
              beginBarChanceDistortion,
              barChance.freezeDelayMs
            );
          } else {
            handTimeout(() => {
              setBattlePresentationPhase(
                "next_round_ready",
                "bar-chance-success-ready"
              );
            }, 500);
          }
        } else if (enemyDefeatCommitted) {
          // The dedicated fatal insert owns this reveal beat. Bonus opening
          // is scheduled when the three-second scene finishes.
        } else if (bonusSequenceActive) {
          // Apply the nested game the player has just been shown: points,
          // loop counter and reward video all land here rather than at the
          // press, so the bonus no longer runs a game ahead of its display.
          resolveNestedBonusGame();

          const videoStarted = playPendingChestBeat() || playPendingBonusRevealVideo();
          if (!videoStarted) {
            const resultShown = showQueuedBonusResult();
            if (!resultShown) {
              setBattlePresentationPhase("next_round_ready", "bonus-reveal-complete");
            }
          }
        } else if (pendingPlayerReplacement) {
          setBattlePresentationPhase("round_intro", "replacement-pending");
        } else if (!showResultCutIn(currentBattleResult)) {
          setBattlePresentationPhase("next_round_ready", "reveal-complete");
        }

        // Persist the completed boundary after reward/bonus resolution. The
        // pre-stop snapshot must never replay this already-applied hand.
        saveBattleSession(buildBattleSnapshot());

        handTimeout(() => {
          cardsAreOut = false;
          setCardPhase("idle", "hand-cleared");
          finishPlayerDefeat();
          syncDrawAvailability();
        }, tripleDefense ? 1300 : tripleChance ? 1100 : 500);
      };

      const handleRevealComplete = () => {
        if (revealedCount >= 3) return;
        revealedCount += 1;
        setFatalStops(revealedCount as 1 | 2 | 3, settledSlots);
        if(getPendingBattleHand())persistPendingHand();
        if (getFatalPresentation().plan) saveBattleSession(buildBattleSnapshot());

        if (revealedCount >= 3) {
          setCardPhase("clearing", "hand-fully-revealed");

          completeFatalSequence(finishRevealedHand);
        }
      };

      const hoverShadows = slotTargets.map((_, cardIndex) => {
        const shadow = new Graphics();
        shadow
          .poly(
            getPerspectiveEllipsePoints(
              landedCardQuads[cardIndex],
              0.94,
              0.12,
              0.88
            ),
            true
          )
          .fill({ color: 0x02070a, alpha: 0.62 });
        shadow.alpha = 0;
        shadow.visible = false;
        stage.addChild(shadow);
        return shadow;
      });
      const hoverFloatTickers = new Map<number, () => void>();
      const hoverTargets = landedCardQuads.map((quad, cardIndex) => {
        if (!cabinetMode) {
          return {
            x: slotTargets[cardIndex].x,
            y: slotTargets[cardIndex].y - 24,
            rotation: 0,
          };
        }

        const center = getQuadCenter(quad);
        return {
          x: center.x,
          y: center.y,
          rotation: 0,
        };
      });

      const stopHoverFloat = (cardIndex: number) => {
        const ticker = hoverFloatTickers.get(cardIndex);
        if (ticker) {
          pixiApp.ticker.remove(ticker);
          hoverFloatTickers.delete(cardIndex);
        }
        hoverShadows[cardIndex].visible = false;
      };

      const stopAllHoverFloat = () => {
        drawCards.forEach((_, index) => stopHoverFloat(index));
      };

      const startHoverFloat = (cardIndex: number) => {
        stopHoverFloat(cardIndex);
        const gen = handGeneration;
        const card = drawCards[cardIndex];
        const baseY = hoverTargets[cardIndex].y;
        const startTime = performance.now();
        const ticker = () => {
          // Self-remove the moment a new hand supersedes this one, so an old
          // hand's float can never keep writing Y to a reused sprite.
          if (cancelled || gen !== handGeneration) {
            stopHoverFloat(cardIndex);
            return;
          }
          const elapsed = performance.now() - startTime;
          card.y = baseY + Math.sin(elapsed / 320 + cardIndex * 0.8) * 5;
        };

        pixiApp.ticker.add(ticker);
        hoverFloatTickers.set(cardIndex, ticker);
      };

      // The cabinet's waiting backs float (owner, 2026-11-18): each rises a
      // little off its shadow and drifts slowly up and down, on its own beat
      // so the three never move as one. Stage pixels and milliseconds.
      const CABINET_FLOAT = { lift: 7, swing: 6, periodMs: 2600, easeInMs: 700 };
      /** How far above where it was dealt a waiting back stands, `elapsed` after it arrived. */
      const cabinetFloatHeight = (elapsed: number, cardIndex: number) => {
        const { lift, swing, periodMs, easeInMs } = CABINET_FLOAT;
        // From rest, so the hand-over from the deal does not jump.
        const t = Math.min(1, elapsed / easeInMs);
        const rise = t * t * (3 - 2 * t);
        return rise * (lift + swing * Math.sin((elapsed / periodMs) * Math.PI * 2 + cardIndex * 2.1));
      };
      const startCabinetFloat = (cardIndex: number) => {
        stopHoverFloat(cardIndex);
        hoverShadows[cardIndex].visible = !CABINET_3D_CARDS;
        if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
        const gen = handGeneration;
        const card = drawCards[cardIndex];
        const baseY = hoverTargets[cardIndex].y;
        const startTime = performance.now();
        const ticker = () => {
          if (cancelled || gen !== handGeneration) {
            stopHoverFloat(cardIndex);
            return;
          }
          card.y = baseY - cabinetFloatHeight(performance.now() - startTime, cardIndex);
        };
        pixiApp.ticker.add(ticker);
        hoverFloatTickers.set(cardIndex, ticker);
      };

      const placeCardFromHover = (cardIndex: number) => {
        if (isCardOverviewOpen()) return;
        const card = drawCards[cardIndex];
        if (revealed[cardIndex] || !card.visible) return;
        if (getChanceWaitRemaining() > 0) return;
        // A miss-fake cut opens its card on the third flip, so that flip
        // waits until the cut has panned in and set the card face down.
        if (
          revealed.filter(Boolean).length === 2 &&
          isMissFakeCutPlayingIn()
        ) {
          handTimeout(() => placeCardFromHover(cardIndex), 80);
          return;
        }

        setCardPhase("flipping", `place-card-${cardIndex + 1}`);

        // BAR CHANCE shows its result by the order the cards are turned (see
        // barChanceReveal.ts), so the miss is placed now, before anything
        // below reads this card. Written into the same array: the pending
        // hand and the Fatal plan hold this result and must see the same hand.
        if (currentBattleResult.barChance) {
          const arranged = arrangeBarChanceCards(
            currentBattleResult.barChance.outcome,
            currentBattleResult.cards,
            revealed,
            cardIndex
          );
          if (arranged.some((symbol, index) => symbol !== currentBattleResult.cards[index])) {
            currentBattleResult.cards.splice(0, arranged.length, ...arranged);
            if (cabinetMode && getPendingBattleHand()) persistPendingHand();
          }
        }

        // All placement cues fire on the click-to-flip so they attribute to the
        // card the player just flipped (firing at settle-time made them land on
        // whatever card was on screen a beat later).
        const result = currentBattleResult;
        const isAttackOnTarget =
          cardIndex === result.targetSlot &&
          result.cards[cardIndex] === "Attack";
        // The dedicated Attack-target sound will be supplied later. Until
        // then every holder uses the normal physical placement cue.
        playSfx(cabinetMode ? "cardReveal" : "cardPlaced");
        // Reply / Coin are confirmed the instant the final card is flipped.
        const completesHand = revealed.filter(Boolean).length === 2;
        if (completesHand && result.result === "Reply") {
          playSfx("reply");
        }
        if (completesHand && result.result === "Coin") {
          playSfx("coinCard");
        }

        // Lead the shortened cabinet landing without letting the cue trail it.
        if (!cabinetMode && result.cards[cardIndex] === "Chance") {
          handTimeout(() => playSfx("chanceCardLand"), 155);
        }

        // Interruption cut-in: first flip of a scoring bonus hand. `revealed` is
        // still all-false here — revealCard sets this card's slot below — so an
        // empty count is genuinely the first flip. Gating on pendingRevealVideo
        // rather than phase alone skips the bonus-opening hand, which already
        // reads as phase "bonus" by flip time but pays no point reveal.
        const isFirstFlip = revealed.filter(Boolean).length === 0;

        if (isFirstFlip) {
          resumeFakeoutChanceReveal();
        }

        if (
          isFirstFlip &&
          getBonusModeState().phase === "bonus" &&
          getBonusPresentationState().pendingRevealVideo
        ) {
          showInterruptCutIn();
        }

        card.eventMode = "none";
        card.cursor = "default";
        // Close this slot so a second click cannot re-enter the flip.
        setCardPickable(cardIndex, false);
        stopHoverFloat(cardIndex);

        const slot = slotTargets[cardIndex];
        const cardQuad = landedCardQuads[cardIndex];
        const landingOrigin = cabinetMode ? getQuadCenter(cardQuad) : slot;
        const settleDuration = cabinetMode ? CABINET_CARD_LAND_MS : 320;
        const alive = aliveGuard();

        // Where the card actually came to rest, in stage coordinates, for the
        // overlay to put a shockwave on. Sent per card rather than per hand
        // because the wave belongs to the card that landed, not to the slot it
        // was aimed at — under the cabinet's perspective those differ.
        // REACH only. The combination flash is NOT read here — the table
        // reports a finished hand, so it fires once from handleRevealComplete
        // after all three cards are down, not as each one lands.
        const resolveReelTenpai = () => {
          if (currentBattleResult.barChance) {
            clearReelTenpai();
            return;
          }

          const tenpai = readReelTenpai(currentBattleResult.cards, revealed);

          if (tenpai) {
            showReelTenpai(tenpai);
            playSfx("chanceIcon");
            return;
          }

          // The line broke — drop the tension rather than leaving REACH up
          // over a hand that has already resolved.
          clearReelTenpai();
        };

        const finalizePlacement = () => {
          if (settledSlots[cardIndex]) return;
          settledSlots[cardIndex] = true;
          // Owner 2026-11-29: the Fatal Mode 子役 cut-in waits until the third card is down on the table (not
          // as it turns over), a beat after it lands.
          if (settledSlots.every(Boolean) && pendingFatalCutIn) {
            const tier = pendingFatalCutIn;
            pendingFatalCutIn = null;
            handTimeout(() => {
              playSfx("cutIn");
              showFatalCutIn(tier, getCurrentPlayerBattleCard()?.image ?? null);
            }, FATAL_CUT_IN_AFTER_LAND_MS);
          }
          const barChance = currentBattleResult.barChance;
          const symbol = currentBattleResult.cards[cardIndex];
          const barChanceActive = barChance && getBarChanceState().phase === "active";
          if (cabinetMode) {
            if (!(barChanceActive && symbol === "Empty")) playSfx("cardPlaced");
            if (result.cards[cardIndex] === "Chance") playSfx("chanceCardLand");
            if (isAttackOnTarget) runAttackTargetInteraction(cardIndex);
            // Before the landing is announced, so the effects it sets off
            // already keep clear of this card.
            setTableCard(cardIndex, cardQuad);
            window.dispatchEvent(new CustomEvent("battle:vfx-card-landed", { detail: {
              symbol: result.cards[cardIndex], onTarget: cardIndex === result.targetSlot,
              // Which slot it landed in (0 left .. 2 right), for effects tied to that socket.
              index: cardIndex,
              stage: { x: landingOrigin.x, y: landingOrigin.y },
              // The landed card's four corners on the table, for effects drawn on its outline.
              quad: [...cardQuad],
              // How many Chance cards are down in this hand, this one included.
              chanceCount: result.cards.filter((card, index) => settledSlots[index] && card === "Chance").length,
              // An Attack on its target whose roll was won (handAttackWon).
              attackWon: isAttackOnTarget && handAttackWon,
              // How many of the hand's cards are face up, this one included.
              settledCount: settledSlots.filter(Boolean).length,
            } }));
          }
          setCardPhase("placed", `settle-card-${cardIndex + 1}`);

          const revealOrder = revealedCount + 1;
          notifyCabinetProgress(`flip${revealOrder}` as "flip1" | "flip2" | "flip3");
          // The ally spear cut (defense challenge payoff game): each flip may raise its aura.
          flipAllySummonAura();

          if (barChanceActive && (symbol === "Bar" || symbol === "Empty")) {
            const nextBarState = revealBarChanceSymbol(symbol);

            if (symbol === "Bar") {
              const successfulThird = nextBarState.phase === "success";
              const intensity = successfulThird
                ? 1.35
                : revealOrder === 2
                  ? 1.14
                  : 1;
              runBarCardLandingShake(cardIndex, intensity);
              runBarImpactWave(cardIndex, revealOrder, successfulThird);
              playSfx("barImpact", {
                volume: successfulThird
                  ? 1.2
                  : revealOrder === 2
                    ? 0.95
                    : 0.78,
              });
            }
          }

          if (currentBattleResult.cards[cardIndex] === "Chance") {
            runChanceImpactWave(cardIndex);
          }

          // revealedCount is still the count BEFORE this card, so 0 is the
          // first flip and 2 is the third.
          if (revealedCount === 0) {
            showFakeoutDialogueForFlip(1);
          }

          if (revealedCount === 2) {
            showFakeoutDialogueForFlip(3);
            releaseMissFakeCut();

            // Payoff game: the struggle has been running since the draw click;
            // this flip names the winner.
            if (pendingStruggleWinner !== null) {
              const struggleWinner = pendingStruggleWinner;
              // The defense challenge cut resolves itself on this flip; the
              // struggle overlay is only the fallback (restored hands).
              if (!resolveDefenseChallenge()) revealAttackLandWinner(struggleWinner);
              if (struggleWinner === "player") {
                armPlayerFatalModeOpening();
              }
              pendingStruggleWinner = null;
            }
          }

          resolveReelTenpai();
          handleRevealComplete();
        };
        const startCabinetLanding = () => {
          if (!(card instanceof PerspectiveMesh)) return;

          if (isAttackOnTarget) {
            handTimeout(
              () => runAttackTargetInteraction(cardIndex),
              Math.round(settleDuration * 0.42)
            );
          }

          const targetQuad = toLocalQuad(
            cardQuad,
            landingOrigin.x,
            landingOrigin.y,
            L.CARD_SCALE
          );
          animateMeshToTable(card, targetQuad, settleDuration, alive);
          animateTransformTo(
            card,
            {
              x: landingOrigin.x,
              y: landingOrigin.y,
              rotation: 0,
            },
            settleDuration,
            "out",
            alive
          );
        };

        revealCard({
          card,
          cardIndex,
          revealed,
          currentCards: currentBattleResult.cards,
          symbolTextures,
          guard: alive,
          closeDurationMs: cabinetMode
            ? CABINET_CARD_FLIP_CLOSE_MS
            : undefined,
          openDurationMs: cabinetMode ? CABINET_CARD_FLIP_OPEN_MS : undefined,
          onFaceSwap: cabinetMode && !(card instanceof PerspectiveMesh) ? startCabinetLanding : undefined,
          present: cabinetMode && card instanceof PerspectiveMesh ? (swapFace, complete) => {
            if (orbit) {
              // Read the symbol here, after any reveal-order substitution.
              const turn = { symbol: currentBattleResult.cards[cardIndex], time: 0 };
              orbit.state.cards[cardIndex] = turn;
              orbit.state.queued.delete(cardIndex);
              const started = presentationClock.now();
              let frame = 0, swapped = false;
              const cancel = () => cancelAnimationFrame(frame);
              const tick = () => {
                if (!alive()) return;
                turn.time = Math.min(ORBIT_FLIP_MS, presentationClock.now() - started);
                orbit.refresh();
                if (turn.time >= ORBIT_FLIP_MS / 2 && !swapped) { swapped = true; swapFace(); }
                if (turn.time < ORBIT_FLIP_MS || presentationBlocked()) frame = requestAnimationFrame(tick);
                else { revealMotions.delete(cancel); complete(); }
              };
              revealMotions.add(cancel);
              tick();
              return;
            }
            const { verticalProjection, clipTop } = revealFrame();
            stage.addChild(card);
            let finished = false, cancel = () => {};
            // It was clicked mid-float: the turn starts from where it hung and
            // lets that height go over its first moments, rather than snapping
            // to where it was dealt.
            // Anything outside the float's own range is not a float (a hand
            // restored from storage, say) and is left alone.
            const hung = hoverTargets[cardIndex].y - card.y, clickedAt = presentationClock.now();
            const announce = (time: number) => {
              if (CABINET_3D_CARDS) window.dispatchEvent(new CustomEvent("battle:cabinet3d-card", { detail: {
                type: "reveal", index: cardIndex, time, image: battleSymbolImage(currentBattleResult.cards[cardIndex]),
                symbol: currentBattleResult.cards[cardIndex] } }));
            };
            announce(0);
            const floatAtClick = hung > 0 && hung <= CABINET_FLOAT.lift + CABINET_FLOAT.swing + 0.5 ? hung : 0;
            // The card is already waiting out in front, so this is only the
            // second half of the old motion: turn, then come down. fromPresent
            // leads the turn, which is what the reference clip does.
            const stop = animateCabinetManualReveal({ rest: cardQuad, verticalProjection, clipTop, fromPresent: true,
              now: () => presentationClock.now(), blocked: presentationBlocked, alive,
              schedule: callback => window.requestAnimationFrame(callback), cancelFrame: id => window.cancelAnimationFrame(id),
              onFrame: sample => {
                card.x = landingOrigin.x; card.y = landingOrigin.y; card.rotation = 0; card.scale.set(L.CARD_SCALE);
                const settle = Math.min(1, (presentationClock.now() - clickedAt) / 240);
                const up = floatAtClick * (1 - settle * settle * (3 - 2 * settle));
                const quad = sample.quad.map((value, i) => (i % 2 ? value - up : value)) as Quad;
                setMeshQuad(card, toLocalQuad(quad, landingOrigin.x, landingOrigin.y, L.CARD_SCALE));
                hoverShadows[cardIndex].visible = sample.raised > 0.001 && !CABINET_3D_CARDS;
                hoverShadows[cardIndex].alpha = sample.raised * 0.55;
                announce(presentationClock.now() - clickedAt);
              },
              onFace: swapFace,
              onComplete: () => { finished = true; revealMotions.delete(cancel); hoverShadows[cardIndex].visible = false; complete(); },
            });
            cancel = stop;
            if (!finished) revealMotions.add(cancel);
          } : undefined,
          onRevealComplete: () => {
            if (cabinetMode) {
              if (card instanceof PerspectiveMesh) { finalizePlacement(); return; }
              handTimeout(
                finalizePlacement,
                Math.max(
                  0,
                  CABINET_CARD_LAND_MS - CABINET_CARD_FLIP_OPEN_MS
                )
              );
              return;
            }

            if (card instanceof PerspectiveMesh) {
              const targetQuad = toLocalQuad(
                cardQuad,
                slot.x,
                slot.y,
                L.CARD_SCALE
              );
              animateMeshToTable(card, targetQuad, settleDuration, alive);
            }

            animateTransformTo(
              card,
              {
                x: slot.x,
                y: slot.y,
                rotation: 0,
                scale: L.CARD_SCALE,
              },
              settleDuration,
              "back",
              alive
            );

            handTimeout(finalizePlacement, settleDuration);
          },
        });
      };

      const attachPlacementHandlers = () => {
        drawCards.forEach((card, index) => {
          // The card itself stays bound for non-cabinet mode (real Sprites).
          card.removeAllListeners("pointertap");
          card.on("pointertap", () => placeCardFromHover(index));

          // In cabinet mode the fixed proxy is what actually receives clicks.
          const proxy = cardHitProxies[index];
          if (proxy) {
            proxy.removeAllListeners("pointertap");
            proxy.on("pointertap", () => placeCardFromHover(index));
          }
        });
      };
      // Only the legacy floating cards need the extra Pixi canvas bridge.
      if (CABINET_3D_CARDS && !orbit) {
        (window as Window & { __cabinet3dPlace?: (index: number) => void }).__cabinet3dPlace = (index) => {
          if (cardHitProxies[index]?.eventMode === "static") placeCardFromHover(index);
        };
        // The page's 3D table cards are drawn here, in the stage's own order, so whatever the game layers under
        // the cards stays under them and whatever it puts over them (the Attack icon on a target, cut-ins) stays
        // over them (owner 2026-11-29: the icon was hidden behind the card). The page hands over a canvas and
        // the cabinet-px rect it covers; it sits directly above the topmost (undrawn) 2D card each frame.
        const layer3d = new Sprite(Texture.EMPTY);
        layer3d.eventMode = "none";
        stage.addChild(layer3d);
        let layerRect: { x: number; y: number; w: number; h: number } | null = null;
        const placeLayer3d = () => {
          if (!layerRect || layer3d.destroyed) return;
          const cabinet = wrapperRef.current?.closest(".bcab-air-cabinet")?.getBoundingClientRect();
          const surface = pixiApp.canvas.getBoundingClientRect();
          if (!cabinet || !surface.width || !surface.height) return;
          const toX = (x: number) => ((x * cabinet.width) / 1920 + cabinet.left - surface.left) * STAGE.WIDTH / surface.width;
          const toY = (y: number) => ((y * cabinet.height) / 1080 + cabinet.top - surface.top) * STAGE.HEIGHT / surface.height;
          layer3d.x = toX(layerRect.x);
          layer3d.y = toY(layerRect.y);
          layer3d.width = toX(layerRect.x + layerRect.w) - layer3d.x;
          layer3d.height = toY(layerRect.y + layerRect.h) - layer3d.y;
          const top = drawCards.reduce((hi, card) => (card.parent === stage ? Math.max(hi, stage.getChildIndex(card)) : hi), -1);
          const want = top >= 0 ? top + 1 : stage.getChildIndex(tablePlane) + 1;
          const at = stage.getChildIndex(layer3d);
          if (at !== want && !(top >= 0 && at === top + 1)) {
            stage.removeChild(layer3d);
            const top2 = drawCards.reduce((hi, card) => (card.parent === stage ? Math.max(hi, stage.getChildIndex(card)) : hi), -1);
            stage.addChildAt(layer3d, top2 >= 0 ? top2 + 1 : stage.getChildIndex(tablePlane) + 1);
          }
          // Owner 2026-11-29: the Attack icon on the left socket went behind its card. A card turned over later
          // is raised to the top, and this layer follows it up past an effect added before; lift those again.
          for (const child of stage.children.slice(0, stage.getChildIndex(layer3d))) {
            if (child.label !== OVER_TABLE_CARDS) continue;
            stage.removeChild(child);
            stage.addChildAt(child, stage.getChildIndex(layer3d) + 1);
          }
          layer3d.texture.source.update();
        };
        pixiApp.ticker.add(placeLayer3d);
        (window as Window & { __cabinet3dLayer?: unknown }).__cabinet3dLayer = {
          attach(canvas: HTMLCanvasElement, rect: { x: number; y: number; w: number; h: number }) {
            layer3d.texture = Texture.from(canvas);
            layerRect = rect;
            placeLayer3d();
          },
          /** QA: what the stage draws above the 3D layer. */
          above() {
            const at = stage.getChildIndex(layer3d);
            const root = pixiApp.stage.children.map((c) => `root: ${c === stage ? "STAGE" : c.constructor.name} a=${c.alpha} filters=${(c.filters as unknown[] | null)?.length ?? 0} vis=${c.visible}`);
            return [...root, `stage filters=${(stage.filters as unknown[] | null)?.length ?? 0} a=${stage.alpha} tint=${layer3d.tint} lalpha=${layer3d.alpha} blend=${layer3d.blendMode}`,
              ...stage.children.slice(at + 1).filter((c) => c.visible && c.alpha > 0)
                .map((c) => `${c.constructor.name} ${c.label ?? ""} a=${c.alpha.toFixed(2)} blend=${c.blendMode} kids=${c.children.length}`)];
          },
        };
      }

      const releaseCardsToTable = () => {
        if (isCardOverviewOpen()) return;
        if (!cardsAreOut || cardsReleased) return;

        if (cabinetMode) setBattlePresentationPhase("draw_reveal", "automatic-eject");
        cardsReleased = true;
        notifyCabinetProgress("release");
        setCardPhase("releasing", "release-cards-to-table");
        // Cards are released from the tank outlet out to the table.
        if (!cabinetMode) playSfx("drawCard");

        // The bonus takes the screen here and nowhere else: the opening video
        // (armed when the enemy fell) and the bonus background (armed on the
        // draw press) both land on the deal, so the battle scene stays up
        // until the cards it is replaced by are actually coming out.
        if (!cabinetMode) consumeArmedBonusPresentation();

        // The chance tease rides the cards coming off the deck.
        if (pendingChanceUpCue) {
          pendingChanceUpCue = false;
          playSfx("chanceUpDraw");
        }
        if(cabinetMode){
          // The cards come to rest out in front of the table, not in their
          // bays. Recomputed here rather than projected back from the corners
          // the deal was given, so the pose the card lands on and the pose the
          // reveal starts from are the same numbers and cannot disagree.
          const frame=revealFrame();
          drawCards.forEach((card,index)=>{
            const q=orbit ? landedCardQuads[index] : cabinetPresentQuad(landedCardQuads[index],frame.verticalProjection,frame.clipTop) as Quad;
            hoverTargets[index]={...getQuadCenter(q),rotation:0};
            const xs=[q[0],q[2],q[4],q[6]],ys=[q[1],q[3],q[5],q[7]];
            cardHitProxies[index].hitArea=new Rectangle(Math.min(...xs)-14,Math.min(...ys)-14,Math.max(...xs)-Math.min(...xs)+28,Math.max(...ys)-Math.min(...ys)+28);
            card.parent?.removeChild(card);stage.addChild(card);card.x=hoverTargets[index].x;card.y=hoverTargets[index].y;card.rotation=0;card.scale.set(L.CARD_SCALE);card.alpha=1;card.visible=true;
            if(card instanceof PerspectiveMesh)setMeshQuad(card,toLocalQuad(q,card.x,card.y,L.CARD_SCALE));
            if (orbit) return;
            hoverShadows[index].alpha = 0.55;
            startCabinetFloat(index);
            handTimeout(()=>{card.eventMode="static";setCardPickable(index,true);},getChanceWaitRemaining());
          });cardGroup.visible=false;attachPlacementHandlers();setCardPhase("hovering","physical3d-landed");
          if (orbit) {
            const enable = () => {
              const wait = getChanceWaitRemaining();
              if (wait > 0) { handTimeout(enable, wait); return; }
              drawCards.forEach((_, index) => setCardPickable(index, !revealed[index]));
              for (const index of orbit.state.queued) orbit.pick(index);
            };
            handTimeout(enable, getChanceWaitRemaining());
          }
          if(currentBattleResult.result==="Reply")runReplyFrameSparks();return;
        }
        const alive = aliveGuard();
        cardGroup.eventMode = "none";

        drawCards.forEach((card) => {
  const globalX = cardGroup.x + card.x;
const globalY = cardGroup.y + card.y;

  cardGroup.removeChild(card);
  stage.addChild(card);

  card.x = globalX;
  card.y = globalY;
});

        cardGroup.visible = false;

        // Cabinet mode: the flat DOM pile is consumed and upright Pixi cards
        // glide onto the table. They gain table perspective only after a flip.
        drawCards.forEach((card, index) => {
          if (cabinetMode && card instanceof PerspectiveMesh) {
            setHoverCardMesh(card, landedCardQuads[index], L.CARD_SCALE);
          }
          card.visible = true;
        });

        drawCards.forEach((card, index) => {
          const hover = hoverTargets[index];
          const launchDelay = index * 90;
          // Cabinet mode travels the full outlet-handoff -> slot arc with a rotate,
          // so it gets a slightly longer, overshoot-free glide.
          const travelMs = cabinetMode ? 560 : 460;

          if (cabinetMode) {
            // Seamless hand-off from the DOM outlet cards: the Pixi card takes over
            // exactly at the measured canvas entry, rotated like the outlet card
            // (90deg == CARD_ROTATION), then rotates flat
            // and glides onto the slot as one continuous motion -- no pop.
            card.x = L.CARD_START_X;
            card.y = L.CARD_START_Y;
            card.rotation = L.CARD_ROTATION;
            // Start invisible and fade in *while moving* so there is no hard
            // "start point" on the table -- the card materializes in motion,
            // cross-dissolving with the DOM pile it takes over from.
            card.alpha = 0;
          } else {
            card.rotation = 0;
          }
          card.scale.set(L.CARD_SCALE);
          card.eventMode = "none";

          handTimeout(() => {
            animateTransformTo(
              card,
              {
                x: hover.x,
                y: hover.y,
                rotation: hover.rotation,
                scale: L.CARD_SCALE,
              },
              travelMs,
              // Ease-out (no back overshoot) keeps the rotate-and-settle smooth.
              cabinetMode ? "out" : "back",
              alive
            );
            if (cabinetMode) {
              animateTransformTo(card, { alpha: 1 }, 220, "out", alive);
            }
          }, launchDelay);

          handTimeout(() => {
            const replyArrival = currentBattleResult.result === "Reply";
            const finalArrival = index === drawCards.length - 1;

            // Reply reacts to the complete three-card arrival, not to a flip.
            // Hold all three pick targets until the last card has settled so
            // the player cannot reveal one before the frame sparks begin.
            if (replyArrival && !finalArrival) return;

            if (replyArrival) {
              runReplyFrameSparks();
              drawCards.forEach((replyCard, replyIndex) => {
                if (revealed[replyIndex]) return;
                replyCard.eventMode = "static";
                replyCard.cursor = "pointer";
                setCardPickable(replyIndex, true);
                startHoverFloat(replyIndex);
              });
              setCardPhase("hovering", "reply-cards-ready-for-pick");
              return;
            }

            if (!revealed[index]) {
              card.eventMode = "static";
              card.cursor = "pointer";
              setCardPickable(index, true);
              startHoverFloat(index);
              if (finalArrival) {
                setCardPhase("hovering", "cards-ready-for-pick");
              }
            }
          },
            launchDelay +
              travelMs +
              10 +
              getChanceWaitRemaining()
          );
        });

        attachPlacementHandlers();
      };

      const setCardsOut = (value: boolean) => {
        cardsAreOut = value;
        syncDrawAvailability();

        if (value) {
          setCardPhase("pile_set", "cards-out");
        }

        // Tell the cabinet shell the committed cards are set at the outlet.
        if (cabinetMode && value) {
          emitCabinetPile("set");
          persistPendingHand();
        }
      };

      const persistPendingHand = () => {
        savePendingBattleHand({version:1,enemyKey:getCurrentRound()+":"+getCurrentEnemy()?.id,playerIndex:getPlayerBattleCardIndex(),result:currentBattleResult,
          phase:dealPhase==="set"||dealPhase==="setting"?"set":dealPhase==="dealing"?"dealing":"reveal",settledSlots,
          enemyDefeat:pendingEnemyDefeatPresentation,
          struggleWinner:pendingStruggleWinner ?? getPendingBattleHand()?.struggleWinner ?? null,
          struggleCast:pendingStruggleWinner ? getAttackLandRevealState() : getPendingBattleHand()?.struggleCast,
          // The hand's result lotteries travel with it, so a restored hand
          // never draws them again (e.g. its triple Defense shield grade).
          turn:turnForHand() ?? undefined});
        saveBattleSession(buildBattleSnapshot());
      };
      const runDrawRequest = (confirmBonusResult = false) => {
        if (!canUseBattleControls()) return false;
        clearBarChance();
        // The previous game's chance reveal clears here, on the first draw
        // press of the next turn. It has to happen at this funnel rather than
        // in the fakeout branch below: a turn that presents nothing would
        // otherwise leave the last reveal frozen on screen indefinitely.
        // Any reveal for THIS turn is shown further down the same press, so
        // clearing first never eats the new one.
        hideFakeoutChanceReveal();

        // Every path that starts a game records the time here — manual, auto
        // and bonus alike — so the wait below is measured against the real
        // previous game start no matter how it was triggered.
        lastDrawStartedAt = performance.now();
        setDrawButtonPressed(false);
        if (fatalPreview) {
          if (cardsAreOut) return false;
          setBattlePresentationPhase("draw_reveal", "fatal-dev-preview");
          startNewDraw();
          setCardsOut(true);
          return true;
        }
        handleDrawButtonPress({
          cardsAreOut,
          setCardsAreOut: setCardsOut,
          drawButton,
          drawCards,
          stage,
          startNewDraw,
          preparePendingNextRound,
          resetCardsToGroup,
          drawCardsFromHolder,
          setCurrentBattleResult,
          onBonusFinished: finishBonusSequence,
          confirmBonusResult,
          immediateCommit: cabinetMode,
        });
        if(cabinetMode && cardsAreOut) persistPendingHand();
        return cardsAreOut || isDrawSequenceActive();
      };

      // The previous faces are presentation-only. The committed hand stays
      // in "set" until the last back clears its gate, including on AUTO.
      const collectThenDeal = () => {
        const returning = orbit?.state.returning;
        if (!orbit || !returning) { requestDraw(); return; }
        const started = presentationClock.now();
        const alive = aliveGuard();
        let frame = 0;
        const cancel = () => cancelAnimationFrame(frame);
        const tick = () => {
          if (!alive() || returning !== orbit.state.returning) return;
          returning.elapsed = Math.min(ORBIT_RETURN_MS, presentationClock.now() - started);
          orbit.refresh();
          if (returning.elapsed < ORBIT_RETURN_MS || presentationBlocked()) {
            frame = requestAnimationFrame(tick);
            return;
          }
          revealMotions.delete(cancel);
          orbit.state.returning = null;
          requestDraw();
        };
        revealMotions.add(cancel);
        tick();
      };

      // Pachislot wait rule. A real cabinet enforces a minimum interval between
      // one game starting and the next, measured lever-on to lever-on, so a
      // player spamming the controls still cannot exceed the cap. The press is
      // never rejected — it is accepted and held, then fires when the wait
      // expires, which is what "full wait" play feels like on a real machine.
      const requestDraw = () => {
        if(cabinetMode && cardsAreOut && dealPhase==="set") {
          if (dealBusy || orbit?.state.returning) return;
          if (presentationBlocked() || isAllySummonHoldingLever() || !canUseBattleControls()) {
            // A committed ORBIT hand has no second press. Resume after the
            // blocking presentation or overview without drawing again.
            if (orbit && ejectHoldTimer === null) {
              ejectHoldTimer = setTimeout(() => {
                ejectHoldTimer = null;
                if (!cancelled && cardsAreOut && dealPhase === "set") requestDraw();
              }, 100);
            }
            return;
          }
          // The 4.1s game wait (owner, 2026-11-28): one game's cards leave the
          // outlet at least CABINET_GAME_WAIT_MS after the last game's did. A
          // press inside the wait is held, not dropped, and the cards come out
          // the moment it ends; further presses meanwhile are absorbed.
          const waitLeft=lastEjectAt+CABINET_GAME_WAIT_MS-performance.now();
          if(waitLeft>0){
            if(ejectHoldTimer===null)ejectHoldTimer=setTimeout(()=>{ejectHoldTimer=null;if(!cancelled)requestDraw();},waitLeft);
            return;
          }
          lastEjectAt=performance.now();
          dealBusy=true;dealPhase="dealing";ejectClock=presentationClock.now();ejectStartedAt=performance.now();playSfx("drawCard");
          const duration = orbit ? ORBIT_DEAL_MS : CABINET_EJECT3D_DURATION_MS;
          if (orbit) {
            orbit.state.elapsed = 0;
            orbit.refresh();
            for (const index of [0, 1, 2]) handTimeout(() => playSfx("discard"), orbitFeedEnd(index) - 360);
          }
          const root=wrapperRef.current?.closest(".bcab-air-cabinet")?.getBoundingClientRect();
          if(root){const surface=pixiApp.canvas.getBoundingClientRect();
            // The deal aims at where the cards will wait — out in front of the
            // table — not at the bays they end up in. Clicking one is what
            // sends it down.
            const frame=revealFrame();
            landingCorners=slotTargets.map((_,index)=>projectPixiQuadToCabinet(
              orbit ? getLandedCardQuad(index) : cabinetPresentQuad(getLandedCardQuad(index),frame.verticalProjection,frame.clipTop) as Quad,
              surface,root,{width:STAGE.WIDTH,height:STAGE.HEIGHT})!);
            measuredGeometry={mouth:{x:168,y:710,width:168,height:120},bays:landingCorners};}
          emitCabinetPile("launching");consumeArmedBonusPresentation();persistPendingHand();
          flightFrame=window.requestAnimationFrame(pumpFlightClock);
          handTimeout(()=>{
            if (orbit) { orbit.state.elapsed = ORBIT_DEAL_MS; orbit.refresh(); }
            window.dispatchEvent(new CustomEvent("battle:cabinet-flight-clock",{detail:{time:ejectClock+duration}}));
            releaseCardsToTable();
            if (autoPlayEnabled) {
              if (orbit) autoProgressBusy = true;
              [0, 1, 2].forEach(index => handTimeout(() => {
                if (autoPlayEnabled) placeCardFromHover(index);
                if (orbit && index === 2) autoProgressBusy = false;
              }, 20 + index * 680 + getChanceWaitRemaining()));
            }
            ejectEndedAt=performance.now();dealBusy=false;dealPhase="ready";persistPendingHand();emitCabinetPile("consumed");},duration);
          return;
        }
        // Owner 2026-11-30: pressed again while the cards are still being set, the press is remembered and the
        // deal starts the moment they are set (a real cabinet remembers the lever through its wait).
        if (cabinetMode && dealPhase === "setting") { queuedDealPress = true; return; }
        if (presentationBlocked() || isAllySummonHoldingLever() || dealBusy || !canUseBattleControls() || !canRequestBattleDraw() || cardsAreOut) return;

        // Failure and no-freeze success results clear on the next accepted
        // Draw click, even when the cabinet's 4.1s wait holds the new deal.
        clearBarChance();

        if (pendingNextRound) {
          preparePendingNextRound();
          queuedDrawAfterRoundIntro = true;
          showCurrentRoundInsert();
          return;
        }

        const elapsed = performance.now() - lastDrawStartedAt;

        if (cabinetMode) {
          dealBusy=true;dealPhase="setting";setCount=0;emitCabinetPile("set");
          // The dock frame charges for CABINET_DRAW_CHARGE_MS after DRAW; the backs only come out once it is full.
          const chargedAt=performance.now()+CABINET_DRAW_CHARGE_MS;
          queuedDealPress=false;
          if(!runDrawRequest()){dealBusy=false;dealPhase="idle";endDrawLamp();emitCabinetPile("consumed");return;}
          const awaitCommitted=()=>{if(cancelled)return;if(!cardsAreOut){setTimeout(awaitCommitted,25);return;}
            if (orbit) {
              setCount = 3;
              dealPhase = "set";
              dealBusy = false;
              collectThenDeal();
              return;
            }
            const wait=Math.max(0,chargedAt-performance.now());
            // owner 2026-11-29: DRAW to a hand ready to pull about 1.5s (was about 2.5s)
            setCount=0;[1,2,3].forEach((count,index)=>handTimeout(()=>{setCount=count;if(index===0)playSfx("discard");emitCabinetPile("set");},wait+index*110));
            handTimeout(()=>{dealPhase="set";dealBusy=false;persistPendingHand();emitCabinetPile("set");
              if(queuedDealPress){queuedDealPress=false;requestDraw();}},wait+400);
          };setTimeout(awaitCommitted,0);
          return;
        }

        if (elapsed >= DRAW_WAIT_MS) {
          runDrawRequest();
          return;
        }

        // Already holding one press; further spam is absorbed, not queued up.
        if (waitHoldTimer !== null) return;

        waitHoldTimer = setTimeout(() => {
          waitHoldTimer = null;
          if (cancelled) return;
          if (!canUseBattleControls() || !canRequestBattleDraw() || cardsAreOut) return;
          runDrawRequest();
        }, DRAW_WAIT_MS - elapsed);
      };

      const autoProgressOnce = () => {
        if(cabinetMode&&cardsAreOut&&dealPhase==="set"){requestDraw();return;}
        if (orbit && cardsAreOut && dealPhase === "ready") {
          // AUTO can also be switched on halfway through a manual or restored hand.
          if (!autoProgressBusy && !presentationBlocked()) {
            const index = cardHitProxies.findIndex(proxy => proxy.eventMode === "static");
            if (index >= 0) orbit.pick(index);
          }
          return;
        }
        if (!canUseBattleControls() || autoProgressBusy || cardsAreOut || !canRequestBattleDraw()) return;
        if (getBonusModeState().waitingForResultConfirm) return;
        if (getNestedBonusState().waitingForResultConfirm) return;
        // Let a miss-draw card cut play out its opening before the next lever.
        if (isMissFakeCutShowing()) return;
        // The defense challenge cut holds the deal until its title and meter are read.
        if (isDefenseChallengeShowing()) return;
        // The ally spear cut (after the wall) holds it until the wall result has played.
        if (isAllySummonHoldingLever()) return;

        clearBarChance();

        if (pendingNextRound) {
          preparePendingNextRound();
          queuedDrawAfterRoundIntro = true;
          showCurrentRoundInsert();
          return;
        }

        if (cabinetMode) {
          requestDraw();
          return;
        }
        autoProgressBusy = true;
        runDrawRequest();

        setTimeout(() => {
          if (!autoPlayEnabled || isCardOverviewOpen() || cancelled) { autoProgressBusy = false; return; }
          releaseCardsToTable();

          setTimeout(() => {
            if (!autoPlayEnabled || isCardOverviewOpen() || cancelled) { autoProgressBusy = false; return; }
            placeCardFromHover(0);

            setTimeout(() => {
              if (!autoPlayEnabled || isCardOverviewOpen() || cancelled) { autoProgressBusy = false; return; }
              placeCardFromHover(1);

              setTimeout(() => {
                if (!autoPlayEnabled || isCardOverviewOpen() || cancelled) { autoProgressBusy = false; return; }
                placeCardFromHover(2);

                setTimeout(() => {
                  autoProgressBusy = false;
                }, 1300);
              }, 680);
            }, 680);
          }, 760 + getChanceWaitRemaining());
        }, 1300);
      };

      const onRoundIntroComplete = () => {
        startEnemySummon();
        if (!canRequestBattleDraw()) return;
        if (!queuedDrawAfterRoundIntro) return;
        queuedDrawAfterRoundIntro = false;
        if (autoPlayEnabled) autoProgressOnce();
        else requestDraw();
      };
      progressAfterSummon = () => {
        if (queuedDrawAfterRoundIntro && canRequestBattleDraw()) onRoundIntroComplete();
      };

      const confirmBonusResult = () => {
        if (dealBusy || !(getBonusModeState().waitingForResultConfirm || getNestedBonusState().waitingForResultConfirm)) return;
        runDrawRequest(true);
      };

      window.addEventListener("battle:round-intro-complete", onRoundIntroComplete);
      removeRoundIntroControl = () => {
        window.removeEventListener("battle:round-intro-complete", onRoundIntroComplete);
      };

      window.addEventListener("battle:confirm-bonus-result", confirmBonusResult);
      removeBonusConfirmControl = () => {
        window.removeEventListener("battle:confirm-bonus-result", confirmBonusResult);
      };

      drawButton.on("pointertap", requestDraw);

      if (cabinetMode) {
        const setAutoPlay = (enabled: boolean) => {
          autoPlayEnabled = enabled && canUseBattleControls();

          if (autoPlayTimer) {
            clearInterval(autoPlayTimer);
            autoPlayTimer = null;
          }

          if (autoPlayEnabled) {
            autoProgressOnce();
            autoPlayTimer = setInterval(() => {
              autoProgressOnce();
            }, 1000);
          }
        };
        const toggleAutoFromCabinet = (event: Event) => {
          if (!(event instanceof CustomEvent)) return;
          setAutoPlay(Boolean(event.detail));
        };

        // Leaving the pick phase goes straight into the next round's insert
        // instead of parking on an idle table until the player presses draw.
        const advanceAfterCollection = () => {
          if (!pendingNextRound) return;
          preparePendingNextRound();
          showCurrentRoundInsert();
        };

        window.addEventListener("battle:request-draw", requestDraw);
        // Cabinet release is automatic; no second-press release listener.
        window.addEventListener("battle:set-auto", toggleAutoFromCabinet);
        window.addEventListener(
          "battle:collection-dismissed",
          advanceAfterCollection
        );
        removeExternalDrawControl = () => {
          window.removeEventListener(
            "battle:collection-dismissed",
            advanceAfterCollection
          );
          window.removeEventListener("battle:request-draw", requestDraw);

        };
        removeExternalAutoControl = () => {
          window.removeEventListener("battle:set-auto", toggleAutoFromCabinet);
        };
      }

      drawButton.on("pointerdown", () => {
        setDrawButtonPressed(true);
      });

      drawButton.on("pointerup", () => {
        setDrawButtonPressed(false);
      });

      drawButton.on("pointerupoutside", () => {
        setDrawButtonPressed(false);
      });

      drawButton.on("pointercancel", () => {
        setDrawButtonPressed(false);
      });

      let previousActiveIndex = getPlayerBattleCardIndex();
      removeOverviewControl = subscribeCardOverview(() => {
        presentationClock.synchronize();
        if (isCardOverviewOpen()) {
          autoPlayEnabled = false;
          if (autoPlayTimer) clearInterval(autoPlayTimer);
          autoPlayTimer = null;
        }
        syncDrawAvailability();
      });
      removePlayerControl = subscribePlayerBattleCard(() => {
        const activeIndex = getPlayerBattleCardIndex();
        if (activeIndex === null) {
          autoPlayEnabled = false;
          if (autoPlayTimer) clearInterval(autoPlayTimer);
          autoPlayTimer = null;
        } else if (previousActiveIndex === null && getBattleMode() === "battle") {
          preparePlayerSummon(activeIndex);
        }
        previousActiveIndex = activeIndex;
        syncDrawAvailability();
      });
      const restoreCommittedStruggle = (hand: NonNullable<ReturnType<typeof getPendingBattleHand>>) => {
        if(!hand.struggleWinner) return;
        const player=getCurrentPlayerBattleCard(), enemy=getCurrentEnemy();
        startAttackLandStruggle(hand.struggleCast ?? {
          playerImage:getPlayerFaceoffImage(player?.name) ?? PLAYER_CARD_BACK_IMAGE,
          playerName:getPlayerCharacterName(player).label,
          enemyImage:getEnemyFaceoffImage(enemy?.id) ?? PLAYER_CARD_BACK_IMAGE,
          enemyName:getEnemyCharacterName(enemy).label,
        });
        if(hand.settledSlots.every(Boolean)) {
          revealAttackLandWinner(hand.struggleWinner);
          if(hand.struggleWinner === "player") armPlayerFatalModeOpening();
          pendingStruggleWinner=null;
        } else pendingStruggleWinner=hand.struggleWinner;
      };
      const pendingHand=getPendingBattleHand();
      const resumedFatal = getFatalPresentation().plan ?? (pendingHand?{...pendingHand,id:"ordinary-restored",enemy:null,playerAttack:false}:null);
      if (resumedFatal && (getBattleMode() === "battle" || getBattleMode() === "bonus")) {
        // Resume exactly this paid hand and the slots actually settled. Cards
        // in flight at unload remain unflipped; no stop is synthesized here.
        const legacyResultMissing = !resumedFatal.result;
        if(pendingHand){pendingEnemyDefeatPresentation=pendingHand.enemyDefeat;restoreCommittedStruggle(pendingHand);}
        resetCardsToGroup();
        currentTurn = pendingHand?.turn && resumedFatal.result
          ? { ...pendingHand.turn, battle: resumedFatal.result }
          : null;
        if (resumedFatal.result) setCurrentBattleResult(resumedFatal.result);
        pendingTripleDefenseGrade = resumedFatal.tripleDefenseGrade ?? null;
        cardsAreOut = true;
        cardsReleased = true;
        cardGroup.visible = false;
        drawCards.forEach((card, index) => {
          const settled = resumedFatal.settledSlots?.[index] === true;
          revealed[index] = settled;
          settledSlots[index] = settled;
          if (settled) revealedCount += 1;
          cardGroup.removeChild(card);
          stage.addChild(card);
          const origin = settled && cabinetMode ? getQuadCenter(landedCardQuads[index]) : hoverTargets[index];
          card.x = origin.x; card.y = origin.y; card.rotation = 0;
          card.alpha = 1; card.visible = true; card.scale.set(L.CARD_SCALE);
          // Legacy saves did not retain symbols. Keep neutral backs rather
          // than invent/re-lottery a hand or run unknown symbol rewards.
          card.texture = settled && !legacyResultMissing ? symbolTextures[currentBattleResult.cards[index]] : cardBackTexture;
          if (card instanceof PerspectiveMesh) {
            if (settled || cabinetMode) setMeshQuad(card, toLocalQuad(landedCardQuads[index], origin.x, origin.y, L.CARD_SCALE));
            else setHoverCardMesh(card, landedCardQuads[index], L.CARD_SCALE);
          }
          setCardPickable(index, !settled);
          card.eventMode = settled ? "none" : "static";
          if (!settled && !cabinetMode) startHoverFloat(index);
        });
        const finishLegacyRecovery = () => {
          cardsAreOut = false;
          cardsReleased = false;
          setCardPhase("idle", "legacy-fatal-recovered");
          if (pendingEnemyDefeatPresentation) commitEnemyDefeated();
          else if (!finishPlayerDefeat()) setBattlePresentationPhase("next_round_ready", "legacy-fatal-recovered");
          syncDrawAvailability();
        };
        if (legacyResultMissing) {
          const legacyGuard = aliveGuard();
          drawCards.forEach((card, index) => {
            const stopLegacyCard = () => {
              if (!legacyGuard() || getFatalPresentation().plan?.id !== resumedFatal.id ||
                isCardOverviewOpen() || settledSlots[index]) return;
              settledSlots[index] = revealed[index] = true;
              stopHoverFloat(index);
              setCardPickable(index, false);
              card.eventMode = "none";
              const origin = cabinetMode ? getQuadCenter(landedCardQuads[index]) : slotTargets[index];
              card.x = origin.x; card.y = origin.y; card.rotation = 0;
              if (card instanceof PerspectiveMesh) setMeshQuad(card, toLocalQuad(landedCardQuads[index], origin.x, origin.y, L.CARD_SCALE));
              revealedCount += 1;
              setFatalStops(revealedCount as 1 | 2 | 3, settledSlots);
              saveBattleSession(buildBattleSnapshot());
              if (revealedCount === 3) completeFatalSequence(finishLegacyRecovery);
            };
            card.on("pointertap", stopLegacyCard);
            cardHitProxies[index]?.on("pointertap", stopLegacyCard);
          });
        } else attachPlacementHandlers();
        setBattlePresentationPhase("draw_reveal", "fatal-continue-hand");
        setCardPhase(revealedCount === 3 ? "clearing" : "hovering", "fatal-continue");
        if(pendingHand?.phase==="set") {
          drawCards.forEach((card,index)=>{card.visible=false;setCardPickable(index,false);});cardsReleased=false;
          dealPhase="set";setCount=3;dealBusy=false;pendingEnemyDefeatPresentation=pendingHand.enemyDefeat;
          if (orbit) requestDraw();
          else emitCabinetPile("set");
        } else {
          if (orbit) {
            dealPhase = "ready";
            orbit.state.elapsed = ORBIT_DEAL_MS;
            settledSlots.forEach((settled, index) => {
              if (settled && !legacyResultMissing) {
                orbit.state.cards[index] = { symbol: currentBattleResult.cards[index], time: ORBIT_FLIP_MS };
              }
            });
            orbit.refresh();
            emitCabinetPile("consumed");
          }
          if (revealedCount === 3) completeFatalSequence(legacyResultMissing ? finishLegacyRecovery : finishRevealedHand);
        }
        syncDrawAvailability();
      } else if (getBattleMode() === "battle" && getBattleState() === "playing") {
        showCurrentRoundInsert();
      } else if (getBattleMode() === "bonus") {
        setBattlePresentationPhase("next_round_ready", "bonus-stage-ready");
      }
      window.dispatchEvent(new Event("battle:stage-ready"));

    };

    init();

    return () => {
      cancelled = true;
      clearTableCards();
      removeFatalContext?.();
      removeVisibilityClock?.();
      if (flightFrame !== null) window.cancelAnimationFrame(flightFrame);

      disposeDeal?.();
      disposeDeal = null;
      disposeHandTimers?.();
      disposeHandTimers = null;

      if (autoPlayTimer) {
        clearInterval(autoPlayTimer);
        autoPlayTimer = null;
      }

      if (waitHoldTimer) {
        clearTimeout(waitHoldTimer);
        waitHoldTimer = null;
      }
      if (ejectHoldTimer) {
        clearTimeout(ejectHoldTimer);
        ejectHoldTimer = null;
      }


      removeExternalDrawControl?.();
      removeExternalDrawControl = null;
      removeExternalAutoControl?.();
      removeExternalAutoControl = null;
      removeRoundIntroControl?.();
      removeRoundIntroControl = null;
      removeBonusConfirmControl?.();
      removeBonusConfirmControl = null;
      removeCardSweep?.();
      removeCardSweep = null;
      removeFlowControl?.();
      removeFlowControl = null;
      removePlayerControl?.();
      removePlayerControl = null;
      removeOverviewControl?.();
      removeOverviewControl = null;

      if (app) {
        try {
          app.destroy(false);
        } catch (error) {
          console.warn("Pixi cleanup warning:", error);
        }

        app = null;
      }
    };
  }, []);

  return (
    <div
      ref={wrapperRef}
      className={`w-full flex items-center justify-center ${
        cabinetMode ? "battle-pixi-cabinet-surface" : ""
      }`}
    />
  );
}
