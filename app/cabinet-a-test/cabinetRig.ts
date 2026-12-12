import * as THREE from "three";

/** What tools/blender/cab_a_web_draw3d.py exports (glTF / three.js world space, Y up). */
export type CabinetRig = {
  frame: [number, number];
  crop: [number, number, number, number];
  projection: number[][];
  cameraWorld: number[][];
  seatWorld: number[][];
  stroke: number;
  tiltMaxDeg: number;
  ledName: string;
  ledOnStrength: number;
  ledOffStrength: number;
  ledOffColor: string;
  ledOnColor: string;
  readerWorld: number[][];
  slot: { center: [number, number, number]; w: number; h: number; depth: number };
  sockets: number[][][];
  card: [number, number];
};

export const RIG_DIR = "/images/cabinet-a";
/** The environment the live parts reflect: the casino round the cabinet (cab_a_web_draw3d.py env=casino, owner
 * 2026-11-30); the handle and rig themselves are still RIG_VER. */
export const ENV_VER = "v9";

/** Row-major 4x4 from the JSON. */
export const m4 = (r: number[][]) => new THREE.Matrix4().set(...(r.flat() as Parameters<THREE.Matrix4["set"]>));

/**
 * Cam_Game as a three.js camera that renders only `crop` (game px) of the 1920x1080 frame, so a small canvas
 * laid over that rect lines up pixel for pixel with the Cycles still.
 */
export function cameraForCrop(rig: CabinetRig, crop: [number, number, number, number]) {
  const camera = new THREE.PerspectiveCamera();
  const [W, H] = rig.frame;
  const [x0, y0, x1, y1] = crop;
  const sx = (x1 - x0) / W, sy = (y1 - y0) / H;
  const cx = (x0 + x1) / W - 1, cy = 1 - (y0 + y1) / H;
  const cropM = new THREE.Matrix4().set(1 / sx, 0, 0, -cx / sx, 0, 1 / sy, 0, -cy / sy, 0, 0, 1, 0, 0, 0, 0, 1);
  camera.projectionMatrix.copy(cropM.multiply(m4(rig.projection)));
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  m4(rig.cameraWorld).decompose(camera.position, camera.quaternion, camera.scale);
  camera.updateMatrixWorld(true);
  return camera;
}

/** Canvas backing size for a crop: stage px x stage scale x device pixels, capped. */
export function backingScale(stage: HTMLElement) {
  return Math.min(2.5, (window.devicePixelRatio || 1) * (stage.getBoundingClientRect().width / 1920));
}
