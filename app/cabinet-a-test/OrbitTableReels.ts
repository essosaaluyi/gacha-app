// Mechanical reels and glass from the V6 ORBIT prototype. The reel strip is
// decorative. Only the battle's reveal event determines the visible face.
import * as T from 'three';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { orbitCenters as centers, orbitGlass, type OrbitFrame } from "@/lib/battle-pixi/presentation/orbitTable";
import { patchConfig } from "@/lib/game-config/patchConfig";
import poses from "./OrbitTablePoses.json";
import { paintDrawMeter } from "./orbitMeter";
type Ctx = CanvasRenderingContext2D;
type Point = [
  number,
  number
];
export type OrbitPose = {
  pose: number;
  returning: boolean;
  flash: OrbitFrame["flash"];
  hover: number;
  spinning: boolean;
  tension: number;
  lanes: {
    phase: number;
    goal: number | null;
    locked: boolean;
    feed: number;
    frame: number;
    face: number;
    flash: number;
    glow: number;
    stream: number;
    queued: boolean;
  }[];
};
export type Reels = {
  render: (state: OrbitPose) => HTMLCanvasElement;
  dispose: () => void;
};
export const sat = (x: number) => Math.max(0, Math.min(1, x));
const tau = Math.PI * 2, R = 1.26;
const color = ['#ff5240', '#5399ff', '#ffcf42', '#51eeff', '#ffaa4b', '#c28aff', '#bcc4d4'];
const gold = '#ffd784';
let m: number[];

function xy(x: number, y: number, z = 0): Point {
  return projectOrbitPoint(m, x, y, z);
}

export function projectOrbitPoint(m: number[], x: number, y: number, z = 0): Point {
  const d = -m[14] - y * m[6] - z * m[10], k = 3600 / d;
  return [576 + (x + m[12]) * k, -168 - (y * m[5] + z * m[9] + m[13]) * k];
}

function shape(x1: number, y1: number, x2: number, y2: number, z = 0, r = .025) {
  const p = new Path2D();
  const a = xy(x1, y1, z), b = xy(x1, y2, z), c = xy(x2, y2, z), d = xy(x2, y1, z);
  const rad = 150 * r;
  p.moveTo((a[0] + d[0]) * .5, (a[1] + d[1]) * .5);
  p.arcTo(...a, ...b, rad);
  p.arcTo(...b, ...c, rad);
  p.arcTo(...c, ...d, rad);
  p.arcTo(...d, ...a, rad);
  p.closePath();
  return p;
}

function gradient(ctx: Ctx, x0: number, y0: number, x1: number, y1: number, stops: [
  number,
  string
][]) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  for (const [p, c] of stops)
    g.addColorStop(p, c);
  return g;
}

function halo(c: Ctx, x: number, y: number, r: number, color: string, intensity = 1, ratio = 1) {
  if (intensity <= 0)
    return;
  c.save();
  c.globalAlpha *= sat(intensity);
  c.translate(x, y);
  c.scale(1, ratio);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, r);
  g.addColorStop(0, color);
  g.addColorStop(.35, color + '60');
  g.addColorStop(1, color + '00');
  c.fillStyle = g;
  c.fillRect(-r, -r, 2 * r, 2 * r);
  c.restore();
}
const steel = (c: number, rough = .3, metal = .86) => new T.MeshStandardMaterial({ color: c, roughness: rough, metalness: metal });
const add = <O extends T.Object3D>(obj: O, parent: T.Object3D, x = 0, y = 0, z = 0) => { parent.add(obj); obj.position.set(x, y, z); return obj; };
const mesh = <M extends T.Material>(parent: T.Object3D, geo: T.BufferGeometry, mat: M, ...p: number[]) => add(new T.Mesh(geo, mat), parent, ...p);
const tube = (parent: T.Object3D, x: number, y: number, z: number, r: number, w: number, mat: T.Material, n = 64) => mesh(parent, new T.CylinderGeometry(r, r, w, n).rotateZ(Math.PI / 2), mat, x, y, z);

function teeth(parent: T.Object3D, x: number, y: number, z: number, r: number, w: number, n: number, mat: T.Material, thickness: number) {
  const pieces = [];
  for (let j = 0; j < n; j++) {
    const geo = new T.BoxGeometry(w, r * tau / n * .52, thickness);
    geo.translate(0, 0, r).rotateX(j * tau / n);
    pieces.push(geo);
  }
  const o = mesh(parent, mergeGeometries(pieces), mat, x, y, z);
  pieces.forEach(g => g.dispose());
  return o;
}

function band(width: number, r: number, a: number, b: number) {
  const geo = new T.PlaneGeometry(width, 1, 1, 48);
  const v = geo.attributes.position;
  for (let i = 0; i < v.count; i++) {
    const theta = a + (b - a) * geo.attributes.uv.getY(i);
    v.setXYZ(i, v.getX(i), r * Math.sin(theta), r * Math.cos(theta));
  }
  geo.computeVertexNormals();
  return geo;
}

function cable(parent: T.Object3D, points: number[][], r: number, c: number) {
  const curve = new T.CatmullRomCurve3(points.map(p => new T.Vector3(...p)));
  mesh(parent, new T.TubeGeometry(curve, 20, r, 8, false), steel(c, .32, .33));
}
// V6 mechanical assembly, scoped to a single table mount.

export function createReels(images: HTMLImageElement[], invalidate: () => void): Reels {
  const canvas = document.createElement('canvas');
  canvas.width = 1728;
  canvas.height = 558;
  if (!canvas.getContext('webgl2', { alpha: false, antialias: true }))
    return backup(images);
  const renderer = new T.WebGLRenderer({ canvas, alpha: false, antialias: true });
  const chrome = steel(0xc5d3df, .19), graphite = steel(0x313d49, .4, .62), alloy = steel(0x7f8995, .25), brass = steel(0xf4bc63, .23), resin = steel(0x141b20, .52, .28);
  function rig(parent: T.Object3D, i: number, maps: T.Texture[]) {
    const x = centers[i];
    const group = add(new T.Group(), parent, x, .52, -R - .098);
    const sector = tau / 6;
    const lamp = new T.MeshBasicMaterial({ color: 0x64cfff });
    tube(group, 0, 0, 0, R - .016, 1.2, graphite, 144);
    const frames: T.Mesh<T.BufferGeometry, T.MeshBasicMaterial>[] = [], art = band(1.067, R, -sector * .47, sector * .47);
    const plate = band(1.105, R - .008, -sector * .485, sector * .485);
    for (let j = 0; j < 6; j++) {
      const mount = add(new T.Group(), group);
      mount.rotation.x = -j * sector;
      mesh(mount, plate, resin);
      frames.push(mesh(mount, art, new T.MeshBasicMaterial({ map: maps[j] })));
    }
    for (const sign of [-1, 1]) {
      for (const [a, r, w, mat] of [[.556, R, .03, chrome], [.575, R + .009, .013, brass], [.608, R - .013, .053, graphite], [.65, R + .011, .038, alloy], [.681, R - .007, .021, brass], [.714, R - .081, .054, graphite], [.761, R - .18, .024, chrome]] as const) {
        tube(group, a * sign, 0, 0, r, w, mat, 112);
      }
      teeth(group, .606 * sign, 0, 0, R + .002, .035, 96, chrome, .012);
      teeth(group, .714 * sign, 0, 0, R - .043, .065, 72, brass, .076);
      teeth(group, .659 * sign, 0, 0, R + .018, .009, 24, lamp, .014);
    }
    return { group, frames, lamp };
  }
  function drive(parent: T.Object3D, x: number) {
    const rotor = add(new T.Group(), parent, x, .22, -.417);
    tube(rotor, 0, 0, 0, .293, .247, alloy);
    tube(rotor, 0, 0, 0, .297, .088, graphite);
    teeth(rotor, 0, 0, 0, .294, .074, 28, chrome, .012);
    for (const s of [-1, 1]) {
      teeth(rotor, s * .088, 0, 0, .306, .055, 22, brass, .042);
      tube(rotor, s * .14, 0, 0, .251, .024, chrome);
      tube(parent, x + s * .186, .22, -.417, .115, .07, graphite);
      cable(parent, [[x + s * .14, -1, -.32], [x + s * .11, -.56, -.21], [x + s * .154, -.27, -.35], [x + s * .145, -.17, -.59]], .027, s === 1 ? 0x9a3317 : 0x224881);
    }
    const lower = add(new T.Group(), parent, x, -.345, -.358);
    tube(lower, 0, 0, 0, .232, .281, graphite);
    teeth(lower, 0, 0, 0, .244, .202, 19, alloy, .037);
    tube(lower, 0, 0, 0, .253, .069, brass);
    tube(lower, 0, 0, 0, .255, .022, resin);
    return { rotor, lower };
  }
  renderer.setSize(1728, 558, false);
  const scene = new T.Scene();
  scene.background = new T.Color(0x05080e);
  let disposed = false;
  let cached: HTMLCanvasElement | null = null;
  new HDRLoader().load('/images/cabinet-a/cabinet-a-draw-env.v9.hdr', env => {
    if (disposed) {
      env.dispose();
      return;
    }
    env.mapping = T.EquirectangularReflectionMapping;
    scene.environment = env;
    scene.environmentIntensity = .75;
    cached = null;
    invalidate();
  }, undefined, () => { });
  const camera = new T.PerspectiveCamera(2 * Math.atan(540 / 3600) * 180 / Math.PI, 1920 / 1080, 12, 36);
  camera.setViewOffset(1920, 1080, 384, 708, 1152, 372);
  const deck = add(new T.Group(), scene);
  deck.matrixAutoUpdate = false;
  const maps = images.map(image => {
    const tex = new T.Texture(image);
    tex.colorSpace = T.SRGBColorSpace;
    tex.anisotropy = 4;
    tex.needsUpdate = true;
    return tex;
  });
  mesh(deck, new T.BoxGeometry(6, 4, .05), resin, 0, 1, -.89);
  const wheels = centers.map((x, i) => rig(deck, i, maps));
  const drives = [drive(deck, -.955), drive(deck, .955)];
  const key = add(new T.DirectionalLight(0xfff2d5, 1.8), scene, -5, 4, 4);
  key.target = deck;
  const fill = add(new T.DirectionalLight(0xc5e5ff, 1.8), scene, 4, -4, -24);
  fill.target = deck;
  add(new T.HemisphereLight(0xfaffff, 0x94bdff, .28), scene);
  function render(state: OrbitPose) {
    const parked = !state.spinning && (state.pose === 0 || state.pose === poses.length - 1);
    const key = parked ? [state.pose, ...state.lanes.map(l => l.phase)].join() : "";
    if (parked && cached && cached.dataset.pose === key)
      return cached;
    deck.matrix.fromArray(m);
    deck.matrixWorldNeedsUpdate = true;
    wheels.forEach(({ group, frames, lamp }, i) => {
      const l = state.lanes[i];
      group.rotation.x = l.phase * tau / 6 + .327;
      lamp.color.set(l.locked ? gold : '#77edff');
      frames.forEach((o, j) => {
        const hidden = l.goal !== null && l.goal % 6 === j;
        o.material.map = maps[hidden ? 6 : [0, 5, 3, 2, 1, 4][j]];
        o.material.color.setScalar(hidden ? 1.55 - 1.38 * l.feed / 12 : 1.1);
      });
    });
    drives.forEach(({ rotor, lower }, i) => {
      rotor.rotation.x = -state.lanes[i].phase * tau / 6 * 3.4;
      lower.rotation.x = state.lanes[i + 1].phase * tau / 6 * 4;
    });
    renderer.render(scene, camera);
    if (parked) {
      cached = document.createElement('canvas');
      cached.width = canvas.width;
      cached.height = canvas.height;
      cached.getContext('2d')!.drawImage(canvas, 0, 0);
      cached.dataset.pose = key;
    }
    else
      cached = null;
    return canvas;
  }
  return { render, dispose() {
      disposed = true;
      scene.traverse(node => {
        if (node instanceof T.Mesh) {
          node.geometry.dispose();
          node.material.dispose();
        }
      });
      for (const map of maps)
        map.dispose();
      scene.environment?.dispose();
      renderer.dispose();
    } };
}

export function backup(images: HTMLImageElement[]): Reels {
  const c = document.createElement('canvas');
  c.width = 1152;
  c.height = 372;
  const g = c.getContext('2d')!;
  return { dispose() { }, render(S) {
      g.fillStyle = '#061018';
      g.fillRect(0, 0, 1152, 372);
      S.lanes.forEach((l, i) => {
        const [x, y] = xy(centers[i], 0);
        for (let k = -1; k <= 1; k++) {
          const j = Math.round(l.phase) + k, idx = (j % 6 + 6) % 6;
          g.drawImage(images[l.goal === j ? 6 : [0, 5, 3, 2, 1, 4][idx]], x - 88, y - 85 + (l.phase - j) * 176, 176, 170);
        }
      });
      return c;
    } };
}

export function glaze(g: Ctx, S: OrbitPose, reels: Reels) {
  m = poses[S.pose].matrix;
  const tint = '#78ecff';
  const top = xy(0, .95)[1], bottom = xy(0, -.95)[1];
  const outline = shape(-orbitGlass.x, -orbitGlass.y, orbitGlass.x, orbitGlass.y, 0, .075);
  g.setTransform(1.5, 0, 0, 1.5, 0, 0);
  g.clearRect(0, 0, 1152, 372);
  g.save();
  g.strokeStyle = '#091016';
  g.lineWidth = 9;
  g.stroke(outline);
  g.strokeStyle = gradient(g, 0, top, 0, bottom, [[0, '#555e6d'], [.13, '#bdc7ce'], [.32, '#5d7588'], [.7, '#f9fbff'], [.94, '#35464f'], [1, '#b3d6dd']]);
  g.lineWidth = 5;
  g.stroke(outline);
  g.clip(outline);
  const img = reels.render(S);
  g.drawImage(img, 0, 0, 1152, 372);
  g.fillStyle = gradient(g, 0, top, 0, bottom, [[0, '#01070aff'], [.1, '#06121bc2'], [.24, '#07152342'], [.45, '#00324200'], [.75, '#00101e1a'], [.94, '#031118ad'], [1, '#03090df2']]);
  g.fillRect(0, 0, 1152, 372);
  for (const x of [-.955, .955]) {
    const [a, b] = xy(x, .94), [d, e] = xy(x, -.94);
    const cx = (a + d) * .5;
    g.save();
    g.clip(shape(x - .393, -1, x + .393, 1));
    g.fillStyle = gradient(g, cx - 62, 0, cx + 62, 0, [[0, '#03061000'], [.17, '#0309107d'], [.28, '#040812ad'], [.45, '#050b163a'], [.64, '#02040b27'], [.74, '#060b12a4'], [.9, '#00132181'], [1, '#07142500']]);
    g.fillRect(cx - 80, b, 160, e - b);
    g.fillStyle = gradient(g, 0, b, 0, e, [[0, '#02050bf2'], [.32, '#03060aac'], [.54, '#070b1620'], [1, '#04081660']]);
    g.fillRect(cx - 80, b, 160, e - b);
    for (const side of [-1, 1]) {
      const sx = x + side * .106;
      const [px, py] = xy(sx, .677);
      g.save();
      g.translate(px, py);
      g.scale(1, .72);
      g.fillStyle = '#04060b';
      g.beginPath();
      g.arc(0, 0, 7, 0, tau);
      g.fill();
      g.fillStyle = gradient(g, -5, -5, 5, 6, [[0, '#ffffff'], [.47, '#717c87'], [.88, '#34383d'], [1, '#e3e7e9']]);
      g.beginPath();
      g.arc(0, 0, 5.6, 0, tau);
      g.fill();
      g.rotate(x + side);
      g.fillStyle = '#010710';
      g.fillRect(-4, -1, 8, 2);
      g.restore();
    }
    g.restore();
  }
  const cut: Path2D[] = [];
  S.lanes.forEach((l, i) => {
    const x = centers[i];
    const flip = l.frame > 0;
    const amount = l.feed / 12;
    const [cx, cy] = xy(x, 0);
    const col = l.locked ? gold : tint;
    for (const side of [-1, 1]) {
      const xx = x + side * .645;
      const [a, b] = xy(xx, .94), [d, e] = xy(xx, -.94);
      g.save();
      g.beginPath();
      g.moveTo(a, b);
      g.lineTo(d, e);
      g.lineWidth = 1.65;
      g.strokeStyle = col + 'ac';
      g.shadowBlur = 10;
      g.shadowColor = col;
      g.stroke();
      g.restore();
      const [tx, ty] = xy(x + side * .602, .005);
      g.save();
      g.translate(tx, ty);
      g.scale(side, 1);
      g.fillStyle = '#0b131c';
      g.beginPath();
      g.moveTo(11, -15);
      g.lineTo(-10, 0);
      g.lineTo(11, 15);
      g.fill();
      g.fillStyle = col;
      g.shadowColor = col;
      g.shadowBlur = 10;
      g.beginPath();
      g.moveTo(9, -10);
      g.lineTo(-5, 0);
      g.lineTo(9, 10);
      g.fill();
      g.restore();
    }
    if (l.locked)
      halo(g, cx, cy, 114, gold, .038 + l.flash * .56, .54);
    if (l.flash > 0)
      halo(g, cx, cy, 124, '#fff3ba', l.flash, .063);
    if (amount > .07) {
      const z = .8 * (.12 - .01 * amount - .051 * sat((amount - .84) / .16));
      const edge = .8 * (2.317 * (1 - amount) - 1.022);
      const mask = shape(x - .545, edge, x + .545, 1.043, z, .035);
      g.save();
      g.shadowBlur = 16;
      g.shadowColor = 'black';
      g.shadowOffsetY = 8;
      g.fillStyle = '#000';
      g.fill(mask);
      g.restore();
      cut.push(mask);
    }
    if (flip) {
      cut.push(shape(x - .648, -.937, x + .648, .937, .012, .1));
    }
  });
  // Neutral laminated top. Broad softbox reflection and the brighter polished front bevel.
  const offset = top * 1.65 - 82;
  g.globalCompositeOperation = 'screen';
  g.fillStyle = gradient(g, 65 + offset, top, 1035 + offset, top + 404, [
    [0, '#b5dff85a'], [.083, '#d2f6ff15'], [.086, '#e4faff36'], [.094, '#daffff40'], [.096, '#b9e5ff08'],
    [.24, '#b9e7ff06'], [.46, '#bcdefa12'], [.464, '#e1fbff45'], [.54, '#c7eefa09'], [.59, '#b9dffa14'],
    [.71, '#e2fcff06'], [.81, '#bce7fb0b'], [.83, '#dbf3ff32'], [.9, '#e6f8ff07'], [1, '#99c7d827']
  ]);
  g.fillRect(0, 0, 1152, 372);
  g.strokeStyle = '#91bccd62';
  g.lineWidth = 9;
  g.stroke(outline);
  g.strokeStyle = '#e2faffbf';
  g.lineWidth = 2;
  g.stroke(outline);
  g.fillStyle = gradient(g, 0, bottom - 9, 0, bottom, [[0, '#96ecfc00'], [.72, '#bdffff60'], [1, '#ffffffb5']]);
  g.fillRect(0, bottom - 9, 1152, 10);
  g.restore();
  g.save();
  g.globalCompositeOperation = 'destination-out';
  g.fillStyle = '#000';
  for (const p of cut)
    g.fill(p);
  g.restore();
}

// One track in each narrow outer gap and six between carriers. Each track
// keeps its own clearance even through the two bends by the reel drive.
const glassTracks = [-orbitGlass.x, ...centers.map(x => x + .68)].flatMap((left, i) => {
  const right = i === centers.length ? orbitGlass.x : centers[i] - .68;
  const count = i === 0 || i === centers.length ? 1 : 6;
  const pitch = (right - left) / count;
  return Array.from({ length: count }, (_, j) => ({
    x: left + pitch * (j + .5),
    bend: count === 1 ? 0 : (i === 1 ? 1 : -1) * pitch * .34,
    fromTop: (i + j) % 2 === 0,
  }));
});

// The deal supplies the colours and timing. Route successive pulses down
// the same tracks in separate waves, instead of cutting lines at the cards.
function traceGlass(g: Ctx, flash: NonNullable<OrbitPose["flash"]>) {
  const { x, y } = orbitGlass;
  const cfg = patchConfig.reelMechanics.flash.trace;
  g.save();
  g.clip(shape(-x, -y, x, y, 0, .075));
  const gaps = new Path2D();
  let left = -x;
  for (const center of centers) {
    gaps.addPath(shape(left, -y, center - .68, y));
    left = center + .68;
  }
  gaps.addPath(shape(left, -y, x, y));
  g.clip(gaps);
  g.globalCompositeOperation = "lighter";
  const waves = Math.ceil(flash.traces.length / glassTracks.length);
  g.lineCap = "round";
  g.lineJoin = "round";
  for (const [i, trace] of flash.traces.entries()) {
    const track = glassTracks[i % glassTracks.length];
    const wave = Math.floor(i / glassTracks.length);
    const head = (flash.progress * waves - wave - trace.delay * .6) / (.5 + trace.duration * .34);
    if (head <= 0 || head >= 1 + cfg.tailFraction) continue;
    const turn = .45 + trace.points[0].v * .18;
    const dx = track.bend;
    const points = [
      xy(track.x, y), xy(track.x, turn), xy(track.x + dx, turn - .05),
      xy(track.x + dx, -turn + .05), xy(track.x, -turn), xy(track.x, -y),
    ];
    if (!track.fromTop) points.reverse();
    const path = new Path2D();
    path.moveTo(...points[0]);
    let length = 0;
    for (let i = 1; i < points.length; i++) {
      path.lineTo(...points[i]);
      length += Math.hypot(points[i][0] - points[i-1][0], points[i][1] - points[i-1][1]);
    }
    if (!length) continue;
    const tail = Math.max(0, head - cfg.tailFraction);
    g.setLineDash([(Math.min(1, head) - tail) * length, length]);
    g.lineDashOffset = -tail * length;
    const alpha = sat(flash.intensity * (1 - Math.max(0, head - 1) / cfg.tailFraction));
    const width = trace.widthPx * 3.4;
    g.strokeStyle = "#" + trace.color.toString(16).padStart(6, "0");
    g.globalAlpha = alpha * cfg.glowAlpha;
    g.lineWidth = width * cfg.glowWidth;
    g.stroke(path);
    g.globalAlpha = alpha * .78;
    g.lineWidth = width * 2.4;
    g.stroke(path);
    g.globalAlpha = alpha;
    g.lineWidth = width;
    g.strokeStyle = "#fff";
    g.stroke(path);
  }
  g.restore();
}

export function illuminate(light: Ctx, meter: Ctx, S: OrbitPose, t: number) {
  m = poses[S.pose].matrix;
  const height = poses[S.pose].rear;
  light.clearRect(0, 0, 1152, 372);
  if (S.flash && !S.returning && !S.lanes.some(l => l.frame > 0 && l.frame < 78))
    traceGlass(light, S.flash);
  light.save();
  light.translate(-384, -708);
  S.lanes.forEach((l, i) => {
    const [a, b] = xy(centers[i], 0);
    const cx = a + 384, cy = b + 708;
    if (l.glow > 0)
      halo(light, cx, height, 119, gold, .84 * l.glow, .18);
    if (l.stream > 0 && l.stream < 1) {
      const y = cy + (height - cy) * l.stream;
      halo(light, cx, y, 52, gold, .8, .52);
      halo(light, cx, y, 11, '#fffad8', 1, 2.7);
    }
    if (!S.returning && l.feed === 12 && !l.frame) {
      const beam = xy(centers[i], -.86);
      const intensity = l.queued || S.hover === i ? 1 : .55 + .25 * Math.sin(t * 4 + i * .43);
      halo(light, beam[0] + 384, beam[1] + 708, 106, l.queued ? gold : '#86efff', intensity, .059);
      if (S.hover === i || l.queued) {
        light.save();
        light.translate(384, 708);
        light.shadowColor = gold;
        light.shadowBlur = 10;
        light.strokeStyle = gold;
        light.lineWidth = 2.7;
        light.stroke(shape(centers[i] - .565, -.848, centers[i] + .565, .845, .04, .065));
        light.restore();
      }
    }
    if (l.frame > 0 && l.face >= 0 && l.flash > 0)
      halo(light, cx, cy, 125, color[l.face], .45 * l.flash, .65);
  });
  light.restore();
  meter.clearRect(0, 0, 256, 256);
  if (S.spinning) paintDrawMeter(meter, S.tension);
}
