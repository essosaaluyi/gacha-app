// Forked lightning as real geometry: each channel is a strip that follows a
// path split again and again at the middle, so it is jagged at every size.
import * as THREE from "three";
import { glow } from "./shaders";
import { TAU, mix, rand } from "./motion";

const CHANNELS = 84;
const POINTS = 33;

const BOLT = `
void main(){
  float x=abs(v.y*2.-1.),b=v.x;
  float core=exp(-x*x*700.)*3.4+exp(-x*24.)*1.1,halo=exp(-x*5.5)*.34*smoothstep(1.,.55,x);
  gl_FragColor=vec4((tone(c,r,w.x*.09+w.y*.06+t*.5)*(halo+core*.45)+vec3(.92,.96,1.)*core)*b*a,1.);
}`;

type Point = [number, number, number];

export function createLightning() {
  const material = glow(BOLT);
  const geometry = new THREE.BufferGeometry();
  const position = new THREE.BufferAttribute(new Float32Array(CHANNELS * POINTS * 6), 3).setUsage(THREE.DynamicDrawUsage);
  // u carries the brightness, v runs across the strip.
  const uv = new THREE.BufferAttribute(new Float32Array(CHANNELS * POINTS * 4), 2).setUsage(THREE.DynamicDrawUsage);
  const index: number[] = [];
  for (let channel = 0; channel < CHANNELS; channel++) {
    for (let i = 0; i < POINTS - 1; i++) {
      const at = (channel * POINTS + i) * 2;
      index.push(at, at + 1, at + 2, at + 2, at + 1, at + 3);
    }
  }
  geometry.setAttribute("position", position);
  geometry.setAttribute("uv", uv);
  geometry.setIndex(index);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.visible = false;
  let used = 0;
  let seed = 0;
  let drawn = "";
  const next = () => rand((seed += 1.37));

  const channel = (from: Point, to: Point, rough: number, width: number, bright: number, forks: number) => {
    if (used >= CHANNELS) return;
    const path: Point[] = new Array(POINTS);
    path[0] = from;
    path[POINTS - 1] = to;
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    let spread = length * rough;
    for (let step = POINTS - 1; step > 1; step /= 2) {
      for (let i = 0; i + step < POINTS; i += step) {
        const a = path[i];
        const b = path[i + step];
        const size = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        const off = (next() - 0.5) * 2 * spread;
        path[i + step / 2] = [
          (a[0] + b[0]) / 2 - ((b[1] - a[1]) / size) * off,
          (a[1] + b[1]) / 2 + ((b[0] - a[0]) / size) * off,
          (a[2] + b[2]) / 2 + (next() - 0.5) * spread * 0.8,
        ];
      }
      spread *= 0.54;
    }
    const base = used++ * POINTS * 2;
    for (let i = 0; i < POINTS; i++) {
      const a = path[Math.max(0, i - 1)];
      const b = path[Math.min(POINTS - 1, i + 1)];
      const size = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const along = i / (POINTS - 1);
      const half = width * mix(1, 0.45, along);
      const nx = (-(b[1] - a[1]) / size) * half;
      const ny = ((b[0] - a[0]) / size) * half;
      const [x, y, z] = path[i];
      position.setXYZ(base + i * 2, x + nx, y + ny, z);
      position.setXYZ(base + i * 2 + 1, x - nx, y - ny, z);
      // Forks fade out along their length; trunks stay lit to the end.
      const light = bright * (forks ? 1 : 1 - along * 0.85);
      uv.setXY(base + i * 2, light, 0);
      uv.setXY(base + i * 2 + 1, light, 1);
    }
    for (let i = 0; i < forks; i++) {
      const at = Math.floor(mix(4, POINTS - 8, next()));
      const start = path[at];
      const heading = Math.atan2(to[1] - from[1], to[0] - from[0]) + (next() < 0.5 ? -1 : 1) * mix(0.35, 0.95, next());
      const reach = length * mix(0.18, 0.42, next());
      channel(start, [start[0] + Math.cos(heading) * reach, start[1] + Math.sin(heading) * reach, start[2] + (next() - 0.5) * 0.6], rough, width * 0.5, bright * 0.5, 0);
    }
  };

  /**
   * trunks: strikes from the rim to the pack. crawl: small arcs along the ring.
   * The path only changes with `shape`, so a stroke flickers in place like a
   * real one instead of wriggling every frame.
   */
  const strike = (shape: number, trunks: number, crawl: number, rim: number, inner: [number, number]) => {
    const wanted = `${shape}:${trunks}:${crawl}:${rim}`;
    if (wanted === drawn) return;
    drawn = wanted;
    used = 0;
    seed = shape * 57.31 + 3;
    const turn = next() * TAU;
    for (let i = 0; i < trunks; i++) {
      const out = turn + (i / trunks) * TAU + (next() - 0.5) * 0.9;
      const into = out + (next() - 0.5) * 0.8;
      channel(
        [Math.cos(out) * rim, Math.sin(out) * rim, 0.3 + next() * 0.8],
        [Math.cos(into) * inner[0], Math.sin(into) * inner[1], 0.25],
        0.13, mix(0.2, 0.42, next()), mix(0.65, 1.15, next()), 4,
      );
    }
    for (let i = 0; i < crawl; i++) {
      const start = next() * TAU;
      const end = start + mix(0.25, 0.6, next()) * (next() < 0.5 ? -1 : 1);
      const radius = rim * mix(0.45, 1, next());
      channel(
        [Math.cos(start) * radius, Math.sin(start) * radius, 0.2],
        [Math.cos(end) * radius * mix(0.9, 1.1, next()), Math.sin(end) * radius * mix(0.9, 1.1, next()), 0.2],
        0.2, 0.13, 0.55, 1,
      );
    }
    geometry.setDrawRange(0, used * (POINTS - 1) * 6);
    position.needsUpdate = true;
    uv.needsUpdate = true;
  };
  return { mesh, material, strike };
}

/** A stroke, the dark gap, then weaker return strokes down the same path. */
export function strokeLight(since: number, seed: number) {
  if (since < 0) return 0;
  const hit = (at: number, size: number, fall: number) => (since < at ? 0 : size * Math.exp(-(since - at) / fall));
  return hit(0, 1.25, 0.045) + hit(0.075 + 0.03 * rand(seed), 0.85, 0.04) + hit(0.16 + 0.05 * rand(seed + 5), 0.6, 0.05);
}
