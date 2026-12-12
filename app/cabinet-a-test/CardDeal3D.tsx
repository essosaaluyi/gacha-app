"use client";

import { useEffect, useState } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { HDRLoader } from "three/examples/jsm/loaders/HDRLoader.js";
import { PLAYER_CARD_BACK_IMAGE } from "@/lib/cards/cardAssets";
import { CABINET_PRESENT_REVEAL_MS, sampleCabinetManualReveal } from "@/lib/battle-pixi/presentation/cabinetManualReveal";
import { battleSymbolFaceRim } from "@/lib/battle-pixi/presentation/battleSymbolImages";
import { backingScale, cameraForCrop, ENV_VER, m4, RIG_DIR, type CabinetRig } from "./cabinetRig";

/**
 * Cabinet A test play: the hand's three cards as real cards in the cabinet's 3D space, for the whole hand
 * (owner 2026-11-28: a card should be pulled out of the outlet like by a finger, flex, and flow onto the table
 * in a clean curve, with a shadow at the mouth; and the table cards should be 3D too, not the 2D ones).
 *
 * The game's 2D cards stay as the click targets but are not drawn (window.__CABINET_3D_CARDS__, set by the
 * page). This layer follows the game's own events, so its timing is the game's:
 *   battle:cabinet-pile          phase / setCount / ejectClock
 *   battle:cabinet-flight-clock  deal time; t = time - ejectClock, as in cabinetTwoStepMotion.ts
 *   battle:cabinet3d-card        { type: "reveal", index, time, image } every frame of a reveal; { type: "exit" }
 *
 * A card's life: slit (half out of the outlet) -> deal -> wait (standing on the near part of its socket, back
 * to the player, floating, where the 2D game has it) -> reveal (turns over about its long axis, then lies down
 * face up in its socket, on the game's reveal clock) -> placed -> exit: at the next DRAW the socket dips, turns
 * over sideways about the card's long axis and rises again, taking the card under the table (owner 2026-11-28:
 * the slot turns, the card does not fade). The socket's moving parts and depth-only occluders for the table come
 * from tools/blender/cab_a_web_sockets.py; while a socket turns, the still under it is covered by the same view
 * with its carriers removed (cab_a_web_still.py wells=1), so the empty well shows.
 *
 * Layers (owner 2026-11-29: effects that belong in front of a card were behind it): everything on the table
 * (the waiting, turning and lying cards, the turning sockets, the empty wells, TableLights) is composited into
 * one canvas that the game draws inside its own stage, just above its (undrawn) 2D cards
 * (window.__cabinet3dLayer, BattlePixiStage), so its effects keep their places over and under the cards. Only
 * the cards still at the outlet, which is outside the game's canvas, are drawn on this page's own layer.
 *
 * The deal (stagger STAGGER_MS): PULL — it slides out of the outlet slit, down and out along the face, the free
 * end curling more the further it comes out and turning slightly toward the table; FLOW — free of the slit, it
 * follows a cubic curve up and over to its socket, standing up there, with a soft shadow on the table. The part
 * still inside the slit is clipped at the face.
 *
 * Geometry convention: the front of the card geometry shows the card back, its back side shows the face.
 */
const SLIDE_MS = 480;
const CURVE_MS = 700;
const STAGGER_MS = 100;
const SEG = 28;
const CROP: [number, number, number, number] = [0, 520, 1560, 1080];
/** How far below the face's normal the slit's guide points (0 = straight out at the player). */
const CHUTE_DEG = 62;
/** Stage px to metres near the table (a card's 0.396 m is about 165 px there). */
const PX = 0.0024;
/** The 2D game's float of a waiting back (BattlePixiStage CABINET_FLOAT), in stage px and ms. */
const FLOAT = { lift: 7, swing: 6, periodMs: 2600, easeInMs: 700 };
const EXIT_MS = 360;
/** The socket turn-over at the next DRAW, per socket (staggered TURN_STAGGER_MS left to right). */
const TURN = { dipMs: 150, turnEndMs: 520, riseMs: 160, staggerMs: 45 };
const TURN_TOTAL_MS = TURN.turnEndMs + TURN.riseMs;
/**
 * Owner 2026-11-29: an Attack (or Chance) landing on the target sinks its socket hard, instead of the small
 * shake. depth: share of the turn's dip; dropMs: the fall; holdMs: held down; totalMs: back up by then.
 */
const SINK = {
  attack: { depth: 0.42, dropMs: 85, holdMs: 220, totalMs: 720 },
  // Owner 2026-11-29 (third pass): the table gives way much harder. The rendered glass, carrier plate and
  // frame dent by exactly this curve (cab_a_web_impact.py DENT): keep the two in step.
  chance: { depth: 0.6, dropMs: 90, holdMs: 330, totalMs: 900 },
} as const;
type SinkKind = keyof typeof SINK;
/**
 * The Chance-on-target table sequence per socket (cab_a_web_impact.py): the glass shatters (and stays flat),
 * the plate under it dents (no frame or screws any more). No neon frame and no rendered lightning (owner
 * 2026-11-29, sixth pass): the electricity is the game's own spread (SlotCardImpact). crop: where it sits.
 * blink (owner 2026-11-29, from a pachislot reel stopping on the premium): per frame the socket is
 * n untouched, L lit, D dark; the card in the socket is lit/darkened to match.
 */
const IMPACT = {
  ver: "v10", frames: 30, fps: 24,
  crop: [420, 720, 1510, 1080] as [number, number, number, number],
  blink: "nLLDDLDLLDDLLDDLD" + "L".repeat(13),
};
const BLINK_LEVEL: Record<string, number> = { n: 1, L: 1.45, D: 0.16 };
/** Owner 2026-11-30: the cracks do not stay; once the glass has cracked they fade out over a second, and the
 * sequence ends with them (the table is whole again). */
const IMPACT_FADE = { startMs: 250, ms: 1000 };
/** A lying card above the rig's socket centre (m). */
const CARD_ON_GLASS = -0.0055;
/** The still's crop of the three sockets with the carriers removed (cab_a_web_still.py WELLS_CROP). */
const WELLS: [number, number, number, number] = [480, 740, 1450, 1080];
/** Each socket's frame on the still (stage px), where its empty well is shown while it turns. */
const WELL_RECTS: [number, number, number, number][] = [[498, 768, 752, 1062], [840, 768, 1082, 1062], [1168, 768, 1426, 1062]];
/** A waiting card stands this much larger than in its socket, brought toward the player (owner 2026-11-28:
 * bigger, easier to click), and drops this share of its height lower on screen so it grows toward the player. */
// Owner 2026-11-29: 1.3 hid the table's target lamps; 10% smaller (1.17) so the target just shows.
const PRESENT_GROW = 1.17;
// Owner 2026-11-29: still covered the target; lowered from 0.12 (~1/10 of a card height).
const PRESENT_DROP = 0.22;
/** A card set into the outlet slides out of the slit over this long. */
const EMERGE_MS = 420;
/** Spacing of the three cards in the outlet slit, along their normal (m). */
const STACK_GAP = 0.008;
/** Pixels per stage px of the table layer handed to the game (fixed for the page's life). */
const TABLE_LAYER_SCALE = 1.5;
const REST_QUAD: [number, number, number, number, number, number, number, number] = [0, 0, 1, 0, 1, 1, 0, 1];

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (v: number) => v * v * (3 - 2 * v);
const smoother = (v: number) => v * v * v * (v * (v * 6 - 15) + 10);

type Frame = { c: THREE.Vector3; t: THREE.Vector3; n: THREE.Vector3; x: THREE.Vector3; k: number };

/** A card bent along its length with curvature k about its width axis x; t = toward the leading edge. */
function writeBent(pos: THREE.BufferAttribute, f: Frame, W: number, L: number) {
  const p = new THREE.Vector3();
  for (let j = 0; j <= SEG; j++) {
    const v = (j / SEG - 0.5) * L;                      // along the card, + toward the leading edge
    const a = Math.abs(f.k) < 1e-5 ? null : f.k * v;
    const along = a === null ? v : Math.sin(a) / f.k;
    const off = a === null ? 0 : (1 - Math.cos(a)) / f.k;
    for (let i = 0; i <= 1; i++) {
      const u = (i - 0.5) * W;
      p.copy(f.c).addScaledVector(f.x, u).addScaledVector(f.t, along).addScaledVector(f.n, off);
      pos.setXYZ(j * 2 + i, p.x, p.y, p.z);
    }
  }
  pos.needsUpdate = true;
}

/** Card coming out of the slit: straight inside (clipped), an arc of curvature k outside. */
function writePulled(pos: THREE.BufferAttribute, O: THREE.Vector3, T0: THREE.Vector3, N0: THREE.Vector3,
  X0: THREE.Vector3, e: number, k: number, W: number, L: number) {
  const p = new THREE.Vector3();
  for (let j = 0; j <= SEG; j++) {
    const s = (1 - j / SEG) * L;                         // from the leading edge (j = SEG) back to the trailing edge
    const d = e - s;                                     // how far this row is outside the face
    for (let i = 0; i <= 1; i++) {
      const u = (i - 0.5) * W;
      p.copy(O).addScaledVector(X0, u);
      if (d <= 0 || Math.abs(k) < 1e-5) p.addScaledVector(T0, d);
      else p.addScaledVector(T0, Math.sin(k * d) / k).addScaledVector(N0, (1 - Math.cos(k * d)) / k);
      pos.setXYZ(j * 2 + i, p.x, p.y, p.z);
    }
  }
  pos.needsUpdate = true;
}

function frameOfPulled(O: THREE.Vector3, T0: THREE.Vector3, N0: THREE.Vector3, X0: THREE.Vector3, e: number,
  k: number, L: number): Frame {
  const dc = e - L / 2;
  const a = k * dc;
  const c = O.clone();
  if (Math.abs(k) < 1e-5) c.addScaledVector(T0, dc);
  else c.addScaledVector(T0, Math.sin(a) / k).addScaledVector(N0, (1 - Math.cos(a)) / k);
  const t = T0.clone().multiplyScalar(Math.cos(a)).addScaledVector(N0, Math.sin(a)).normalize();
  const n = T0.clone().multiplyScalar(-Math.sin(a)).addScaledVector(N0, Math.cos(a)).normalize();
  return { c, t, n, x: X0.clone(), k };
}

const basisQuat = (x: THREE.Vector3, t: THREE.Vector3, n: THREE.Vector3) =>
  new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, t, n));
const frameQuat = (f: Frame) => basisQuat(f.x, f.t, f.n);
const frameFromQuat = (c: THREE.Vector3, q: THREE.Quaternion, k = 0): Frame => ({
  c, k,
  x: new THREE.Vector3(1, 0, 0).applyQuaternion(q),
  t: new THREE.Vector3(0, 1, 0).applyQuaternion(q),
  n: new THREE.Vector3(0, 0, 1).applyQuaternion(q),
});

/** Rounded card corners as an alpha map (the art is square; a printed card is not). */
function cornerMask() {
  const c = document.createElement("canvas");
  c.width = 200; c.height = 300;
  const g = c.getContext("2d")!;
  g.fillStyle = "#000"; g.fillRect(0, 0, 200, 300);
  g.fillStyle = "#fff"; g.beginPath(); g.roundRect(0, 0, 200, 300, 11); g.fill();
  return new THREE.CanvasTexture(c);
}

function softTexture(kind: "blob" | "lip") {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  if (kind === "blob") {
    const r = g.createRadialGradient(64, 64, 8, 64, 64, 64);
    r.addColorStop(0, "rgba(0,0,0,1)");
    r.addColorStop(0.55, "rgba(0,0,0,.55)");
    r.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = r;
  } else {
    const l = g.createLinearGradient(0, 0, 0, 128);
    l.addColorStop(0, "rgba(0,0,0,1)");
    l.addColorStop(0.35, "rgba(0,0,0,.45)");
    l.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = l;
  }
  g.fillRect(0, 0, 128, 128);
  if (kind === "lip") {           // soften the sides too
    g.globalCompositeOperation = "destination-in";
    const h = g.createLinearGradient(0, 0, 128, 0);
    h.addColorStop(0, "rgba(0,0,0,0)");
    h.addColorStop(0.15, "rgba(0,0,0,1)");
    h.addColorStop(0.85, "rgba(0,0,0,1)");
    h.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = h;
    g.fillRect(0, 0, 128, 128);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

type Status = "hidden" | "slit" | "deal" | "wait" | "reveal" | "placed" | "exit";
type Card = {
  back: THREE.Mesh; face: THREE.Mesh; pos: THREE.BufferAttribute; shadow: THREE.Mesh;
  status: Status; slot: number; since: number; revealT: number; hungAtReveal: number; from?: Frame;
  /** The frame it lay in when its socket began to turn (it rides the turn from there). */
  placedAt?: Frame;
};

type SocketsRig = { dip: number; sockets: { tag: string; liftWorld: number[][]; flipWorld: number[][] }[] };

/**
 * Owner 2026-11-29 (second pass): only the socket moves — the 3D sink above — and the cabinet itself stays put.
 * Both kinds: an impact frame, the whole picture snapping to black-and-white for an instant.
 * Chance, on top: the lights fail twice in quick succession.
 */
function tableImpact(stage: HTMLElement, kind: SinkKind) {
  // impact frame: one inverted flash, then stark monochrome, back to colour
  stage.animate([
    { filter: "none" },
    { filter: "grayscale(1) invert(1) contrast(2.2)", offset: 0.01 },
    { filter: "grayscale(1) contrast(2.4) brightness(1.1)", offset: 0.28 },
    { filter: "grayscale(1) contrast(1.6)", offset: 0.85 },
    { filter: "none" },
  ], { duration: 260, easing: "steps(1, end)" }); // owner 2026-11-29: 150 ms went unnoticed
  if (kind !== "chance") return;

  // two quick blackouts of every light in the cabinet, right after the impact frame: the still swaps to its
  // lights-off render (CabinetATest, html.cabA-lightsoff) and the live lights dim with the rest of the picture
  const root = document.documentElement;
  [[260, 360], [430, 540]].forEach(([on, off]) => {
    window.setTimeout(() => root.classList.add("cabA-lightsoff"), on);
    window.setTimeout(() => root.classList.remove("cabA-lightsoff"), off);
  });
  stage.animate([
    { filter: "none" }, { filter: "brightness(0.55)", offset: 0.01 }, { filter: "none", offset: 0.36 },
    { filter: "brightness(0.5)", offset: 0.6 }, { filter: "none", offset: 1 },
  ], { duration: 280, delay: 260, easing: "steps(1, end)" });
  // Glass cracks and the screws/frame coming off: to be Blender renders (owner 2026-11-29), not 2D drawing.
}


export default function CardDeal3D({ ver, stillVer, socketVer, stage }: { ver: string; stillVer: string; socketVer: string; stage: HTMLElement }) {
  const [canvas, setCanvas] = useState<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!canvas) return;
    let disposed = false;
    let raf = 0;
    const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.localClippingEnabled = true;
    renderer.setClearColor(0x000000, 0);
    const scene = new THREE.Scene();
    let camera = new THREE.PerspectiveCamera();
    let rig: CabinetRig | null = null;
    // endT / endAt: the game ends its deal phase a little before the last card is down, so the deal clock
    // runs on from where the game stopped it rather than snapping the late cards into place
    const deal = { phase: "idle", setCount: 3, ejectClock: 0, t: -1, endT: -1, endAt: 0 };
    const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

    // A pool of six, so the last hand's cards can still be sinking while the next three wait in the outlet.
    const cards: Card[] = [];
    let hand: Card[] = [];
    let lip: THREE.Mesh | null = null;
    // the sockets' turning parts: pivots at rest, and when each started turning (-1: at rest, the still shows it)
    type Turner = { group: THREE.Group; lift: THREE.Matrix4; liftInv: THREE.Matrix4; flip: THREE.Matrix4; flipInv: THREE.Matrix4;
      axis: THREE.Vector3; start: number };
    const turners: Turner[] = [];
    let dip = 0.18;
    /** Socket i's transform `now` into its turn: dip down its lift, turn half a turn about the card's long axis, rise. */
    const turnAt = (i: number, now: number) => {
      const t = turners[i];
      if (!t || t.start < 0) return null;
      const local = now - t.start - i * TURN.staggerMs;
      const down = smooth(clamp01(local / TURN.dipMs)) - smooth(clamp01((local - TURN.turnEndMs) / TURN.riseMs));
      const angle = Math.PI * smoother(clamp01((local - TURN.dipMs) / (TURN.turnEndMs - TURN.dipMs)));
      const D = t.lift.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, -dip * Math.max(0, down))).multiply(t.liftInv);
      const F = t.flip.clone().multiply(new THREE.Matrix4().makeRotationY(angle)).multiply(t.flipInv);
      return { M: D.multiply(F), done: local >= TURN_TOTAL_MS, started: local >= 0 };
    };
    // sockets sunk by a card on the target (-1: at rest)
    const sinks: { start: number; kind: SinkKind }[] = [0, 1, 2].map(() => ({ start: -1, kind: "attack" as SinkKind }));
    /** Socket i pushed down its lift by an Attack/Chance on the target: a hard drop, held, back up. */
    const sinkAt = (i: number, now: number) => {
      const t = turners[i], s = sinks[i];
      if (!t || s.start < 0) return null;
      const k = SINK[s.kind], local = now - s.start;
      if (local >= k.totalMs) return { M: new THREE.Matrix4(), done: true };
      const fall = clamp01(local / k.dropMs);
      let down = fall * fall; // accelerating, like it gave way
      const rise = clamp01((local - k.dropMs - k.holdMs) / (k.totalMs - k.dropMs - k.holdMs));
      if (rise > 0) down = 1 - smooth(rise) + 0.12 * Math.sin(rise * Math.PI) * (1 - rise);
      // a chance sink judders while it is held down
      if (s.kind === "chance" && fall >= 1 && rise <= 0) down -= 0.06 * Math.sin(local * 0.09) * Math.exp(-(local - k.dropMs) / 500);
      const M = t.lift.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, -dip * k.depth * down)).multiply(t.liftInv);
      return { M, done: false };
    };
    // the Chance-on-target sequence playing (or held on its last frame) over one socket until the next DRAW
    let impactSeq: { slot: number; start: number } | null = null;
    const impactFrames = [0, 1, 2].map((i) => Array.from({ length: IMPACT.frames }, (_, f) => {
      const im = new Image();
      im.src = `${RIG_DIR}/impact-${"LCR"[i]}.${IMPACT.ver}/${String(f).padStart(4, "0")}.webp`;
      return im;
    }));
    const lightsOff = new Image();
    lightsOff.src = `${RIG_DIR}/cabinet-a-lightsoff.v10.webp`;   // preload for the blink (CabinetATest CSS)
    const textures = new Map<string, THREE.Texture>();
    const G = {
      O: new THREE.Vector3(), xr: new THREE.Vector3(), yr: new THREE.Vector3(), zr: new THREE.Vector3(),
      chute: new THREE.Vector3(), W: 0.396, L: 0.596, camPos: new THREE.Vector3(),
      camX: new THREE.Vector3(), camY: new THREE.Vector3(), camZ: new THREE.Vector3(),
      /** Into the stack in the slit (from the card nearest the player to the one behind it). */
      stackBack: new THREE.Vector3(),
      sockets: [] as { c: THREE.Vector3; x: THREE.Vector3; y: THREE.Vector3; z: THREE.Vector3; foot: THREE.Vector3 }[],
    };
    const up = new THREE.Vector3(0, 1, 0);

    // the table layer the game draws in its stage, and what goes on it besides the 3D render
    // A fixed size, whatever the window does: the game holds it as a texture of this size and only scales the
    // sprite, so a canvas resized under it stretched the cards (owner 2026-11-29: cards blew up after a resize)
    const tableCanvas = document.createElement("canvas");
    tableCanvas.width = Math.round((CROP[2] - CROP[0]) * TABLE_LAYER_SCALE);
    tableCanvas.height = Math.round((CROP[3] - CROP[1]) * TABLE_LAYER_SCALE);
    const tg = tableCanvas.getContext("2d")!;
    let attached = false;
    const wells = new Image();
    wells.src = `${RIG_DIR}/cabinet-a-socket-wells.${stillVer}.webp`;
    const size = () => {
      const k = backingScale(stage);
      renderer.setPixelRatio(1);
      renderer.setSize(Math.round((CROP[2] - CROP[0]) * k), Math.round((CROP[3] - CROP[1]) * k), false);
    };

    /**
     * A face as the game shows it: from its silver frame in, without the black rim round the art (owner
     * 2026-11-18 / 2026-11-28; battleSymbolImages FACE_RIMS, in the 600 x 900 art's pixels). Seen from the
     * geometry's back side, so u is mirrored to read the right way round.
     */
    const faceTexture = (url: string, symbol: string) => {
      let tex = textures.get(url);
      if (!tex) {
        tex = new THREE.TextureLoader().load(url, () => kick());
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = 8;
        const rim = battleSymbolFaceRim(symbol) ?? { left: 0, top: 0, right: 0, bottom: 0 };
        const w = (600 - rim.left - rim.right) / 600, h = (900 - rim.top - rim.bottom) / 900;
        tex.repeat.set(-w, h);
        tex.offset.set(rim.left / 600 + w, rim.bottom / 900);
        textures.set(url, tex);
      }
      return tex;
    };

    /**
     * Waiting over socket i, back to the player (the 2D game's waiting pose). Parallel to the picture, so it
     * stands square on screen with no lean (owner 2026-11-28), and brought along the line of sight toward the
     * player so it reads PRESENT_GROW times larger at the same place on screen.
     */
    const presentFrame = (i: number): Frame => {
      const S = G.sockets[i];
      const n = G.camZ.clone().negate();
      const t = G.camY.clone().negate();
      const x = new THREE.Vector3().crossVectors(t, n);
      const c0 = S.foot.clone().addScaledVector(G.camY, G.L * (0.5 - PRESENT_DROP)).addScaledVector(up, 0.012);
      const c = G.camPos.clone().lerp(c0, 1 / PRESENT_GROW);
      return { c, t, n, x, k: 0 };
    };
    /** Screen quad (stage px) of a frame as this layer draws it, for clicks. */
    const screenQuad = (f: Frame) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => {
      const p = f.c.clone().addScaledVector(f.x, (a * G.W) / 2).addScaledVector(f.t, (b * G.L) / 2).project(camera);
      return [CROP[0] + ((p.x + 1) / 2) * (CROP[2] - CROP[0]), CROP[1] + ((1 - p.y) / 2) * (CROP[3] - CROP[1])];
    });
    /** Lying face up in socket i (the face is on the geometry's back side, so that side looks up). */
    const placedFrame = (i: number): Frame => {
      const S = G.sockets[i];
      // the rig's socket centre is the old card tray (.0355 up the socket); the glass socket's top is at .029
      // (cab_a_build.py SOCKET_Z, owner 2026-11-30), so the card lies 6.5 mm lower, just on the glass
      return { c: S.c.clone().addScaledVector(S.z, CARD_ON_GLASS), x: S.x.clone().negate(), t: S.y.clone().negate(), n: S.z.clone(), k: 0 };
    };
    const floatHeight = (elapsed: number, i: number) => {
      const r = smooth(clamp01(elapsed / FLOAT.easeInMs));
      return r * (FLOAT.lift + FLOAT.swing * Math.sin((elapsed / FLOAT.periodMs) * Math.PI * 2 + i * 2.1)) * PX;
    };
    const setOpacity = (card: Card, o: number) => {
      for (const m of [card.back.material, card.face.material] as THREE.MeshBasicMaterial[]) {
        if (m.opacity === o) continue;
        m.opacity = o;
        if (m.transparent !== o < 1) { m.transparent = o < 1; m.needsUpdate = true; }
      }
    };
    const setVisible = (card: Card, v: boolean) => { card.back.visible = card.face.visible = v; };
    /** Where a point is over socket i's surface, and how high above it. */
    const onSocket = (p: THREE.Vector3, i: number) => {
      const S = G.sockets[i];
      const h = Math.max(0, p.clone().sub(S.c).dot(S.z));
      return { h, at: p.clone().addScaledVector(S.z, -h) };
    };
    const showShadow = (card: Card, at: THREE.Vector3, i: number, h: number, strength: number) => {
      const S = G.sockets[i];
      card.shadow.visible = strength > 0.01;
      card.shadow.position.copy(at).addScaledVector(S.z, 0.003);
      card.shadow.quaternion.copy(basisQuat(S.x, S.y, S.z));
      const grow = 1 + h * 0.9;
      card.shadow.scale.set(G.W * 1.25 * grow, G.L * 0.5 * grow, 1);
      (card.shadow.material as THREE.MeshBasicMaterial).opacity = 0.55 * clamp01(1 - h / 0.7) * strength;
    };

    /** Pose one card for `now`; says whether it is still moving and how much it shades the outlet's lip. */
    const pose = (card: Card, now: number): { moving: boolean; lip: number } => {
      const { O, zr, W, L } = G;
      const i = card.slot;
      card.shadow.visible = false;
      setVisible(card, card.status !== "hidden");
      if (card.status === "hidden") return { moving: false, lip: 0 };
      setOpacity(card, 1);

      if (card.status === "slit" || card.status === "deal") {
        if (card.status === "slit" && i >= deal.setCount) { card.since = 0; setVisible(card, false); return { moving: false, lip: 0 }; }
        if (card.status === "slit" && !card.since) card.since = now;
        // three cards stacked in the slit, spaced along the card's normal so no two pass through each other
        // place in the stack: the right socket's card is on top (nearest the player) and dealt first, then the
        // centre, then the left, so no card in flight ever crosses one already standing, and the card pulled is
        // always the one in front (owner 2026-11-29: no overlaps)
        const sp = 2 - i;
        const slotO = O.clone().addScaledVector(G.stackBack, (sp - 1) * STACK_GAP);
        const dealT = deal.phase === "dealing" ? Math.max(0, deal.t) : deal.endT + (now - deal.endAt);
        const local = card.status === "deal" ? dealT - sp * STAGGER_MS : -1;
        const slide = clamp01(local / SLIDE_MS);
        const flight = clamp01((local - SLIDE_MS) / CURVE_MS);
        if (flight >= 1) { card.status = "wait"; card.since = now; return pose(card, now); }
        // PULL: out of the slit, the free end drooping more the further it is out, turning toward the table.
        // The guide behind the slit runs down at CHUTE_DEG, so a card hangs out of the mouth along the face.
        // set into the outlet: it slides out of the slit and stops (owner 2026-11-28: no movement once set). The
        // lower a card sits in the stack, the further it hangs out, so all three show (owner 2026-11-29)
        const emerge = card.status === "slit" ? 1 - Math.pow(1 - clamp01((now - card.since) / EMERGE_MS), 3) : 1;
        const ePrep = (0.22 + 0.06 * sp) * emerge;
        const eEnd = L + 0.02;
        const e = ePrep + (eEnd - ePrep) * smooth(slide);
        // hanging, the free end droops toward the face; pulled, it lifts toward the player like a card drawn by a
        // finger, away from the cards still behind it
        const kHang = 1.0 * Math.pow(Math.min(e, L) / L, 1.5) + 0.25;
        const kPull = kHang * (1 - smooth(slide)) - 0.9 * smooth(slide);
        const T0 = G.chute.clone().applyAxisAngle(zr, 0.3 * smooth(slide));
        const N0 = zr.clone().negate().projectOnPlane(T0).normalize();     // the free end curls back toward the face
        const X0 = new THREE.Vector3().crossVectors(T0, N0).normalize();
        if (flight <= 0) {
          writePulled(card.pos, slotO, T0, N0, X0, e, kPull, W, L);
          card.back.geometry.computeVertexNormals();
          return { moving: card.status === "deal" || emerge < 1, lip: Math.min(e, L) / L };
        }
        // FLOW: from where the pull left it, a cubic up and over to the socket, standing up at the end
        const A = frameOfPulled(slotO, T0, N0, X0, eEnd, kPull, L);
        const B = presentFrame(i);
        const S = G.sockets[i];
        const f = smoother(flight);
        const P1 = A.c.clone().addScaledVector(A.t, 0.18).addScaledVector(zr, 0.34).addScaledVector(up, 0.12);
        const P2 = B.c.clone().addScaledVector(S.z, 0.3).addScaledVector(up, 0.08);
        const u = 1 - f;
        const c = A.c.clone().multiplyScalar(u * u * u).addScaledVector(P1, 3 * u * u * f)
          .addScaledVector(P2, 3 * u * f * f).addScaledVector(B.c, f * f * f);
        const q = frameQuat(A).slerp(frameQuat(B), smooth(flight));
        // the droop relaxes, with one soft flex in the air, and is gone on arrival
        const k = A.k * (1 - f) * (1 - f) + 0.55 * Math.sin(Math.PI * f) * Math.sin(Math.PI * 2 * f) * (1 - f);
        writeBent(card.pos, frameFromQuat(c, q, k), W, L);
        card.back.geometry.computeVertexNormals();
        const below = onSocket(c, i);
        showShadow(card, below.at, i, below.h, clamp01(flight * 3));
        return { moving: true, lip: 1 - clamp01(flight * 4) };
      }

      if (card.status === "wait") {
        const P = presentFrame(i);
        const fh = floatHeight(now - card.since, i);
        P.c.addScaledVector(up, fh);
        writeBent(card.pos, P, W, L);
        card.back.geometry.computeVertexNormals();
        showShadow(card, onSocket(G.sockets[i].foot, i).at, i, 0.05 + fh, 0.9);
        return { moving: true, lip: 0 };
      }

      if (card.status === "reveal" || card.status === "placed") {
        const time = card.status === "placed" ? CABINET_PRESENT_REVEAL_MS : card.revealT;
        const P = presentFrame(i);
        // clicked mid-float: that height goes over its first moments, as in the 2D game
        P.c.addScaledVector(up, card.hungAtReveal * (1 - smooth(clamp01(time / 240))));
        // the 2D game squashes it to an edge at 180 ms; here it is a real half turn about its long axis
        const turn = time < 60 ? 0 : time < 180 ? 0.5 * smooth((time - 60) / 120) : 0.5 + 0.5 * smooth(clamp01((time - 180) / 140));
        const flipQ = new THREE.Quaternion().setFromAxisAngle(P.t, -Math.PI * turn).multiply(frameQuat(P));
        const raised = sampleCabinetManualReveal(REST_QUAD, time, 1, 0, true).raised;
        // the little lift before it drops, as the 2D landing has it
        const after = time - 320;
        const lift = after > 0 ? 10 * PX * smooth(clamp01(after / 297)) * (1 - clamp01((after - 297) / 104)) : 0;
        const D = placedFrame(i);
        const c = D.c.clone().lerp(P.c, raised).addScaledVector(up, lift);
        const q = frameQuat(D).slerp(flipQ, raised);
        writeBent(card.pos, frameFromQuat(c, q), W, L);
        card.back.geometry.computeVertexNormals();
        if (raised > 0.01) {
          const below = onSocket(c, i);
          showShadow(card, below.at, i, below.h * 0.5, raised);
        }
        return { moving: card.status === "reveal", lip: 0 };
      }

      // exit, a card lying in its socket: it rides the socket's turn and ends up under the table
      if (card.from && card.from === card.placedAt) {
        const turn = turnAt(i, now);
        writeBent(card.pos, card.from, W, L);
        card.back.geometry.computeVertexNormals();
        if (!turn || turn.done) {
          card.status = "hidden"; setVisible(card, false); card.back.matrix.identity(); card.face.matrix.identity();
          return { moving: false, lip: 0 };
        }
        card.back.matrix.copy(turn.M); card.face.matrix.copy(turn.M);
        return { moving: true, lip: 0 };
      }
      // exit, a card still waiting out in front: it sinks into its socket and goes
      const e = clamp01((now - card.since) / (EXIT_MS + 45 * i));
      const from = card.from ?? placedFrame(i);
      writeBent(card.pos, { ...from, c: from.c.clone().addScaledVector(G.sockets[i].z, -0.04 * smooth(e)) }, W, L);
      card.back.geometry.computeVertexNormals();
      setOpacity(card, 1 - smooth(e));
      if (e >= 1) { card.status = "hidden"; setVisible(card, false); return { moving: false, lip: 0 }; }
      return { moving: true, lip: 0 };
    };

    const render = () => {
      raf = 0;
      if (!rig || !lip || disposed) return;
      const now = performance.now();
      let moving = false;
      let lipAmount = 0;
      for (const card of cards) {
        const r = pose(card, now);
        moving ||= r.moving;
        lipAmount = Math.max(lipAmount, r.lip);
      }
      // the turning sockets (the empty well goes under each while it turns, in the table layer below)
      const turning = turners.map((t, i) => {
        const turn = turnAt(i, now);
        const on = Boolean(turn && turn.started && !turn.done);
        if (turn?.done) t.start = -1;
        moving ||= Boolean(turn && !turn.done);
        // or sunk by a card on the target; the card lying in it goes down with it
        const sink = on ? null : sinkAt(i, now);
        if (sink?.done) sinks[i].start = -1;
        const sunkM = sink && !sink.done ? sink.M : null;
        moving ||= Boolean(sunkM);
        // the impact sequence has this socket's carriers left out, so they stay drawn here while it is up
        const held = !on && !sunkM && impactSeq?.slot === i;
        for (const c of cards) if (c.status === "placed" && c.slot === i) {
          c.back.matrix.copy(sunkM ?? new THREE.Matrix4()); c.face.matrix.copy(c.back.matrix);
          // owner 2026-11-29: half the card vanished as it sank, into the socket's live tray and under the
          // table's depth-only occluders; while sunk (or lying in the live tray after) it is drawn whole, over them
          for (const m of [c.back.material, c.face.material] as THREE.MeshBasicMaterial[]) m.depthTest = !(sunkM || held);
        }
        t.group.visible = on || Boolean(sunkM) || held;
        if (turn && on) t.group.matrix.copy(turn.M);
        else if (sunkM) t.group.matrix.copy(sunkM);
        else if (held) t.group.matrix.identity();
        return on || Boolean(sunkM);
      });
      // the socket blinking with the impact sequence (IMPACT.blink): the card in it lit up / gone dark
      const blink = impactSeq
        ? BLINK_LEVEL[IMPACT.blink[Math.min(IMPACT.frames - 1, Math.floor(((now - impactSeq.start) / 1000) * IMPACT.fps))]] ?? 1
        : 1;
      for (const c of cards) {
        const v = c.status === "placed" && c.slot === impactSeq?.slot ? blink : 1;
        (c.back.material as THREE.MeshBasicMaterial).color.setScalar(v);
        (c.face.material as THREE.MeshBasicMaterial).color.setScalar(v);
      }
      // the shadow a protruding card throws on the face just under the mouth
      lip.visible = lipAmount > 0.01;
      (lip.material as THREE.MeshBasicMaterial).opacity = 0.6 * Math.min(1, lipAmount * 1.4);
      lip.scale.set(G.W + 0.07, 0.05 + 0.2 * lipAmount, 1);
      lip.position.copy(G.O).addScaledVector(G.yr, -0.012 - (0.05 + 0.2 * lipAmount) / 2).addScaledVector(G.zr, 0.002);
      const layerApi = (window as Window & { __cabinet3dLayer?: { attach: (c: HTMLCanvasElement, r: { x: number; y: number; w: number; h: number }) => void } }).__cabinet3dLayer;
      if (layerApi && !attached) {
        layerApi.attach(tableCanvas, { x: CROP[0], y: CROP[1], w: CROP[2] - CROP[0], h: CROP[3] - CROP[1] });
        attached = true;
      }
      if (attached) {
        const atOutlet = (c: Card) => c.status === "slit" || c.status === "deal";
        const saved: [THREE.Object3D, boolean][] = [];
        const hide = (o: THREE.Object3D) => { saved.push([o, o.visible]); o.visible = false; };
        const restore = () => { for (const [o, v] of saved) o.visible = v; saved.length = 0; };
        // the table pass, composited over the empty wells and the table lights, for the game's stage
        cards.forEach((c) => { if (atOutlet(c)) { hide(c.back); hide(c.face); hide(c.shadow); } });
        hide(lip);
        renderer.render(scene, camera);
        const kx = tableCanvas.width / (CROP[2] - CROP[0]), ky = tableCanvas.height / (CROP[3] - CROP[1]);
        tg.clearRect(0, 0, tableCanvas.width, tableCanvas.height);
        if (wells.complete && wells.naturalWidth) {
          turning.forEach((on, i) => {
            if (!on || impactSeq) return;
            const [x0, y0, x1, y1] = WELL_RECTS[i];
            tg.drawImage(wells, x0 - WELLS[0], y0 - WELLS[1], x1 - x0, y1 - y0,
              (x0 - CROP[0]) * kx, (y0 - CROP[1]) * ky, (x1 - x0) * kx, (y1 - y0) * ky);
          });
        }
        if (impactSeq) {
          const elapsed = now - impactSeq.start;
          const f = Math.min(IMPACT.frames - 1, Math.floor((elapsed / 1000) * IMPACT.fps));
          const alpha = 1 - clamp01((elapsed - IMPACT_FADE.startMs) / IMPACT_FADE.ms);
          moving = true;
          const im = impactFrames[impactSeq.slot][f];
          if (alpha > 0 && im.complete && im.naturalWidth) {
            const [ix0, iy0, ix1, iy1] = IMPACT.crop;
            tg.globalAlpha = alpha;
            tg.drawImage(im, (ix0 - CROP[0]) * kx, (iy0 - CROP[1]) * ky, (ix1 - ix0) * kx, (iy1 - iy0) * ky);
            tg.globalAlpha = 1;
          }
          // faded out and the blink over: the socket is back to the still's own
          if (alpha <= 0 && f >= IMPACT.frames - 1) impactSeq = null;
        }
        const lights = (window as Window & { __cabinetTableLights?: { canvas: HTMLCanvasElement; box: { x: number; y: number; w: number; h: number } } }).__cabinetTableLights;
        if (lights && lights.canvas.width) {
          const { x, y, w, h } = lights.box;
          tg.drawImage(lights.canvas, (x - CROP[0]) * kx, (y - CROP[1]) * ky, w * kx, h * ky);
        }
        tg.drawImage(renderer.domElement, 0, 0, tableCanvas.width, tableCanvas.height);
        restore();
        // the outlet pass, on this page's own layer
        cards.forEach((c) => { if (!atOutlet(c)) { hide(c.back); hide(c.face); hide(c.shadow); } });
        turners.forEach((t) => hide(t.group));
        renderer.render(scene, camera);
        restore();
      } else {
        renderer.render(scene, camera);
      }
      // waiting cards float, so keep drawing while anything is moving
      if (moving && !reducedMotion) raf = requestAnimationFrame(render);
    };
    function kick() { if (!raf) raf = requestAnimationFrame(render); }

    /** The hand being set into the outlet: three free cards from the pool. */
    const newHand = () => {
      const free = cards.filter((c) => c.status === "hidden");
      for (const c of cards) if (free.length < 3 && c.status === "exit") { c.status = "hidden"; free.push(c); }
      hand = free.slice(0, 3);
      hand.forEach((c, i) => {
        c.status = "slit"; c.slot = i; c.since = 0; c.revealT = 0; c.hungAtReveal = 0; c.from = undefined; c.placedAt = undefined;
        c.back.matrix.identity(); c.face.matrix.identity();
        const face = c.face.material as THREE.MeshBasicMaterial;
        face.map = null; face.needsUpdate = true;
      });
    };
    const exitHand = () => {
      const now = performance.now();
      for (const c of hand) {
        if (c.status === "hidden" || c.status === "slit" || c.status === "deal") { c.status = "hidden"; continue; }
        // leave from wherever it rests now; a card down in its socket turns over with it
        if (c.status === "wait") c.from = presentFrame(c.slot);
        else {
          c.from = c.placedAt = placedFrame(c.slot);
          if (turners[c.slot]) turners[c.slot].start = now;
        }
        c.status = "exit"; c.since = now;
        // turning under the table, it is hidden by the table again
        for (const m of [c.back.material, c.face.material] as THREE.MeshBasicMaterial[]) m.depthTest = true;
      }
      hand = [];
      impactSeq = null; // the cracked glass and loose parts last only for that game
      kick();
    };

    const onPile = (e: Event) => {
      const d = (e as CustomEvent).detail ?? {};
      const phase: string = d.phase ?? deal.phase;
      if (Number.isFinite(d.setCount)) deal.setCount = d.setCount;
      if (Number.isFinite(d.ejectClock)) deal.ejectClock = d.ejectClock;
      if ((phase === "setting" || phase === "set") && !hand.some((c) => c.status === "slit")) {
        if (hand.length) exitHand();
        newHand();
      }
      if (phase === "dealing") hand.forEach((c) => { if (c.status === "slit") c.status = "deal"; });
      if (phase !== "dealing" && deal.phase === "dealing") { deal.endT = Math.max(0, deal.t); deal.endAt = performance.now(); }
      if (phase !== "dealing") deal.t = -1;
      deal.phase = phase;
      kick();
    };
    const onClock = (e: Event) => {
      const time = (e as CustomEvent).detail?.time;
      if (!Number.isFinite(time) || deal.phase !== "dealing") return;
      deal.t = Math.max(0, time - deal.ejectClock);
      kick();
    };
    const onCard = (e: Event) => {
      const d = (e as CustomEvent).detail ?? {};
      if (d.type === "exit") { exitHand(); return; }
      if (d.type !== "reveal") return;
      const c = hand[d.index];
      if (!c) return;
      if (c.status !== "reveal" && c.status !== "placed") {
        c.hungAtReveal = c.status === "wait" ? floatHeight(performance.now() - c.since, c.slot) : 0;
        c.status = "reveal";
        const face = c.face.material as THREE.MeshBasicMaterial;
        if (d.image) { face.map = faceTexture(d.image, d.symbol ?? ""); face.needsUpdate = true; }
      }
      c.revealT = d.time;
      if (d.time >= CABINET_PRESENT_REVEAL_MS) c.status = "placed";
      kick();
    };
    // the phase attribute catches whatever happened before this layer was listening
    const mo = new MutationObserver(() => {
      const p = stage.dataset.dealPhase;
      if (p && p !== deal.phase) onPile(new CustomEvent("phase", { detail: { phase: p } }));
    });
    mo.observe(stage, { attributes: true, attributeFilter: ["data-deal-phase"] });

    (async () => {
      const [rigJson, env, back, socketsGltf, socketsRig] = await Promise.all([
        fetch(`${RIG_DIR}/cabinet-a-draw-rig.${ver}.json`).then((r) => r.json() as Promise<CabinetRig>),
        new HDRLoader().loadAsync(`${RIG_DIR}/cabinet-a-draw-env.${ENV_VER}.hdr`),
        new THREE.TextureLoader().loadAsync(PLAYER_CARD_BACK_IMAGE),
        new GLTFLoader().loadAsync(`${RIG_DIR}/cabinet-a-sockets.${socketVer}.glb`),
        fetch(`${RIG_DIR}/cabinet-a-sockets.${socketVer}.json`).then((r) => r.json() as Promise<SocketsRig>),
      ]);
      if (disposed) return;
      rig = rigJson;
      env.mapping = THREE.EquirectangularReflectionMapping;
      scene.environment = env;
      scene.environmentIntensity = 0.9;
      camera = cameraForCrop(rig, CROP);
      const CW = m4(rig.cameraWorld);
      G.camPos.setFromMatrixPosition(CW);
      CW.extractBasis(G.camX, G.camY, G.camZ);
      G.camX.normalize(); G.camY.normalize(); G.camZ.normalize();
      const R = m4(rig.readerWorld);
      const e = R.elements;
      G.xr.set(e[0], e[1], e[2]).normalize();
      G.yr.set(e[4], e[5], e[6]).normalize();
      G.zr.set(e[8], e[9], e[10]).normalize();
      G.O.set(...rig.slot.center).applyMatrix4(R);
      const ch = (CHUTE_DEG * Math.PI) / 180;
      G.chute.copy(G.zr).multiplyScalar(Math.cos(ch)).addScaledVector(G.yr, -Math.sin(ch)).normalize();
      G.stackBack.copy(G.zr).negate().projectOnPlane(G.chute).normalize();
      [G.W, G.L] = rig.card;
      G.sockets = rig.sockets.map((rows) => {
        const M = m4(rows);
        const el = M.elements;
        const c = new THREE.Vector3().setFromMatrixPosition(M);
        const y = new THREE.Vector3(el[4], el[5], el[6]).normalize();
        return {
          c, y,
          x: new THREE.Vector3(el[0], el[1], el[2]).normalize(),
          z: new THREE.Vector3(el[8], el[9], el[10]).normalize(),
          // where a waiting card stands: 94% of the way to the socket's near edge, as in the 2D game
          foot: c.clone().addScaledVector(y, G.L * (0.5 - 0.94)),
        };
      });
      back.colorSpace = THREE.SRGBColorSpace;
      back.anisotropy = 8;
      // the back art has a black margin outside its silver frame (owner 2026-11-28: no black edge): show it from
      // the frame in, measured on screen as 5.6 % of the width each side and 3.7 % of the height top and bottom
      back.repeat.set(1 - 2 * 0.056, 1 - 2 * 0.037);
      back.offset.set(0.056, 0.037);
      const clip = new THREE.Plane(G.zr.clone(), -G.zr.dot(G.O) + 0.0005);
      const blob = softTexture("blob");
      const corners = cornerMask();
      for (let n = 0; n < 6; n++) {
        const geo = new THREE.PlaneGeometry(1, 1, 1, SEG);
        const pos = geo.getAttribute("position") as THREE.BufferAttribute;
        pos.setUsage(THREE.DynamicDrawUsage);
        // The art shows exactly in its own colours, unlit and not tone mapped (owner 2026-11-29: lit, it went
        // brown, then pale). A lit material also takes the scene's studio environment as a reflection on every
        // card, whatever its own envMapIntensity says (that applies only to its own envMap): measured, a flat
        // #141414 came out #363636.
        const common = { toneMapped: false, clippingPlanes: [clip], alphaMap: corners, alphaTest: 0.5 };
        const backMesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ ...common, map: back, side: THREE.FrontSide }));
        const faceMesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ ...common, side: THREE.BackSide }));
        for (const m of [backMesh, faceMesh]) { m.frustumCulled = false; m.renderOrder = 10; m.visible = false; m.matrixAutoUpdate = false; }
        const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({
          map: blob, transparent: true, opacity: 0, depthWrite: false, toneMapped: false,
        }));
        shadow.renderOrder = 1;
        shadow.visible = false;
        scene.add(shadow, backMesh, faceMesh);
        cards.push({ back: backMesh, face: faceMesh, pos, shadow, status: "hidden", slot: 0, since: 0, revealT: 0, hungAtReveal: 0 });
      }
      // the sockets: each one's turning parts in a group of its own (hidden at rest: the still shows them), and the
      // table as depth only, drawn first, so whatever goes below it is hidden where the real table would hide it
      dip = socketsRig.dip;
      socketsRig.sockets.forEach((sr) => {
        const lift = m4(sr.liftWorld), flip = m4(sr.flipWorld);
        const group = new THREE.Group();
        group.matrixAutoUpdate = false;
        group.visible = false;
        scene.add(group);
        turners.push({ group, lift, liftInv: lift.clone().invert(), flip, flipInv: flip.clone().invert(),
          axis: new THREE.Vector3(), start: -1 });
      });
      const occluder = new THREE.MeshBasicMaterial({ colorWrite: false });
      // The live socket's glass shows the still itself (owner 2026-12-02: the table's diagonal sheens cross the
      // sockets, so no flat colour could match): each pixel looks the still up where that point of the glass sits
      // at rest, through the game camera, so at rest it is the still exactly and it carries its sheen as it moves.
      // (Real transmission needs the scene behind the glass, and on this layer there is none.)
      const stillTex = new THREE.TextureLoader().load(`${RIG_DIR}/cabinet-a-test.${stillVer}.webp`, () => kick());
      stillTex.colorSpace = THREE.SRGBColorSpace;
      camera.updateMatrixWorld();
      camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
      const stillGlass = (restWorld: THREE.Matrix4) => new THREE.ShaderMaterial({
        uniforms: {
          map: { value: stillTex },
          restVP: { value: camera.projectionMatrix.clone().multiply(camera.matrixWorldInverse).multiply(restWorld) },
          crop: { value: new THREE.Vector4(...CROP) },
        },
        vertexShader: `uniform mat4 restVP; varying vec4 vRest;
          void main() { vRest = restVP * vec4(position, 1.0); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: `uniform sampler2D map; uniform vec4 crop; varying vec4 vRest;
          void main() {
            vec2 ndc = vRest.xy / vRest.w;
            vec2 px = vec2(crop.x + (ndc.x * 0.5 + 0.5) * (crop.z - crop.x), crop.y + (0.5 - ndc.y * 0.5) * (crop.w - crop.y));
            gl_FragColor = texture2D(map, vec2(px.x / 1920.0, 1.0 - px.y / 1080.0));
            #include <colorspace_fragment>
          }`,
      });
      const parts: THREE.Mesh[] = [];
      socketsGltf.scene.traverse((o) => { if ((o as THREE.Mesh).isMesh) parts.push(o as THREE.Mesh); });
      for (const m of parts) {
        m.updateWorldMatrix(true, false);
        const world = m.matrixWorld.clone();
        const name = m.name || m.parent?.name || "";
        const tag = socketsRig.sockets.findIndex((sr) => name.startsWith("sock" + sr.tag));
        if (tag >= 0) {
          // the socket's glass (owner 2026-11-30: the socket is the table's glass too): the still, as above
          const mat = m.material as THREE.MeshPhysicalMaterial;
          if (mat.transmission > 0) m.material = stillGlass(world);
          turners[tag].group.add(m);
        } else if (name.startsWith("occ")) {
          m.material = occluder;
          m.renderOrder = -1;
          scene.add(m);
        } else continue;
        m.matrixAutoUpdate = false;
        m.matrix.copy(world);
        m.frustumCulled = false;
      }
      lip = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({
        map: softTexture("lip"), transparent: true, opacity: 0, depthWrite: false, toneMapped: false,
      }));
      lip.quaternion.copy(basisQuat(G.xr, G.yr, G.zr));
      lip.renderOrder = 2;
      scene.add(lip);
      size();
      const p = stage.dataset.dealPhase;
      if (p) onPile(new CustomEvent("phase", { detail: { phase: p } }));
      render();
    })().catch((err) => console.warn("Card deal 3D:", err));

    // a click anywhere on a waiting card turns it (the game's own targets are only the 2D card's size)
    const onClick = (e: MouseEvent) => {
      const place = (window as Window & { __cabinet3dPlace?: (index: number) => void }).__cabinet3dPlace;
      if (!place || !rig) return;
      const r = stage.getBoundingClientRect();
      const k = r.width / 1920;
      const px = (e.clientX - r.left) / k, py = (e.clientY - r.top) / k;
      const now = performance.now();
      hand.forEach((c, i) => {
        if (c.status !== "wait") return;
        const P = presentFrame(i);
        P.c.addScaledVector(up, floatHeight(now - c.since, i));
        const q = screenQuad(P);
        let inside = true;
        for (let a = 0; a < 4; a++) {
          const [x0, y0] = q[a], [x1, y1] = q[(a + 1) % 4];
          if ((x1 - x0) * (py - y0) - (y1 - y0) * (px - x0) < 0) inside = false;
        }
        if (inside) place(i);
      });
    };
    window.addEventListener("click", onClick);
    window.addEventListener("battle:cabinet-pile", onPile);
    window.addEventListener("battle:cabinet-flight-clock", onClock);
    window.addEventListener("battle:cabinet3d-card", onCard);
    // an Attack / Chance landing on the target: its socket sinks, the table lurches (chance: a quake)
    const onLanded = (e: Event) => {
      const d = (e as CustomEvent).detail ?? {};
      const kind: SinkKind | null = !d.onTarget ? null : d.symbol === "Attack" ? "attack" : d.symbol === "Chance" ? "chance" : null;
      if (!kind || reducedMotion) return;
      // the slot the game says it landed in (owner 2026-11-29: guessing it from the landing point sank the
      // Coin next to the Chance instead)
      const slot: number = Number.isInteger(d.index) ? d.index : 0;
      sinks[slot] = { start: performance.now(), kind };
      kick();
      tableImpact(stage, kind);
      if (kind === "chance") impactSeq = { slot, start: performance.now() };
    };
    window.addEventListener("battle:vfx-card-landed", onLanded);
    const onScale = () => { size(); kick(); };
    window.addEventListener("cabinet-a:scale", onScale);
    // the table lights changed, or the game's stage came up (the table layer can be handed over then)
    window.addEventListener("cabinet-a:table-dirty", kick);
    window.addEventListener("battle:stage-ready", kick);
    wells.onload = kick;
    (window as unknown as { __cardDeal3D?: unknown }).__cardDeal3D = { deal, cards, get hand() { return hand; }, render, G, turners, tableCanvas };
    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      mo.disconnect();
      window.removeEventListener("click", onClick);
      window.removeEventListener("battle:cabinet-pile", onPile);
      window.removeEventListener("battle:cabinet-flight-clock", onClock);
      window.removeEventListener("battle:cabinet3d-card", onCard);
      window.removeEventListener("battle:vfx-card-landed", onLanded);
      window.removeEventListener("cabinet-a:scale", onScale);
      window.removeEventListener("cabinet-a:table-dirty", kick);
      window.removeEventListener("battle:stage-ready", kick);
      textures.forEach((t) => t.dispose());
      renderer.dispose();
    };
  }, [canvas, stage, ver, stillVer, socketVer]);

  return (
    <canvas
      ref={setCanvas}
      style={{ position: "absolute", left: CROP[0], top: CROP[1], width: CROP[2] - CROP[0], height: CROP[3] - CROP[1], pointerEvents: "none" }}
    />
  );
}
