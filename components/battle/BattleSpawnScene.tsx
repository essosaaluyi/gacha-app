"use client";

import type { CSSProperties } from "react";
import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { currentCardFrontImage, enemyCardFrontImage, PLAYER_CARD_BACK_IMAGE, playerCardFrontImage } from "@/lib/cards/cardAssets";
import { readAllyPresentation, allyPresentationKey, ALLY_PRESENTATION_KEY, type AllyPresentation } from "@/lib/battle-pixi/presentation/allyPresentation";
import allyStyles from "./AllyPresentation.module.css";
import { BattleRigCanvas, type BattleRigStatus } from "./rigby/BattleRigCanvas";
import type { BattleRigId } from "./rigby/battleRigAssets";

import {
  getBattlePresentationFlow,
  subscribeBattlePresentationFlow,
  completeBattleSummon,
  claimBattleSummonSound,
} from "@/lib/battle-pixi/state/battlePresentationFlowStore";
import { playSfx } from "@/lib/audio/sfxStore";
import {
  getCurrentEnemy,
  subscribeCurrentEnemy,
} from "@/lib/battle-pixi/state/currentEnemyStore";
import type { EnemyId } from "@/lib/battle-pixi/config/enemyConfig";
import {
  battleEnemies,
  type BattleEnemy,
} from "@/lib/battle-pixi/config/enemyConfig";
import {
  getEnemyCharacterName,
  getPlayerCharacterName,
} from "@/lib/battle-pixi/config/characterNames";
import {
  getCurrentPlayerBattleCard,
  getPlayerBattleCardIndex,
  subscribePlayerBattleCard,
} from "@/lib/battle-pixi/state/playerBattleCardStore";
import {
  normalizeSavedRevealLayers,
  type RevealLayerMap,
  type SavedRevealLayers,
} from "./revealPresetSafety";

type RevealTimeline = {
  startMs: number;
  endMs: number;
};

type RevealPreset = {
  id: string;
  name: string;
  storageKey: string;
  cardImage: string;
  characterFrameWidth?: number;
  standFrameCount: number;
  idleFrameCount: number;
  standFrameMs: number;
  idleFrameMs: number;
  standStartFrame: number;
  idleStartFrame: number;
  standTransformOrigin: string;
  idleTransformOrigin: string;
  durationMs: number;
  timeline: {
    cardBack: RevealTimeline;
    cardFront: RevealTimeline;
    particle: RevealTimeline;
    burst: RevealTimeline;
    shadow: RevealTimeline;
    stand: RevealTimeline;
    idle: RevealTimeline;
  };
  layers: RevealLayerMap;
  standFrameSrc: (index: number) => string;
  idleFrameSrc: (index: number) => string;
  /** Optional transparent loop used instead of decoding a full PNG sequence. */
  sequenceVideo?: string;
  sequencePoster?: string;
  /** True when no character sequence exists yet and card art is the identity-safe fallback. */
  staticCardFallback?: boolean;
};

type SpawnStyle = CSSProperties & Record<`--${string}`, string>;

const baseTimeline = {
  cardBack: { startMs: 0, endMs: 1700 },
  cardFront: { startMs: 1700, endMs: 3150 },
  particle: { startMs: 2050, endMs: 3950 },
  burst: { startMs: 2050, endMs: 3550 },
  shadow: { startMs: 2600, endMs: 7600 },
  stand: { startMs: 2600, endMs: 5558 },
  idle: { startMs: 5558, endMs: 7600 },
} satisfies RevealPreset["timeline"];

const mamiLayers = {
  cardBack: { x: 142, y: 290, scale: 1, opacity: 1, visible: true },
  cardFront: { x: 142, y: 290, scale: 1, opacity: 0.62, visible: true },
  particle: { x: -82.2, y: 106.4, scale: 1.2, opacity: 1, visible: true },
  burst: { x: 132.6, y: 315.2, scale: 1, opacity: 0.26, visible: true },
  shadow: { x: 154.02, y: 561.22, scale: 1, opacity: 0.95, visible: true },
  stand: { x: 88.2, y: 265.6, scale: 1, opacity: 1, visible: true },
  idle: { x: 56.2, y: 256.4, scale: 1, opacity: 1, visible: true },
} satisfies RevealPreset["layers"];

const r1TripletsBabyDragonLayers = {
  cardBack: { x: 142, y: 290, scale: 1, opacity: 1, visible: true },
  cardFront: { x: 142, y: 290, scale: 1, opacity: 0.62, visible: true },
  particle: { x: -82.2, y: 106.4, scale: 1.2, opacity: 1, visible: true },
  burst: { x: 132.6, y: 315.2, scale: 1, opacity: 0.26, visible: true },
  shadow: { x: 174.3, y: 533.49, scale: 1, opacity: 0.95, visible: true },
  stand: { x: 64, y: 234, scale: 1, opacity: 1, visible: true },
  idle: { x: 64, y: 234, scale: 1, opacity: 1, visible: true },
} satisfies RevealPreset["layers"];

const greenScaleDragonLayers = {
  cardBack: { x: 142, y: 290, scale: 1, opacity: 1, visible: true },
  cardFront: { x: 142, y: 290, scale: 1, opacity: 0.62, visible: true },
  particle: { x: -82.2, y: 106.4, scale: 1.2, opacity: 1, visible: true },
  burst: { x: 132.6, y: 315.2, scale: 1, opacity: 0.26, visible: true },
  shadow: { x: 159.1, y: 531, scale: 1.25, opacity: 0.95, visible: true },
  stand: { x: 86.9, y: 277.97, scale: 1, opacity: 1, visible: true },
  idle: { x: 86.9, y: 277.97, scale: 1, opacity: 1, visible: true },
} satisfies RevealPreset["layers"];

const dragonRaiderLayers = {
  cardBack: { x: 142, y: 290, scale: 1, opacity: 1, visible: true },
  cardFront: { x: 142, y: 290, scale: 1, opacity: 0.62, visible: true },
  particle: { x: -82.2, y: 106.4, scale: 1.2, opacity: 1, visible: true },
  burst: { x: 132.6, y: 315.2, scale: 1, opacity: 0.26, visible: true },
  shadow: { x: 159.1, y: 531, scale: 1.25, opacity: 0.95, visible: true },
  stand: { x: 56.3, y: 284.6, scale: 1, opacity: 1, visible: true },
  idle: { x: 56.3, y: 284.6, scale: 1, opacity: 1, visible: true },
} satisfies RevealPreset["layers"];

const youngKnightLayers = {
  cardBack: { x: 142, y: 290, scale: 1, opacity: 1, visible: true },
  cardFront: { x: 142, y: 290, scale: 1, opacity: 0.62, visible: true },
  particle: { x: -82.2, y: 106.4, scale: 1.2, opacity: 1, visible: true },
  burst: { x: 132.6, y: 315.2, scale: 1, opacity: 0.26, visible: true },
  shadow: { x: 159.1, y: 531, scale: 1.25, opacity: 0.95, visible: true },
  stand: { x: 68.03, y: 288.87, scale: 1.09, opacity: 1, visible: true },
  idle: { x: 68.03, y: 288.87, scale: 1.09, opacity: 1, visible: true },
} satisfies RevealPreset["layers"];

const necroRunnerLayers = {
  cardBack: { x: 142, y: 290, scale: 1, opacity: 1, visible: true },
  cardFront: { x: 142, y: 290, scale: 1, opacity: 0.62, visible: true },
  particle: { x: -82.2, y: 106.4, scale: 1.2, opacity: 1, visible: true },
  burst: { x: 132.6, y: 315.2, scale: 1, opacity: 0.26, visible: true },
  shadow: { x: 159.1, y: 531, scale: 1.25, opacity: 0.95, visible: true },
  stand: { x: 68.03, y: 288.87, scale: 1.35, opacity: 1, visible: true },
  idle: { x: 68.03, y: 288.87, scale: 1.35, opacity: 1, visible: true },
} satisfies RevealPreset["layers"];

// SR4 Night Crawler. Only an idle sequence was authored, so stand and idle
// both read from it — the same arrangement vigilante and necro-runner use.
// Layer placement starts from the necro-runner values (same 960x960 frame
// size) and is retunable in the layer workstation via the storage key below.
const nightCrawlerLayers = {
  cardBack: { x: 142, y: 290, scale: 1, opacity: 1, visible: true },
  cardFront: { x: 142, y: 290, scale: 1, opacity: 0.62, visible: true },
  particle: { x: -82.2, y: 106.4, scale: 1.2, opacity: 1, visible: true },
  burst: { x: 132.6, y: 315.2, scale: 1, opacity: 0.26, visible: true },
  shadow: { x: 159.1, y: 531, scale: 1.25, opacity: 0.95, visible: true },
  stand: { x: 68.03, y: 288.87, scale: 1.35, opacity: 1, visible: true },
  idle: { x: 68.03, y: 288.87, scale: 1.35, opacity: 1, visible: true },
} satisfies RevealPreset["layers"];

const redTornDragonLayers = {
  cardBack: { x: 142, y: 290, scale: 1, opacity: 1, visible: true },
  cardFront: { x: 142, y: 290, scale: 1, opacity: 0.62, visible: true },
  particle: { x: -82.2, y: 106.4, scale: 1.2, opacity: 1, visible: true },
  burst: { x: 132.6, y: 315.2, scale: 1, opacity: 0.26, visible: true },
  shadow: { x: 188, y: 542, scale: 1.25, opacity: 0.95, visible: true },
  stand: { x: 59, y: 362, scale: 1.3, opacity: 1, visible: true },
  idle: { x: 59, y: 362, scale: 1.3, opacity: 1, visible: false },
} satisfies RevealPreset["layers"];

const redTornDragonTimeline = {
  ...baseTimeline,
  stand: { startMs: 2600, endMs: 7600 },
  idle: { startMs: 7600, endMs: 7600 },
} satisfies RevealPreset["timeline"];

const vigilanteLayers = {
  cardBack: { x: 142, y: 290, scale: 1, opacity: 1, visible: true },
  cardFront: { x: 142, y: 290, scale: 1, opacity: 0.62, visible: true },
  particle: { x: -82.2, y: 106.4, scale: 1.2, opacity: 1, visible: true },
  burst: { x: 132.6, y: 315.2, scale: 1, opacity: 0.26, visible: true },
  shadow: { x: 158.66, y: 543.34, scale: 1.25, opacity: 0.95, visible: true },
  stand: { x: -401, y: 70, scale: 0.3893, opacity: 1, visible: true },
  idle: { x: -401, y: 70, scale: 0.3893, opacity: 1, visible: false },
} satisfies RevealPreset["layers"];

const vigilanteTimeline = {
  ...baseTimeline,
  stand: { startMs: 2600, endMs: 7600 },
  idle: { startMs: 7600, endMs: 7600 },
} satisfies RevealPreset["timeline"];

const vigilanteIdleFrameSrc = (index: number) =>
  `/images/battle-characters/vigilante/idle.v2/${index.toString().padStart(4, "0")}.webp`;

const thunderDragonLayers = {
  cardBack: { x: 142, y: 290, scale: 1, opacity: 1, visible: true },
  cardFront: { x: 142, y: 290, scale: 1, opacity: 0.62, visible: true },
  particle: { x: -82.2, y: 106.4, scale: 1.2, opacity: 1, visible: true },
  burst: { x: 132.6, y: 315.2, scale: 1, opacity: 0.26, visible: true },
  shadow: { x: 185, y: 542, scale: 1.35, opacity: 0.95, visible: true },
  stand: { x: -328.13, y: 2.8, scale: 0.6, opacity: 1, visible: true },
  idle: { x: -328.13, y: 2.8, scale: 0.6, opacity: 1, visible: false },
} satisfies RevealPreset["layers"];

const thunderDragonIdleFrameSrc = (index: number) =>
  `/images/battle-characters/thunder-dragon/idle.v2/${index.toString().padStart(4, "0")}.webp`;

const thunderDragonTimeline = {
  ...baseTimeline,
  stand: { startMs: 2600, endMs: 7600 },
  idle: { startMs: 7600, endMs: 7600 },
} satisfies RevealPreset["timeline"];

const bloodManLayers = {
  cardBack: { x: 142, y: 290, scale: 1, opacity: 1, visible: true },
  cardFront: { x: 142, y: 290, scale: 1, opacity: 0.62, visible: true },
  particle: { x: -82.2, y: 106.4, scale: 1.2, opacity: 1, visible: true },
  burst: { x: 132.6, y: 315.2, scale: 1, opacity: 0.26, visible: true },
  shadow: { x: 185, y: 542, scale: 1.35, opacity: 0.95, visible: true },
  stand: { x: -310, y: 11, scale: 0.42, opacity: 1, visible: true },
  idle: { x: -310, y: 11, scale: 0.42, opacity: 1, visible: false },
} satisfies RevealPreset["layers"];

const bloodManTimeline = {
  ...baseTimeline,
  stand: { startMs: 2600, endMs: 7600 },
  idle: { startMs: 7600, endMs: 7600 },
} satisfies RevealPreset["timeline"];

const ghostOfEmperorLayers = {
  cardBack: { x: 142, y: 290, scale: 1, opacity: 1, visible: true },
  cardFront: { x: 142, y: 290, scale: 1, opacity: 0.62, visible: true },
  particle: { x: -82.2, y: 106.4, scale: 1.2, opacity: 1, visible: true },
  burst: { x: 132.6, y: 315.2, scale: 1, opacity: 0.26, visible: true },
  shadow: { x: 185, y: 542, scale: 1.35, opacity: 0.95, visible: true },
  stand: { x: -310, y: 1, scale: 0.483, opacity: 1, visible: true },
  idle: { x: -310, y: 1, scale: 0.483, opacity: 1, visible: false },
} satisfies RevealPreset["layers"];

const ghostOfEmperorTimeline = {
  ...baseTimeline,
  stand: { startMs: 2600, endMs: 7600 },
  idle: { startMs: 7600, endMs: 7600 },
} satisfies RevealPreset["timeline"];

const whiteKnightLayers = {
  cardBack: { x: 142, y: 290, scale: 1, opacity: 1, visible: true },
  cardFront: { x: 142, y: 290, scale: 1, opacity: 0.62, visible: true },
  particle: { x: -82.2, y: 106.4, scale: 1.2, opacity: 1, visible: true },
  burst: { x: 132.6, y: 315.2, scale: 1, opacity: 0.26, visible: true },
  shadow: { x: 147.67, y: 547.33, scale: 1.35, opacity: 0.95, visible: true },
  stand: { x: -245.27, y: -51.8, scale: 0.45, opacity: 1, visible: true },
  idle: { x: -225, y: 25, scale: 0.45, opacity: 1, visible: false },
} satisfies RevealPreset["layers"];

const whiteKnightTimeline = {
  ...baseTimeline,
  stand: { startMs: 2600, endMs: 7600 },
  idle: { startMs: 7600, endMs: 7600 },
} satisfies RevealPreset["timeline"];

const doubleStrikerLayers = {
  cardBack: { x: 142, y: 290, scale: 1, opacity: 1, visible: true },
  cardFront: { x: 142, y: 290, scale: 1, opacity: 0.62, visible: true },
  particle: { x: -82.2, y: 106.4, scale: 1.2, opacity: 1, visible: true },
  burst: { x: 132.6, y: 315.2, scale: 1, opacity: 0.26, visible: true },
  shadow: { x: 147.67, y: 547.33, scale: 1.35, opacity: 0.95, visible: true },
  stand: { x: -245.27, y: -51.8, scale: 0.36, opacity: 1, visible: true },
  idle: { x: -245.27, y: -51.8, scale: 0.36, opacity: 1, visible: false },
} satisfies RevealPreset["layers"];

const doubleStrikerTimeline = {
  ...baseTimeline,
  stand: { startMs: 2600, endMs: 7600 },
  idle: { startMs: 7600, endMs: 7600 },
} satisfies RevealPreset["timeline"];

const brokenDollLayers = {
  cardBack: { x: 142, y: 290, scale: 1, opacity: 1, visible: true },
  cardFront: { x: 142, y: 290, scale: 1, opacity: 0.62, visible: true },
  particle: { x: -29.2, y: 106.4, scale: 1.2, opacity: 1, visible: true },
  burst: { x: 132.6, y: 315.2, scale: 1, opacity: 0.26, visible: true },
  shadow: { x: 147.67, y: 547.33, scale: 1.35, opacity: 0.95, visible: true },
  stand: { x: -245.27, y: -51.8, scale: 0.306, opacity: 1, visible: true },
  idle: { x: -245.27, y: -51.8, scale: 0.306, opacity: 1, visible: false },
} satisfies RevealPreset["layers"];

const brokenDollTimeline = {
  ...baseTimeline,
  stand: { startMs: 2600, endMs: 7600 },
  idle: { startMs: 7600, endMs: 7600 },
} satisfies RevealPreset["timeline"];

const enemyOneLayers = {
  cardBack: { x: 968, y: 290, scale: 1, opacity: 1, visible: true },
  cardFront: { x: 968, y: 290, scale: 1, opacity: 0.62, visible: true },
  particle: { x: 800.8, y: 106.4, scale: 1.2, opacity: 1, visible: true },
  burst: { x: 957.4, y: 315.2, scale: 1, opacity: 0.26, visible: true },
  shadow: { x: 967.63, y: 547.33, scale: 1.35, opacity: 0.95, visible: true },
  stand: { x: 850.07, y: 204.2, scale: 1.02, opacity: 1, visible: true },
  idle: { x: 1045.27, y: -51.8, scale: 1.02, opacity: 1, visible: false },
} satisfies RevealPreset["layers"];

const enemyOnePreset = {
  id: "enemy-one",
  name: "Enemy 1",
  storageKey: "enemy-one-layer-workstation-timeline-v3",
  cardImage: enemyCardFrontImage(1),
  // Match the workstation's intended on-stage canvas size. The PNG source is
  // 960px wide, but the reveal layout is authored at this display width.
  characterFrameWidth: 430,
  standFrameCount: 121,
  idleFrameCount: 121,
  standFrameMs: 1000 / 24,
  idleFrameMs: 1000 / 24,
  standStartFrame: 0,
  idleStartFrame: 0,
  standTransformOrigin: "50% 50%",
  idleTransformOrigin: "50% 50%",
  durationMs: 7600,
  timeline: {
    ...baseTimeline,
    stand: { startMs: 2600, endMs: 7600 },
    idle: { startMs: 7600, endMs: 7600 },
  },
  layers: enemyOneLayers,
  standFrameSrc: (index: number) =>
    `/images/battle-characters/enemy-one/idle.v2/${index
      .toString()
      .padStart(4, "0")}.webp`,
  idleFrameSrc: (index: number) =>
    `/images/battle-characters/enemy-one/idle.v2/${index
      .toString()
      .padStart(4, "0")}.webp`,
} satisfies RevealPreset;

const enemyTwoLayers = {
  cardBack: { x: 968, y: 290, scale: 1, opacity: 1, visible: true },
  cardFront: { x: 968, y: 290, scale: 1, opacity: 0.62, visible: true },
  particle: { x: 800.8, y: 106.4, scale: 1.2, opacity: 1, visible: true },
  burst: { x: 957.4, y: 315.2, scale: 1, opacity: 0.26, visible: true },
  shadow: { x: 967.63, y: 547.33, scale: 1.35, opacity: 0.95, visible: true },
  stand: { x: 865, y: 220.2, scale: 0.95, opacity: 1, visible: true },
  idle: { x: 1045.27, y: -51.8, scale: 0.95, opacity: 1, visible: false },
} satisfies RevealPreset["layers"];

const enemyTwoPreset = {
  id: "enemy-two",
  name: "Enemy 2",
  storageKey: "enemy-two-layer-workstation-timeline-v1",
  cardImage: enemyCardFrontImage(2),
  characterFrameWidth: 430,
  standFrameCount: 120,
  idleFrameCount: 120,
  standFrameMs: 40,
  idleFrameMs: 40,
  standStartFrame: 0,
  idleStartFrame: 0,
  standTransformOrigin: "50% 50%",
  idleTransformOrigin: "50% 50%",
  durationMs: 7600,
  timeline: {
    ...baseTimeline,
    stand: { startMs: 2600, endMs: 7600 },
    idle: { startMs: 7600, endMs: 7600 },
  },
  layers: enemyTwoLayers,
  standFrameSrc: (index: number) =>
    `/images/battle-characters/enemy-two/idle/${index
      .toString()
      .padStart(4, "0")}.png`,
  idleFrameSrc: (index: number) =>
    `/images/battle-characters/enemy-two/idle/${index
      .toString()
      .padStart(4, "0")}.png`,
} satisfies RevealPreset;

// Enemy 4 starts from the verified Enemy 2 right-side layout. Its workstation
// storage is intentionally separate so later placement tuning stays isolated.
const enemyFourLayers = {
  cardBack: { x: 968, y: 290, scale: 1, opacity: 1, visible: true },
  cardFront: { x: 968, y: 290, scale: 1, opacity: 0.62, visible: true },
  particle: { x: 800.8, y: 106.4, scale: 1.2, opacity: 1, visible: true },
  burst: { x: 957.4, y: 315.2, scale: 1, opacity: 0.26, visible: true },
  shadow: { x: 967.63, y: 547.33, scale: 1.35, opacity: 0.95, visible: true },
  stand: { x: 850.07, y: 204.2, scale: 0.816, opacity: 1, visible: true },
  idle: { x: 1045.27, y: -51.8, scale: 0.816, opacity: 1, visible: false },
} satisfies RevealPreset["layers"];

const enemyFourPreset = {
  id: "enemy-four",
  name: "Enemy 4",
  storageKey: "enemy-four-layer-workstation-timeline-v1",
  cardImage: enemyCardFrontImage(4),
  characterFrameWidth: 430,
  standFrameCount: 122,
  idleFrameCount: 122,
  standFrameMs: 40,
  idleFrameMs: 40,
  standStartFrame: 0,
  idleStartFrame: 0,
  standTransformOrigin: "50% 50%",
  idleTransformOrigin: "50% 50%",
  durationMs: 7600,
  timeline: {
    ...baseTimeline,
    stand: { startMs: 2600, endMs: 7600 },
    idle: { startMs: 7600, endMs: 7600 },
  },
  layers: enemyFourLayers,
  standFrameSrc: (index: number) =>
    `/images/battle-characters/enemy-four/idle/${index
      .toString()
      .padStart(4, "0")}.png`,
  idleFrameSrc: (index: number) =>
    `/images/battle-characters/enemy-four/idle/${index
      .toString()
      .padStart(4, "0")}.png`,
} satisfies RevealPreset;

// Enemy 6 inherits the established right-side enemy reveal layout. Its
// workstation storage stays independent so placement work never overwrites
// the Enemy 4 preset.
const enemySixLayers = {
  cardBack: { x: 968, y: 290, scale: 1, opacity: 1, visible: true },
  cardFront: { x: 968, y: 290, scale: 1, opacity: 0.62, visible: true },
  particle: { x: 800.8, y: 106.4, scale: 1.2, opacity: 1, visible: true },
  burst: { x: 957.4, y: 315.2, scale: 1, opacity: 0.26, visible: true },
  shadow: { x: 967.63, y: 547.33, scale: 1.35, opacity: 0.95, visible: true },
  stand: { x: 850.07, y: 204.2, scale: 0.816, opacity: 1, visible: true },
  idle: { x: 1045.27, y: -51.8, scale: 0.816, opacity: 1, visible: false },
} satisfies RevealPreset["layers"];

const enemySixPreset = {
  id: "enemy-six",
  name: "Enemy 6",
  storageKey: "enemy-six-layer-workstation-timeline-v1",
  cardImage: enemyCardFrontImage(6),
  characterFrameWidth: 430,
  standFrameCount: 122,
  idleFrameCount: 122,
  standFrameMs: 40,
  idleFrameMs: 40,
  standStartFrame: 0,
  idleStartFrame: 0,
  standTransformOrigin: "50% 50%",
  idleTransformOrigin: "50% 50%",
  durationMs: 7600,
  timeline: {
    ...baseTimeline,
    stand: { startMs: 2600, endMs: 7600 },
    idle: { startMs: 7600, endMs: 7600 },
  },
  layers: enemySixLayers,
  standFrameSrc: (index: number) =>
    `/images/battle-characters/enemy-six/idle/${index
      .toString()
      .padStart(4, "0")}.png`,
  idleFrameSrc: (index: number) =>
    `/images/battle-characters/enemy-six/idle/${index
      .toString()
      .padStart(4, "0")}.png`,
} satisfies RevealPreset;

const enemySevenLayers = {
  cardBack: { x: 968, y: 290, scale: 1, opacity: 1, visible: true },
  cardFront: { x: 968, y: 290, scale: 1, opacity: 0.62, visible: true },
  particle: { x: 800.8, y: 106.4, scale: 1.2, opacity: 1, visible: true },
  burst: { x: 957.4, y: 315.2, scale: 1, opacity: 0.26, visible: true },
  shadow: { x: 967.63, y: 547.33, scale: 1.35, opacity: 0.95, visible: true },
  stand: { x: 840.47, y: 217, scale: 0.91, opacity: 1, visible: true },
  idle: { x: 1045.27, y: -51.8, scale: 0.91, opacity: 1, visible: false },
} satisfies RevealPreset["layers"];

const enemySevenPreset = {
  id: "enemy-seven",
  name: "Enemy 7",
  storageKey: "enemy-seven-layer-workstation-timeline-v1",
  cardImage: enemyCardFrontImage(7),
  characterFrameWidth: 430,
  standFrameCount: 119,
  idleFrameCount: 119,
  standFrameMs: 40,
  idleFrameMs: 40,
  standStartFrame: 0,
  idleStartFrame: 0,
  standTransformOrigin: "50% 50%",
  idleTransformOrigin: "50% 50%",
  durationMs: 7600,
  timeline: {
    ...baseTimeline,
    stand: { startMs: 2600, endMs: 7600 },
    idle: { startMs: 7600, endMs: 7600 },
  },
  layers: enemySevenLayers,
  standFrameSrc: (index: number) =>
    `/images/battle-characters/enemy-seven/idle/${index
      .toString()
      .padStart(4, "0")}.png`,
  idleFrameSrc: (index: number) =>
    `/images/battle-characters/enemy-seven/idle/${index
      .toString()
      .padStart(4, "0")}.png`,
} satisfies RevealPreset;

// Enemy 8 has one authored idle sequence. Stand and idle intentionally read
// from that same loop; using the generic fallback here enlarges the enemy card
// into the fighter layer instead of showing the character.
const enemyEightLayers = {
  cardBack: { x: 968, y: 290, scale: 1, opacity: 1, visible: true },
  cardFront: { x: 968, y: 290, scale: 1, opacity: 0.62, visible: true },
  particle: { x: 800.8, y: 106.4, scale: 1.2, opacity: 1, visible: true },
  burst: { x: 957.4, y: 315.2, scale: 1, opacity: 0.26, visible: true },
  shadow: { x: 967.63, y: 547.33, scale: 1.35, opacity: 0.95, visible: true },
  stand: { x: 850.07, y: 189.6, scale: 0.816, opacity: 1, visible: true },
  idle: { x: 1045.27, y: -51.8, scale: 0.816, opacity: 1, visible: false },
} satisfies RevealPreset["layers"];

const enemyEightPreset = {
  id: "enemy-eight",
  name: "Enemy 8",
  storageKey: "enemy-eight-layer-workstation-timeline-v1",
  cardImage: enemyCardFrontImage(8),
  characterFrameWidth: 430,
  standFrameCount: 121,
  idleFrameCount: 121,
  standFrameMs: 40,
  idleFrameMs: 40,
  standStartFrame: 0,
  idleStartFrame: 0,
  standTransformOrigin: "50% 50%",
  idleTransformOrigin: "50% 50%",
  durationMs: 7600,
  timeline: {
    ...baseTimeline,
    stand: { startMs: 2600, endMs: 7600 },
    idle: { startMs: 7600, endMs: 7600 },
  },
  layers: enemyEightLayers,
  sequenceVideo: "/images/battle-characters/enemy-eight/enemy-eight-idle.webm",
  standFrameSrc: (index: number) =>
    `/images/battle-characters/enemy-eight/idle/${index
      .toString()
      .padStart(4, "0")}.png`,
  idleFrameSrc: (index: number) =>
    `/images/battle-characters/enemy-eight/idle/${index
      .toString()
      .padStart(4, "0")}.png`,
} satisfies RevealPreset;

function enemyVideoPreset(id: EnemyId, word: string, frames: number): RevealPreset {
  const root = `/images/battle-characters/enemy-${word}`;
  return {
    ...enemyEightPreset,
    id: `enemy-${word}`,
    name: battleEnemies[id].name,
    storageKey: `enemy-${word}-layer-workstation-timeline-v1`,
    cardImage: battleEnemies[id].image,
    standFrameCount: frames,
    idleFrameCount: frames,
    sequenceVideo: `${root}/enemy-${word}-idle.webm`,
    sequencePoster: `${root}/poster.png`,
    standFrameSrc: () => `${root}/poster.png`,
    idleFrameSrc: () => `${root}/poster.png`,
  };
}

// Summon animations that have authored frame sequences today. Do not fall
// back to another enemy's sequence: that makes the reveal visibly contradict
// the card and opponent name. Missing sequences use that enemy's own card art
// as a temporary identity-safe visual until a character animation is authored.
const ENEMY_PRESETS_BY_ID: Partial<Record<EnemyId, RevealPreset>> = {
  1: enemyOnePreset,
  2: enemyTwoPreset,
  3: enemyVideoPreset(3, "three", 121),
  4: enemyFourPreset,
  5: enemyVideoPreset(5, "five", 83),
  6: enemySixPreset,
  7: enemySevenPreset,
  8: enemyEightPreset,
  9: enemyVideoPreset(9, "nine", 123),
  10: enemyVideoPreset(10, "ten", 84),
  11: enemyVideoPreset(11, "eleven", 120),
  12: enemyVideoPreset(12, "twelve", 120),
  13: enemyVideoPreset(13, "thirteen", 120),
};

const enemyCardFallbackLayers = {
  ...enemySevenLayers,
  stand: { ...enemySevenLayers.stand, scale: 0.76 },
  idle: { ...enemySevenLayers.idle, scale: 0.76 },
} satisfies RevealPreset["layers"];

function createEnemyCardFallback(enemy: BattleEnemy): RevealPreset {
  return {
    id: `enemy-${enemy.id}-card-fallback`,
    name: enemy.name,
    storageKey: `enemy-${enemy.id}-card-fallback`,
    cardImage: enemy.image,
    characterFrameWidth: 430,
    standFrameCount: 1,
    idleFrameCount: 1,
    standFrameMs: 1000,
    idleFrameMs: 1000,
    standStartFrame: 0,
    idleStartFrame: 0,
    standTransformOrigin: "50% 82%",
    idleTransformOrigin: "50% 82%",
    durationMs: 7600,
    timeline: {
      ...baseTimeline,
      stand: { startMs: 2600, endMs: 7600 },
      idle: { startMs: 7600, endMs: 7600 },
    },
    layers: enemyCardFallbackLayers,
    standFrameSrc: () => enemy.image,
    idleFrameSrc: () => enemy.image,
    staticCardFallback: true,
  };
}

const ENEMY_CARD_FALLBACK_PRESETS: Record<EnemyId, RevealPreset> =
  Object.fromEntries(
    (Object.keys(battleEnemies) as unknown as EnemyId[]).map((id) => [
      id,
      createEnemyCardFallback(battleEnemies[id]),
    ])
  ) as Record<EnemyId, RevealPreset>;

function enemyPresetFor(enemy: BattleEnemy | null) {
  if (!enemy) return enemySevenPreset;
  return (
    ENEMY_PRESETS_BY_ID[enemy.id] ?? ENEMY_CARD_FALLBACK_PRESETS[enemy.id]
  );
}

const youngKnightTimeline = {
  ...baseTimeline,
  stand: { startMs: 2600, endMs: 4660 },
  idle: { startMs: 4661, endMs: 7600 },
} satisfies RevealPreset["timeline"];

const revealPresets = {
  mami: {
    id: "mami",
    name: "Mami",
    storageKey: "mami-layer-workstation-timeline-v3",
    cardImage: playerCardFrontImage("UR1"),
    standFrameCount: 87,
    idleFrameCount: 90,
    standFrameMs: 34,
    idleFrameMs: 40,
    standStartFrame: 0,
    idleStartFrame: 0,
    standTransformOrigin: "50% 82%",
    idleTransformOrigin: "50% 82%",
    durationMs: 7600,
    timeline: baseTimeline,
    layers: mamiLayers,
    standFrameSrc: (index: number) =>
      `/images/battle-characters/mami/stand/${index
        .toString()
        .padStart(4, "0")}.webp`,
    idleFrameSrc: (index: number) =>
      `/images/battle-characters/mami/idle/Sequence${index
        .toString()
        .padStart(2, "0")}.webp`,
  },
  r1TripletsBabyDragon: {
    id: "r1-triplets-baby-dragon",
    name: "Triplets Baby Dragon",
    storageKey: "r1-triplets-baby-dragon-layer-workstation-timeline-v2",
    cardImage: playerCardFrontImage("R1"),
    standFrameCount: 82,
    idleFrameCount: 94,
    standFrameMs: 36,
    idleFrameMs: 1000 / 24,
    standStartFrame: 0,
    idleStartFrame: 0,
    standTransformOrigin: "50% 82%",
    idleTransformOrigin: "50% 82%",
    durationMs: 7600,
    timeline: baseTimeline,
    layers: r1TripletsBabyDragonLayers,
    standFrameSrc: (index: number) =>
      `/images/battle-characters/r1-triplets-baby-dragon/stand/${index
        .toString()
        .padStart(3, "0")}.webp`,
    idleFrameSrc: (index: number) =>
      `/images/battle-characters/r1-triplets-baby-dragon/idle.v2/${index
        .toString()
        .padStart(4, "0")}.webp`,
  },
  greenScaleDragon: {
    id: "green-scale-dragon",
    name: "Green Scale Dragon",
    storageKey: "green-scale-dragon-layer-workstation-timeline-v3",
    cardImage: playerCardFrontImage("R2"),
    standFrameCount: 90,
    idleFrameCount: 94,
    standFrameMs: 33,
    idleFrameMs: 1000 / 24,
    standStartFrame: 0,
    idleStartFrame: 0,
    standTransformOrigin: "50% 82%",
    idleTransformOrigin: "50% 82%",
    durationMs: 7600,
    timeline: baseTimeline,
    layers: greenScaleDragonLayers,
    standFrameSrc: (index: number) =>
      `/images/battle-characters/green-scale-dragon/stand/${index
        .toString()
        .padStart(3, "0")}.webp`,
    idleFrameSrc: (index: number) =>
      `/images/battle-characters/green-scale-dragon/idle.v3/${index
        .toString()
        .padStart(4, "0")}.webp`,
  },
  dragonRaider: {
    id: "dragon-raider",
    name: "Dragon Raider",
    storageKey: "dragon-raider-layer-workstation-timeline-v1",
    cardImage: playerCardFrontImage("R3"),
    standFrameCount: 83,
    idleFrameCount: 66,
    standFrameMs: 36,
    idleFrameMs: 1000 / 24,
    standStartFrame: 0,
    idleStartFrame: 0,
    standTransformOrigin: "50% 82%",
    idleTransformOrigin: "50% 82%",
    durationMs: 7600,
    timeline: baseTimeline,
    layers: dragonRaiderLayers,
    standFrameSrc: (index: number) =>
      `/images/battle-characters/dragon-raider/stand/${index
        .toString()
        .padStart(3, "0")}.webp`,
    idleFrameSrc: (index: number) =>
      `/images/battle-characters/dragon-raider/idle.v2/${index
        .toString()
        .padStart(4, "0")}.webp`,
  },
  youngKnight: {
    id: "young-knight",
    name: "Young Knight",
    storageKey: "young-knight-layer-workstation-timeline-v3",
    cardImage: playerCardFrontImage("R4"),
    standFrameCount: 45,
    idleFrameCount: 85,
    standFrameMs: 40,
    idleFrameMs: 1000 / 24,
    standStartFrame: 0,
    idleStartFrame: 0,
    standTransformOrigin: "50% 82%",
    idleTransformOrigin: "50% 82%",
    durationMs: 7600,
    timeline: youngKnightTimeline,
    layers: youngKnightLayers,
    standFrameSrc: (index: number) =>
      `/images/battle-characters/young-knight/combined/${index
        .toString()
        .padStart(4, "0")}.png`,
    idleFrameSrc: (index: number) =>
      `/images/battle-characters/young-knight/idle.v2/${index
        .toString()
        .padStart(4, "0")}.webp`,
  },
  necroRunner: {
    id: "necro-runner",
    name: "Necro Runner",
    storageKey: "necro-runner-layer-workstation-timeline-v1",
    cardImage: playerCardFrontImage("SR1"),
    // 2026-11-23: the owner's After Effects back-view loop (121 frames, 960x960).
    standFrameCount: 121,
    idleFrameCount: 121,
    standFrameMs: 40,
    idleFrameMs: 40,
    standStartFrame: 0,
    idleStartFrame: 0,
    standTransformOrigin: "50% 82%",
    idleTransformOrigin: "50% 82%",
    durationMs: 7600,
    timeline: baseTimeline,
    layers: necroRunnerLayers,
    standFrameSrc: (index: number) =>
      `/images/battle-characters/necro-runner/idle.v2/${index
        .toString()
        .padStart(4, "0")}.webp`,
    idleFrameSrc: (index: number) =>
      `/images/battle-characters/necro-runner/idle.v2/${index
        .toString()
        .padStart(4, "0")}.webp`,
  },
  redTornDragon: {
    id: "red-torn-dragon",
    name: "Red Torn Dragon",
    storageKey: "red-torn-dragon-layer-workstation-timeline-v5",
    cardImage: playerCardFrontImage("SR2"),
    characterFrameWidth: 1280,
    standFrameCount: 95,
    idleFrameCount: 95,
    standFrameMs: 1000 / 24,
    idleFrameMs: 1000 / 24,
    standStartFrame: 0,
    idleStartFrame: 0,
    standTransformOrigin: "50% 82%",
    idleTransformOrigin: "50% 82%",
    durationMs: 7600,
    timeline: redTornDragonTimeline,
    layers: redTornDragonLayers,
    standFrameSrc: (index: number) =>
      `/images/battle-characters/red-torn-dragon/idle.v2/${index.toString().padStart(4, "0")}.webp`,
    idleFrameSrc: (index: number) =>
      `/images/battle-characters/red-torn-dragon/idle.v2/${index.toString().padStart(4, "0")}.webp`,
  },
  vigilante: {
    id: "vigilante",
    name: "Vigilante",
    storageKey: "vigilante-layer-workstation-timeline-v9",
    cardImage: playerCardFrontImage("SR3"),
    // The back-view loop is framed in the same 2:3 canvas as the approved still.
    characterFrameWidth: 1248,
    standFrameCount: 1,
    idleFrameCount: 89,
    standFrameMs: 40,
    idleFrameMs: 1000 / 24,
    standStartFrame: 0,
    idleStartFrame: 0,
    standTransformOrigin: "50% 50%",
    idleTransformOrigin: "50% 50%",
    durationMs: 7600,
    timeline: vigilanteTimeline,
    layers: vigilanteLayers,
    standFrameSrc: () => vigilanteIdleFrameSrc(0),
    idleFrameSrc: vigilanteIdleFrameSrc,
  },
  nightCrawler: {
    id: "night-crawler",
    name: "Night Crawler",
    storageKey: "night-crawler-layer-workstation-timeline-v1",
    cardImage: playerCardFrontImage("SR4"),
    standFrameCount: 104,
    idleFrameCount: 104,
    standFrameMs: 40,
    idleFrameMs: 40,
    standStartFrame: 0,
    idleStartFrame: 0,
    standTransformOrigin: "50% 82%",
    idleTransformOrigin: "50% 82%",
    durationMs: 7600,
    timeline: baseTimeline,
    layers: nightCrawlerLayers,
    standFrameSrc: (index: number) =>
      `/images/battle-characters/night-crawler/idle/${index
        .toString()
        .padStart(4, "0")}.png`,
    idleFrameSrc: (index: number) =>
      `/images/battle-characters/night-crawler/idle/${index
        .toString()
        .padStart(4, "0")}.png`,
  },
  thunderDragon: {
    id: "thunder-dragon",
    name: "Thunder Dragon",
    storageKey: "thunder-dragon-layer-workstation-timeline-v4",
    cardImage: playerCardFrontImage("SSR1"),
    // 2026-11-29: the owner's 5-second seamless idle (100 frames at 20fps,
    // 1280x720 transparent WebP, same canvas size as the old PNG loop).
    characterFrameWidth: 1112,
    standFrameCount: 100,
    idleFrameCount: 100,
    standFrameMs: 50,
    idleFrameMs: 50,
    standStartFrame: 0,
    idleStartFrame: 0,
    standTransformOrigin: "48.11% 48.68%",
    idleTransformOrigin: "48.11% 48.68%",
    durationMs: 7600,
    timeline: thunderDragonTimeline,
    layers: thunderDragonLayers,
    standFrameSrc: thunderDragonIdleFrameSrc,
    idleFrameSrc: thunderDragonIdleFrameSrc,
  },
  bloodMan: {
    id: "blood-man",
    name: "Blood Man",
    storageKey: "blood-man-layer-workstation-timeline-v3",
    cardImage: playerCardFrontImage("SSR2"),
    characterFrameWidth: 1280,
    standFrameCount: 91,
    idleFrameCount: 91,
    standFrameMs: 1000 / 24,
    idleFrameMs: 1000 / 24,
    standStartFrame: 0,
    idleStartFrame: 0,
    standTransformOrigin: "50% 50%",
    idleTransformOrigin: "50% 50%",
    durationMs: 7600,
    timeline: bloodManTimeline,
    layers: bloodManLayers,
    standFrameSrc: (index: number) =>
      `/images/battle-characters/blood-man/idle.v2/${index.toString().padStart(4, "0")}.webp`,
    idleFrameSrc: (index: number) =>
      `/images/battle-characters/blood-man/idle.v2/${index.toString().padStart(4, "0")}.webp`,
  },
  ghostOfEmperor: {
    id: "ghost-of-emperor",
    name: "Ghost of Emperor",
    storageKey: "ghost-of-emperor-layer-workstation-timeline-v3",
    cardImage: playerCardFrontImage("SSR3"),
    characterFrameWidth: 1120,
    standFrameCount: 124,
    idleFrameCount: 124,
    standFrameMs: 40,
    idleFrameMs: 40,
    standStartFrame: 0,
    idleStartFrame: 0,
    standTransformOrigin: "50% 50%",
    idleTransformOrigin: "50% 50%",
    durationMs: 7600,
    timeline: ghostOfEmperorTimeline,
    layers: ghostOfEmperorLayers,
    standFrameSrc: (index: number) =>
      `/images/battle-characters/ghost-of-emperor/idle/${index
        .toString()
        .padStart(4, "0")}.png`,
    idleFrameSrc: (index: number) =>
      `/images/battle-characters/ghost-of-emperor/idle/${index
        .toString()
        .padStart(4, "0")}.png`,
  },
  whiteKnight: {
    id: "white-knight",
    name: "White Knight",
    storageKey: "white-knight-layer-workstation-timeline-v1",
    cardImage: playerCardFrontImage("SSR4"),
    characterFrameWidth: 960,
    standFrameCount: 95,
    idleFrameCount: 95,
    standFrameMs: 40,
    idleFrameMs: 40,
    standStartFrame: 0,
    idleStartFrame: 0,
    standTransformOrigin: "50% 50%",
    idleTransformOrigin: "50% 50%",
    durationMs: 7600,
    timeline: whiteKnightTimeline,
    layers: whiteKnightLayers,
    standFrameSrc: (index: number) =>
      `/images/battle-characters/white-knight/idle/${index
        .toString()
        .padStart(3, "0")}.png`,
    idleFrameSrc: (index: number) =>
      `/images/battle-characters/white-knight/idle/${index
        .toString()
        .padStart(3, "0")}.png`,
  },
  doubleStriker: {
    id: "double-striker",
    name: "Double Striker",
    storageKey: "double-striker-layer-workstation-timeline-v1",
    cardImage: playerCardFrontImage("UR2"),
    characterFrameWidth: 960,
    standFrameCount: 124,
    idleFrameCount: 124,
    standFrameMs: 40,
    idleFrameMs: 40,
    standStartFrame: 25,
    idleStartFrame: 0,
    standTransformOrigin: "50% 50%",
    idleTransformOrigin: "50% 50%",
    durationMs: 7600,
    timeline: doubleStrikerTimeline,
    layers: doubleStrikerLayers,
    standFrameSrc: (index: number) =>
      `/images/battle-characters/double-striker/idle/${index
        .toString()
        .padStart(4, "0")}.png`,
    idleFrameSrc: (index: number) =>
      `/images/battle-characters/double-striker/idle/${index
        .toString()
        .padStart(4, "0")}.png`,
  },
  brokenDoll: {
    id: "broken-doll",
    name: "Broken Doll",
    storageKey: "broken-doll-layer-workstation-timeline-v1",
    cardImage: playerCardFrontImage("UR3"),
    characterFrameWidth: 960,
    standFrameCount: 124,
    idleFrameCount: 124,
    standFrameMs: 40,
    idleFrameMs: 40,
    standStartFrame: 0,
    idleStartFrame: 0,
    standTransformOrigin: "50% 50%",
    idleTransformOrigin: "50% 50%",
    durationMs: 7600,
    timeline: brokenDollTimeline,
    layers: brokenDollLayers,
    standFrameSrc: (index: number) =>
      `/images/battle-characters/broken-doll/idle/${index
        .toString()
        .padStart(4, "0")}.png`,
    idleFrameSrc: (index: number) =>
      `/images/battle-characters/broken-doll/idle/${index
        .toString()
        .padStart(4, "0")}.png`,
  },
} satisfies Record<string, RevealPreset>;

// The summon preset for whichever card is actually in play. Each preset
// already names its own card art, so the lookup is derived from that instead
// of a second hand-kept list that can drift from the presets above.
const PLAYER_PRESETS_BY_CARD: Record<string, RevealPreset> = Object.fromEntries(
  Object.values(revealPresets).map((preset) => [
    preset.cardImage.split("/").at(-2) ?? preset.id,
    preset,
  ])
);

const playerCardFallbacks = new Map<string, RevealPreset>();

function playerPresetFor(card: { name: string; image: string }) {
  const preset = PLAYER_PRESETS_BY_CARD[card.name];
  if (preset) return preset;
  const key = `${card.name}:${card.image}`;
  let fallback = playerCardFallbacks.get(key);
  if (!fallback) {
    // Unknown legacy cards keep their own identity; never borrow another
    // character's monster/video merely because its reveal assets are absent.
    fallback = {
      ...revealPresets.brokenDoll,
      id: `player-${card.name}-card-fallback`,
      storageKey: `player-${card.name}-card-fallback`,
      name: card.name,
      cardImage: card.image,
      standFrameCount: 1,
      idleFrameCount: 1,
      standStartFrame: 0,
      idleStartFrame: 0,
      standFrameSrc: () => card.image,
      idleFrameSrc: () => card.image,
      staticCardFallback: true,
    };
    playerCardFallbacks.set(key, fallback);
  }
  return fallback;
}

function loadSavedPreset(preset: RevealPreset) {
  if (typeof window === "undefined") {
    return preset;
  }

  const saved = window.localStorage.getItem(preset.storageKey);
  if (!saved) {
    return preset;
  }

  try {
    const parsed = JSON.parse(saved) as Partial<{
      frames: Partial<{
        sampledStandFrame: number;
        sampledIdleFrame: number;
      }>;
      durationMs: number;
      timeline: Partial<RevealPreset["timeline"]>;
      layers: SavedRevealLayers;
    }>;

    return {
      ...preset,
      standStartFrame:
        parsed.frames?.sampledStandFrame ?? preset.standStartFrame,
      idleStartFrame: parsed.frames?.sampledIdleFrame ?? preset.idleStartFrame,
      durationMs: parsed.durationMs ?? preset.durationMs,
      timeline: {
        ...preset.timeline,
        ...parsed.timeline,
      },
      layers: normalizeSavedRevealLayers(preset.id, preset.layers, parsed.layers),
    };
  } catch {
    window.localStorage.removeItem(preset.storageKey);
    return preset;
  }
}

function toStagePixels(value: number) {
  return `${value}px`;
}

function getPresetStyle(preset: RevealPreset): SpawnStyle {
  return {
    "--battle-spawn-duration": `${preset.durationMs}ms`,
    "--battle-spawn-card-left": toStagePixels(preset.layers.cardBack.x),
    "--battle-spawn-card-top": toStagePixels(preset.layers.cardBack.y),
    "--battle-spawn-particle-left": toStagePixels(preset.layers.particle.x),
    "--battle-spawn-particle-top": toStagePixels(preset.layers.particle.y),
    "--battle-spawn-particle-scale": `${preset.layers.particle.scale}`,
    "--battle-spawn-burst-left": toStagePixels(preset.layers.burst.x),
    "--battle-spawn-burst-top": toStagePixels(preset.layers.burst.y),
    "--battle-spawn-burst-scale": `${preset.layers.burst.scale}`,
    "--battle-spawn-burst-opacity": `${preset.layers.burst.opacity}`,
    "--battle-spawn-shadow-left": toStagePixels(preset.layers.shadow.x),
    "--battle-spawn-shadow-top": toStagePixels(preset.layers.shadow.y),
    "--battle-spawn-shadow-scale": `${preset.layers.shadow.scale}`,
    "--battle-spawn-shadow-opacity": `${preset.layers.shadow.opacity}`,
    "--battle-spawn-stand-left": toStagePixels(preset.layers.stand.x),
    "--battle-spawn-stand-top": toStagePixels(preset.layers.stand.y),
    "--battle-spawn-character-width": `${preset.characterFrameWidth ?? 330}px`,
    "--battle-spawn-stand-scale": `${preset.layers.stand.scale}`,
    "--battle-spawn-stand-opacity": `${preset.layers.stand.opacity}`,
    "--battle-spawn-stand-origin": preset.standTransformOrigin,
    "--battle-spawn-idle-left": toStagePixels(preset.layers.idle.x),
    "--battle-spawn-idle-top": toStagePixels(preset.layers.idle.y),
    "--battle-spawn-idle-scale": `${preset.layers.idle.scale}`,
    "--battle-spawn-idle-opacity": `${preset.layers.idle.opacity}`,
    "--battle-spawn-idle-origin": preset.idleTransformOrigin,
  };
}

// Characters whose old stand-up frames no longer match their idle loop. They
// keep the card reveal and materialize directly into the matching idle loop.
const isIdleOnlyPreset = (preset: RevealPreset) =>
  preset.id === revealPresets.redTornDragon.id ||
  preset.id === revealPresets.bloodMan.id ||
  preset.id === revealPresets.greenScaleDragon.id ||
  preset.id === revealPresets.r1TripletsBabyDragon.id ||
  preset.id === revealPresets.dragonRaider.id ||
  preset.id === revealPresets.youngKnight.id ||
  preset.id === revealPresets.vigilante.id;

function CharacterSequence({
  name,
  preset,
  persistent = false,
  onInspect,
  summoning = false,
  player = false,
  rig,
}: {
  name: string;
  preset: RevealPreset;
  persistent?: boolean;
  onInspect?: (origin: HTMLElement) => void;
  /** The ally's summon is running: light round it and a white silhouette (no card, owner 2026-11-29). */
  summoning?: boolean;
  player?: boolean;
  rig?: BattleRigId;
}) {
  const [phase, setPhase] = useState<"hidden" | "stand" | "idle">("hidden");
  const [frameIndex, setFrameIndex] = useState(0);
  const idleOnly = isIdleOnlyPreset(preset);
  const idleEpoch = useRef<number | null>(null);
  const [rigStatus, setRigStatus] = useState<BattleRigStatus>("loading");
  const rigReady = Boolean(rig && rigStatus === "ready");

  useEffect(() => {
    if (rigReady) return;
    let cancelled = false;
    let timeoutId = 0;
    const startTime = performance.now() - (persistent ? preset.timeline.idle.startMs : 0);

    const tick = () => {
      if (cancelled) return;

      const now = performance.now();
      const elapsed = now - startTime;
      const standOnly = preset.layers.stand.visible && !preset.layers.idle.visible;

      if (idleOnly && (persistent || elapsed >= preset.timeline.stand.startMs)) {
        idleEpoch.current ??= now;
        setPhase("idle");
        setFrameIndex(Math.floor((now - idleEpoch.current) / preset.idleFrameMs) % preset.idleFrameCount);
      } else if (elapsed < preset.timeline.stand.startMs) {
        setPhase("hidden");
        setFrameIndex(0);
      } else if (preset.sequenceVideo) {
        setPhase("stand");
      } else if (standOnly) {
        const standElapsed = elapsed - preset.timeline.stand.startMs;
        setPhase("stand");
        setFrameIndex(
          (preset.standStartFrame +
            Math.floor(standElapsed / preset.standFrameMs)) %
            preset.standFrameCount
        );
      } else if (elapsed < preset.timeline.idle.startMs) {
        const standElapsed = elapsed - preset.timeline.stand.startMs;
        setPhase("stand");
        setFrameIndex(
          Math.min(
            preset.standFrameCount - 1,
            preset.standStartFrame +
              Math.floor(standElapsed / preset.standFrameMs)
          )
        );
      } else {
        const idleElapsed = elapsed - preset.timeline.idle.startMs;
        setPhase("idle");
        setFrameIndex(
          (preset.idleStartFrame +
            Math.floor(idleElapsed / preset.idleFrameMs)) %
            preset.idleFrameCount
        );
      }

      timeoutId = window.setTimeout(tick, 1000 / 30);
    };

    tick();

    return () => {
      cancelled = true;
      window.clearTimeout(timeoutId);
    };
  }, [preset, persistent, idleOnly, rigReady]);

  if (phase === "hidden") {
    return null;
  }

  const frame =
    phase === "idle"
      ? preset.idleFrameSrc(frameIndex)
      : preset.standFrameSrc(frameIndex);
  // The legacy stand slot already animates. Idle-only allies use the enemy's
  // silhouette keyframes on the image while their slot retains its placement.
  const materializing = player && idleOnly && !persistent && phase === "idle";

  return (
    <div
      className={`battle-spawn-character-slot battle-spawn-character-${phase}${
        preset.staticCardFallback ? " battle-spawn-character-card-fallback" : ""
      }`}
      data-ally-settled={persistent || undefined}
      aria-label={name}
      style={{ ...(persistent ? { animation: "none" } : {}), pointerEvents: onInspect ? "auto" : "none", cursor: onInspect ? "pointer" : undefined }}
      role={onInspect ? "button" : undefined}
      tabIndex={onInspect ? 0 : undefined}
      onClick={(event) => {
        event.stopPropagation();
        if (onInspect) event.currentTarget.focus({ preventScroll: true });
        onInspect?.(event.currentTarget);
      }}
      onKeyDown={(event) => {
        if (onInspect && (event.key === "Enter" || event.key === " ")) {
          event.preventDefault(); event.stopPropagation();
          event.currentTarget.focus({ preventScroll: true });
          onInspect(event.currentTarget);
        }
      }}
    >
      {preset.sequenceVideo ? (
        <video
          className="battle-spawn-character"
          src={preset.sequenceVideo}
          poster={preset.sequencePoster}
          autoPlay
          muted
          loop
          playsInline
          preload="auto"
          aria-hidden="true"
        />
      ) : !rigReady && (
        <img
          className={`battle-spawn-character${materializing ? ` ${allyStyles.idleReveal}` : ""}`}
          src={frame}
          alt=""
          style={{
            filter: "none",
            imageRendering: "auto",
            ...(materializing && {
              "--idle-reveal-keyframes": "enemyEmerge",
              "--ally-idle-scale": 1,
            }),
          } as CSSProperties}
        />
      )}
      {rig && <BattleRigCanvas
        rig={rig}
        className="battle-spawn-character"
        style={{
          position: "absolute", inset: 0, pointerEvents: "none", filter: "none",
          // Keep the hovering Emperor and the foot of the staff above the cabinet crop.
          translate: rig === "ssr3" ? "0 -30%" : undefined,
        }}
        onStatus={setRigStatus}
      />}
      {summoning && !preset.sequenceVideo && (
        <AllySummonFx frame={frame} />
      )}
    </div>
  );
}

const SUMMON_SPARKS = Array.from({ length: 14 }, (_, i) => ({
  angle: Math.round((360 / 14) * i + (i % 3) * 9),
  distance: 46 + (i * 37) % 34,
  delay: ((i * 23) % 90) / 1200, // fraction of the summon time
}));

/**
 * Ally summon (owner, 2026-11-22; the card itself dropped 2026-11-29): the light, starburst and sparks are
 * centred on the character, and the character itself grows as a
 * pure-white silhouette that then fades back to its own colours. Everything is placed on the centre of
 * the frame's visible pixels inside the character slot, so it follows the ally's position and size.
 */
function AllySummonFx({ frame }: { frame: string }) {
  const rootRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = rootRef.current, slot = root?.parentElement;
    if (!root || !slot) return;
    let cancelled = false, art: ArtCentre | null = null;
    const place = () => {
      if (!art || cancelled) return;
      const W = slot.clientWidth, H = slot.clientHeight;
      if (!W || !H) return;
      // Same drawing rule as the cabinet's character: object-fit contain, object-position center top.
      const s = Math.min(W / art.w, H / art.h), dw = art.w * s, dh = art.h * s;
      root.style.setProperty("--summon-x", `${((W - dw) / 2 + art.cx * dw).toFixed(1)}px`);
      root.style.setProperty("--summon-y", `${(art.cy * dh).toFixed(1)}px`);
      root.style.setProperty("--summon-size", `${(dh * 0.46).toFixed(1)}px`);
      root.dataset.placed = "true";
    };
    void measureArtCentre(frame).then((a) => { art = a; place(); });
    const ro = new ResizeObserver(place);
    ro.observe(slot);
    return () => { cancelled = true; ro.disconnect(); };
    // The centre is measured once per summon; later frames of the loop do not move the card.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <>
      <img className={allyStyles.summonWhite} src={frame} alt="" aria-hidden="true" />
      <div ref={rootRef} className={allyStyles.summonFx} aria-hidden="true">
        <div className={allyStyles.summonBurst} />
        <div className={allyStyles.summonRays} />
        <div className={allyStyles.summonLight} />
        {SUMMON_SPARKS.map(({ angle, distance, delay }) => (
          <i key={angle} className={allyStyles.summonSpark}
            style={{ "--spark-angle": `${angle}deg`, "--spark-distance": distance, "--spark-delay": delay } as CSSProperties} />
        ))}
      </div>
    </>
  );
}

/** Centre of a frame's visible (non-transparent) pixels, as fractions of the frame, plus its natural size. */
type ArtCentre = { cx: number; cy: number; w: number; h: number };
const artCentreCache = new Map<string, Promise<ArtCentre>>();

function measureArtCentre(src: string): Promise<ArtCentre> {
  let pending = artCentreCache.get(src);
  if (!pending) {
    pending = new Promise<ArtCentre>((resolve) => {
      const img = new Image();
      img.decoding = "async";
      img.onload = () => {
        const w = img.naturalWidth, h = img.naturalHeight;
        const fallback = { cx: 0.5, cy: 0.5, w, h };
        try {
          // Downsampled alpha scan: plenty for a centre, cheap enough to run once per character.
          const k = Math.max(1, Math.ceil(Math.max(w, h) / 256));
          const cw = Math.ceil(w / k), ch = Math.ceil(h / k);
          const canvas = document.createElement("canvas");
          canvas.width = cw; canvas.height = ch;
          const g = canvas.getContext("2d", { willReadFrequently: true });
          if (!g) return resolve(fallback);
          g.drawImage(img, 0, 0, cw, ch);
          const d = g.getImageData(0, 0, cw, ch).data;
          let x0 = cw, y0 = ch, x1 = -1, y1 = -1;
          for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
            if (d[(y * cw + x) * 4 + 3] > 40) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
          }
          resolve(x1 < 0 ? fallback : { cx: (x0 + x1 + 1) / 2 / cw, cy: (y0 + y1 + 1) / 2 / ch, w, h });
        } catch {
          resolve(fallback);
        }
      };
      img.onerror = () => resolve({ cx: 0.5, cy: 0.5, w: 1, h: 1 });
      img.src = src;
    });
    artCentreCache.set(src, pending);
  }
  return pending;
}

/**
 * Summon effects come out of the character's centre (owner, 2026-11-14). The light, white burst and
 * rainbow particles used to be placed by three different systems and drifted apart. This puts one
 * anchor — the centre of the character's visible pixels as the cabinet will draw it — on the actor as
 * --battle-spawn-fx-x/y, measured before the effects start and kept in step with resizes. The cabinet
 * CSS centres every effect on it. A hidden probe slot gives the slot box before the character shows.
 */
/** How far the enemy's card backs away, as a fraction of its own box (matches enemyCardRecede in globals.css). */
const ENEMY_CARD_RECEDE = { x: 0.3, y: -0.03 } as const;
/** The enemy's size, relative to the slot, as it starts coming out of the card (matches enemyEmerge). */
const ENEMY_EMERGE_START_SCALE = 0.3;

function useCharacterFxAnchor(preset: RevealPreset, enabled: boolean, side: "player" | "enemy") {
  const actorRef = useRef<HTMLDivElement>(null);
  const probeRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const actor = actorRef.current, probe = probeRef.current;
    if (!enabled || !actor || !probe) return;
    let cancelled = false, art: ArtCentre | null = null;
    const place = () => {
      if (!art || cancelled) return;
      const W = probe.offsetWidth, H = probe.offsetHeight;
      if (!W || !H) return;
      // The cabinet draws the frame with object-fit: contain, object-position: center top.
      const s = Math.min(W / art.w, H / art.h), dw = art.w * s;
      const x = probe.offsetLeft + (W - dw) / 2 + art.cx * dw;
      const y = probe.offsetTop + art.cy * art.h * s;
      const card = side === "enemy" && actor.closest(".battle-cabinet-screen")
        ? actor.querySelector<HTMLElement>(".battle-spawn-card") : null;
      if (card && card.offsetWidth) {
        // Enemy (owner, 2026-11-22): the card turns face up, then backs away (moves right and shrinks,
        // see enemyCardRecede in globals.css) and the enemy comes out of it, growing and moving left to
        // where it stands. The effects burst in front of the backed-away card.
        const kx = card.offsetLeft + card.offsetWidth * (0.5 + ENEMY_CARD_RECEDE.x);
        const ky = card.offsetTop + card.offsetHeight * (0.5 + ENEMY_CARD_RECEDE.y);
        // Where the enemy finally stands: the slot moved by its placement and scaled from 50% 82%.
        const cs = getComputedStyle(actor), pct = (name: string) => (parseFloat(cs.getPropertyValue(name)) || 0) / 100;
        const dx = pct("--ally-idle-x") * actor.clientWidth, dy = pct("--ally-idle-y") * actor.clientHeight;
        const ox = probe.offsetLeft + dx + W * 0.5, oy = probe.offsetTop + dy + H * 0.82;
        const k0 = ENEMY_EMERGE_START_SCALE;
        actor.style.setProperty("--enemy-emerge-x", `${(kx - ox - k0 * (x + dx - ox)).toFixed(1)}px`);
        actor.style.setProperty("--enemy-emerge-y", `${(ky - oy - k0 * (y + dy - oy)).toFixed(1)}px`);
        actor.style.setProperty("--battle-spawn-fx-x", `${kx.toFixed(1)}px`);
        actor.style.setProperty("--battle-spawn-fx-y", `${ky.toFixed(1)}px`);
        actor.dataset.enemyEmerge = "true";
      } else {
        actor.style.setProperty("--battle-spawn-fx-x", `${x.toFixed(1)}px`);
        actor.style.setProperty("--battle-spawn-fx-y", `${y.toFixed(1)}px`);
      }
      actor.dataset.fxAnchored = "true";
    };
    const src = isIdleOnlyPreset(preset) ? preset.idleFrameSrc(0)
      : preset.sequenceVideo ? preset.sequencePoster : preset.standFrameSrc(preset.standStartFrame);
    if (src) void measureArtCentre(src).then((a) => { art = a; place(); });
    const ro = new ResizeObserver(place); ro.observe(actor);
    return () => { cancelled = true; ro.disconnect(); };
  }, [preset, enabled, side]);
  return { actorRef, probeRef };
}

function SpawnActor({
  side,
  cardImage,
  name,
  preset,
  persistent = false,
  onInspect,
  placement,
  animateSummon = false,
  rig,
}: {
  side: "player" | "enemy";
  cardImage: string;
  name: string;
  preset: RevealPreset;
  persistent?: boolean;
  onInspect?: (origin: HTMLElement) => void;
  placement?: AllyPresentation;
  animateSummon?: boolean;
  rig?: BattleRigId;
}) {
  const { actorRef, probeRef } = useCharacterFxAnchor(preset, !persistent, side);
  return (
    <div
      ref={actorRef}
      className={`battle-spawn-actor battle-spawn-actor-${side}${placement ? ` ${allyStyles.actor}` : ""}`}
      data-ally-summoning={animateSummon || undefined}
      style={{
        ...getPresetStyle(preset),
        ...(placement && {
          "--ally-idle-x": `${placement.x}%`,
          "--ally-idle-y": `${placement.y}%`,
          "--ally-idle-scale": placement.scale / 100,
          "--ally-summon-time": `${placement.summonMs}ms`,
          "--ally-summon-rise": `${placement.summonRise}%`,
          "--ally-summon-scale": placement.summonScale / 100,
        }),
      } as CSSProperties}
    >
      {!persistent && <div ref={probeRef} className="battle-spawn-character-slot battle-spawn-fx-probe" aria-hidden="true" />}
      {!persistent && <div className="battle-spawn-ground" />}

      {/* Owner 2026-11-29: no card turning over on the battle screen for the player's summon (it sat off the
          character); the light, burst and sparks come out of the character alone. The enemy keeps its card. */}
      {!persistent && side !== "player" && <div className="battle-spawn-card" aria-label={`${name} spawn card`}>
        <img
          className="battle-spawn-card-back"
          src={PLAYER_CARD_BACK_IMAGE}
          alt=""
        />
        <img
          className="battle-spawn-card-front"
          src={currentCardFrontImage(cardImage)}
          alt={`${name} card`}
        />
      </div>}

      {!persistent && <>
        <div className="battle-spawn-light" />
        <div className="battle-spawn-particle-sprite" />
        <div className="battle-spawn-white-burst" style={{ transformOrigin: "center center" }} />
      </>}
      <div className="battle-spawn-character-shadow" />

      <CharacterSequence key={rig ?? "sequence"} name={name} preset={preset}
        persistent={persistent} onInspect={onInspect} summoning={animateSummon} player={side === "player"} rig={rig} />
    </div>
  );
}

export const ALLY_PREVIEW_CHARACTERS = Object.entries(PLAYER_PRESETS_BY_CARD)
  .map(([id, preset]) => ({ id, name: preset.name }))
  .sort((a, b) => a.id.localeCompare(b.id));

export const ENEMY_PREVIEW_CHARACTERS = Object.values(battleEnemies).map(enemy => ({
  id: String(enemy.id), name: getEnemyCharacterName(enemy).label,
}));

export function AllyPresentationPreview({ character, placement, animateSummon, side = "player" }: {
  character: string;
  placement: AllyPresentation;
  animateSummon: boolean;
  side?: "player" | "enemy";
}) {
  const preset = side === "enemy" ? enemyPresetFor(battleEnemies[Number(character) as EnemyId])
    : PLAYER_PRESETS_BY_CARD[character] ?? revealPresets.r1TripletsBabyDragon;
  return <SpawnActor side={side} name={preset.name} cardImage={preset.cardImage}
    preset={preset} persistent placement={placement} animateSummon={animateSummon} />;
}

function FighterPresentation({
  side, identity, enemyId, name, cardImage, basePreset, status, startedAt,
  onInspect, enableR1Rig = false,
}: {
  side: "player" | "enemy";
  identity: string | number;
  enemyId?: EnemyId;
  name: string;
  cardImage: string;
  basePreset: RevealPreset;
  status: "waiting" | "absent" | "summoning" | "ready";
  startedAt: number | null;
  onInspect?: (origin: HTMLElement) => void;
  enableR1Rig?: boolean;
}) {
  const r1 = side === "player" && basePreset === revealPresets.r1TripletsBabyDragon;
  const [preset, setPreset] = useState(() => r1 ? basePreset : loadSavedPreset(basePreset));
  const character = side === "enemy" ? String(enemyId) : basePreset.cardImage.split("/").at(-2) ?? basePreset.id;
  const [placement, setPlacement] = useState(() => readAllyPresentation(character, side));
  // The ally summon (card behind, white silhouette, light) runs whenever the workstation's
  // "use the shared summon in battle" box is ticked for that ally (R4 by default). Otherwise the
  // reveal below plays its card and light and materializes idle-only allies into their loop.
  const customSummon = side === "player" && placement?.summonEnabled === true;
  const duration = customSummon ? placement.summonMs : preset.durationMs;

  useEffect(() => {
    const sync = () => {
      setPlacement(readAllyPresentation(character, side));
      if (!r1) setPreset(loadSavedPreset(basePreset));
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key === allyPresentationKey(character, side) || event.key === ALLY_PRESENTATION_KEY || event.key === basePreset.storageKey || event.key === null) sync();
    };
    window.addEventListener("storage", onStorage);
    window.addEventListener("focus", sync);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("focus", sync);
    };
  }, [basePreset, character, r1, side]);

  useEffect(() => {
    if (status !== "summoning" || startedAt === null) return;
    // Claim inside the cancellable frame so Strict Mode cleanup cannot consume the cue.
    const soundFrame = window.requestAnimationFrame(() => {
      // both sides sound the summon cue (owner 2026-12-12: bring the ally's back; it was muted on 2026-11-30)
      if (claimBattleSummonSound(side, identity)) playSfx("characterSummon");
      if (duration === 0) completeBattleSummon(side, identity);
    });
    if (duration === 0) return () => window.cancelAnimationFrame(soundFrame);
    const remaining = Math.max(0, duration - (Date.now() - startedAt));
    const timer = window.setTimeout(() => completeBattleSummon(side, identity), remaining);
    return () => {
      window.cancelAnimationFrame(soundFrame);
      window.clearTimeout(timer);
    };
  }, [identity, duration, side, startedAt, status]);

  if (status === "waiting" || status === "absent") return null;
  const readyAlly = side === "player" && status === "ready";
  let rig: BattleRigId | undefined;
  if (readyAlly && basePreset === revealPresets.mami) rig = "ur1";
  if (readyAlly && basePreset === revealPresets.doubleStriker) rig = "ur2";
  if (readyAlly && basePreset === revealPresets.redTornDragon) rig = "sr2";
  if (readyAlly && basePreset === revealPresets.bloodMan) rig = "ssr2";
  if (readyAlly && basePreset === revealPresets.ghostOfEmperor) rig = "ssr3";
  if (readyAlly && r1 && enableR1Rig) rig = "r1";
  return <SpawnActor side={side} name={name} cardImage={cardImage}
    preset={preset} persistent={customSummon || status === "ready"}
    animateSummon={customSummon && status === "summoning"} onInspect={onInspect} placement={placement}
    rig={rig} />;
}

export default function BattleSpawnScene({ onInspect }: { onInspect?: (side: "player" | "enemy", origin: HTMLElement) => void }) {
  const enableR1Rig = useSearchParams().get("r1-rig") === "1";
  const [enemy, setEnemy] = useState(getCurrentEnemy);
  const [player, setPlayer] = useState(getCurrentPlayerBattleCard);
  const [playerIndex, setPlayerIndex] = useState(getPlayerBattleCardIndex);
  const [summon, setSummon] = useState(() => getBattlePresentationFlow().summon);

  useEffect(() => {
    const detachEnemy = subscribeCurrentEnemy(() => setEnemy(getCurrentEnemy()));
    const detachPlayer = subscribePlayerBattleCard(() => {
      setPlayer(getCurrentPlayerBattleCard());
      setPlayerIndex(getPlayerBattleCardIndex());
    });
    const detachFlow = subscribeBattlePresentationFlow(() => {
      setSummon(getBattlePresentationFlow().summon);
    });
    return () => { detachEnemy(); detachPlayer(); detachFlow(); };
  }, []);

  // The scene itself has no active-card key. Only the changing actor gets a
  // new identity: selecting/losing a player copy cannot replay the enemy intro.
  return (
    <div className="battle-spawn-scene" aria-label="Battle spawn scene">
      <div className="battle-spawn-camera">
        {enemy && summon.enemyKey && (
          <FighterPresentation key={`enemy:${summon.enemyKey}`} side="enemy"
            identity={summon.enemyKey} enemyId={enemy.id} name={getEnemyCharacterName(enemy).label}
            cardImage={enemy.image} basePreset={enemyPresetFor(enemy)}
            onInspect={onInspect ? origin => onInspect("enemy", origin) : undefined}
            status={summon.enemy} startedAt={summon.enemyStartedAt} />
        )}
        {player && playerIndex !== null && summon.playerIndex === playerIndex && (
          <FighterPresentation key={`player:${playerIndex}`} side="player"
            identity={playerIndex} name={getPlayerCharacterName(player).label}
            cardImage={player.image} basePreset={playerPresetFor(player)}
            onInspect={onInspect ? origin => onInspect("player", origin) : undefined}
            status={summon.player} startedAt={summon.playerStartedAt} enableR1Rig={enableR1Rig} />
        )}
      </div>
    </div>
  );
}
