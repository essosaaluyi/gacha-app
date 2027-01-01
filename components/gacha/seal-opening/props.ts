// The things in the gacha opening: the pack, the gates and the cards.
import * as THREE from "three";
import { CARD_DISPLAY_CORNER_RATIO, getCardDisplayCrop } from "../pack-reveal/cardDisplayCrop";
import { AURA, FLARE, HALO, SEAL, SEAM, SHEEN, glow } from "./shaders";
import { TAU, clamp01, mix, rand } from "./motion";

export type Glow = ReturnType<typeof glow>;

// ---- the pack -------------------------------------------------------------
export const PACK_HEIGHT = 3.9;
export const PACK_WIDTH = (PACK_HEIGHT * 1024) / 1652;
/** Height of the torn mouth above the pack's middle. */
export const MOUTH = PACK_HEIGHT * 0.405;
const COLUMNS = 64;

/** Where the foil tears, as a fraction of the height. */
const tearLine = (u: number) => 0.905 + 0.01 * (rand(Math.floor(u * 34)) - 0.5) + 0.012 * Math.sin(u * 9 + 1);

/** A pillow of foil: flat at the crimped edges, full in the middle. */
function foilPoint(u: number, v: number): [number, number, number] {
  const x = u * 2 - 1;
  const inner = clamp01((Math.min(v, 1 - v) - 0.062) / 0.3);
  const bulge = Math.sin(inner * 1.5708);
  const z = 0.34 * Math.pow(Math.max(0, 1 - Math.abs(x) ** 3.2), 0.75) * bulge ** 0.8
    + 0.018 * Math.sin(u * 17 + v * 5) * inner + 0.012 * Math.sin(v * 31 - u * 7) * inner;
  const zigzag = v < 0.001 || v > 0.999 ? 0.022 * ((Math.round(u * COLUMNS) % 2) * 2 - 1) : 0;
  return [x * PACK_WIDTH / 2 * (1 - 0.028 * bulge), (v - 0.5) * PACK_HEIGHT + zigzag, z];
}

function foilSheet(from: (u: number) => number, to: (u: number) => number, rows: number, side: 1 | -1) {
  const geometry = new THREE.PlaneGeometry(1, 1, COLUMNS, rows);
  const position = geometry.attributes.position;
  const uv = geometry.attributes.uv;
  for (let i = 0; i < position.count; i++) {
    const u = uv.getX(i);
    const v = mix(from(u), to(u), uv.getY(i));
    const [x, y, z] = foilPoint(u, v);
    position.setXYZ(i, x, y, z * side + 0.006 * side);
    uv.setXY(i, side > 0 ? u : 1 - u, v);
  }
  geometry.computeVertexNormals();
  return geometry;
}

export type PackTextures = { colour: THREE.Texture; surface: THREE.Texture; relief: THREE.Texture };

export function createPack(textures: PackTextures) {
  const group = new THREE.Group();
  const foil = new THREE.MeshStandardMaterial({
    map: textures.colour, metalnessMap: textures.surface, roughnessMap: textures.surface, metalness: 1, roughness: 1,
    bumpMap: textures.relief, bumpScale: 9, envMapIntensity: 2.6, side: THREE.DoubleSide,
  });
  const bottom = () => 0;
  const top = () => 1;
  group.add(new THREE.Mesh(foilSheet(bottom, tearLine, 48, 1), foil), new THREE.Mesh(foilSheet(bottom, tearLine, 48, -1), foil));
  const strip = new THREE.Group();
  const strips = ([1, -1] as const).map((side) => {
    const mesh = new THREE.Mesh(foilSheet(tearLine, top, 8, side), foil);
    strip.add(mesh);
    return { mesh, flat: Float32Array.from(mesh.geometry.attributes.position.array) };
  });
  group.add(strip);

  const seam = glow(SEAM, { k: { value: 0 }, g: { value: -1 } });
  const seamMesh = new THREE.Mesh(new THREE.PlaneGeometry(PACK_WIDTH, PACK_HEIGHT), seam);
  seamMesh.position.z = 0.43;
  const aura = glow(AURA);
  const auraMesh = new THREE.Mesh(new THREE.PlaneGeometry(17, 17), aura);
  const left = new THREE.PointLight(0xffffff, 0, 30, 1.6);
  const right = new THREE.PointLight(0xffffff, 0, 30, 1.6);
  const key = new THREE.PointLight(0xffffff, 0, 30, 1.6);
  left.position.set(-3.6, 1.5, 2);
  right.position.set(3.6, -0.8, 2);
  group.add(seamMesh, auraMesh, left, right, key);

  let peeled = 0;
  /** Tear the top strip from the left; the loose part curls up and back. */
  const peel = (amount: number) => {
    if (amount === peeled) return;
    peeled = amount;
    const edge = mix(-PACK_WIDTH / 2, PACK_WIDTH / 2, amount);
    const radius = 0.62;
    for (const { mesh, flat } of strips) {
      const position = mesh.geometry.attributes.position;
      for (let i = 0; i < position.count; i++) {
        let x = flat[i * 3];
        let y = flat[i * 3 + 1];
        let z = flat[i * 3 + 2];
        const loose = edge - x;
        if (amount > 0 && loose > 0) {
          const angle = Math.min(loose / radius, 3.6);
          x = edge - Math.sin(angle) * radius * 0.9;
          y += (1 - Math.cos(angle)) * radius * 0.75 + 0.12 * loose;
          z += 0.35 * loose * Math.sin(Math.min(angle, 2));
        }
        position.setXYZ(i, x, y, z);
      }
      position.needsUpdate = true;
      mesh.geometry.computeVertexNormals();
    }
  };
  return { group, strip, seam, aura, auraMesh, left, right, key, peel };
}

// ---- the gates ------------------------------------------------------------
const BLADES = 8;
const OUTER = 5.6;
const polar = (radius: number, angle: number): [number, number] => [Math.cos(angle) * radius, Math.sin(angle) * radius];

function wedge(inner: number, outer: number, gap: number) {
  const width = TAU / BLADES;
  const shape = new THREE.Shape();
  for (let i = 0; i <= 8; i++) {
    const angle = -width / 2 + gap / outer + (width - (2 * gap) / outer) * (i / 8);
    shape[i ? "lineTo" : "moveTo"](...polar(outer, angle));
  }
  const cut = gap / Math.max(inner, 0.2);
  shape.lineTo(...polar(inner, width / 2 - cut));
  shape.lineTo(...polar(inner, -width / 2 + cut));
  shape.closePath();
  return shape;
}

const slab = (shape: THREE.Shape, depth: number, bevel: number) =>
  new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2 });

export type Gate = {
  group: THREE.Group; blades: THREE.Group[]; frame: THREE.Group; hub: THREE.Group;
  seal: Glow; sealMesh: THREE.Mesh; leak: Glow; leakMesh: THREE.Mesh; light: THREE.PointLight;
};

export function createGates(depths: readonly number[]): Gate[] {
  const steel = new THREE.MeshStandardMaterial({ color: 0x6a7686, metalness: 1, roughness: 0.46 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1d2128, metalness: 1, roughness: 0.45 });
  const gold = new THREE.MeshStandardMaterial({ color: 0xd9a24a, metalness: 1, roughness: 0.25 });
  const plate = slab(wedge(1.25, OUTER, 0.07), 0.35, 0.05);
  const panel = slab(wedge(2.1, 4.75, 0.34), 0.12, 0.05);
  const trim = slab(wedge(4.95, 5.35, 0.3), 0.16, 0.04);
  const bolt = new THREE.CylinderGeometry(0.09, 0.09, 0.16, 12).rotateX(Math.PI / 2);
  const rim = new THREE.TorusGeometry(6.3, 0.55, 20, 96);
  const innerRim = new THREE.TorusGeometry(5.75, 0.16, 12, 96);
  const block = new THREE.BoxGeometry(1.5, 0.62, 1.3);
  const disc = new THREE.CylinderGeometry(1.35, 1.5, 0.55, 48).rotateX(Math.PI / 2);
  const discRim = new THREE.TorusGeometry(1.36, 0.12, 12, 64);
  const at = (mesh: THREE.Mesh, x: number, y: number, z: number) => { mesh.position.set(x, y, z); return mesh; };

  return depths.map((depth) => {
    const group = new THREE.Group();
    group.position.z = depth;
    const blades: THREE.Group[] = [];
    for (let i = 0; i < BLADES; i++) {
      const spoke = new THREE.Group();
      const blade = new THREE.Group();
      blade.add(new THREE.Mesh(plate, steel), at(new THREE.Mesh(panel, dark), 0, 0, 0.36), at(new THREE.Mesh(trim, gold), 0, 0, 0.36));
      for (let j = -1; j <= 1; j++) blade.add(at(new THREE.Mesh(bolt, gold), ...polar(5.15, j * 0.2), 0.62));
      spoke.rotation.z = (i * TAU) / BLADES;
      spoke.add(blade);
      group.add(spoke);
      blades.push(blade);
    }
    const frame = new THREE.Group();
    frame.add(new THREE.Mesh(rim, steel), at(new THREE.Mesh(innerRim, gold), 0, 0, 0.5));
    for (let i = 0; i < 16; i++) {
      const angle = (i / 16) * TAU;
      const mesh = at(new THREE.Mesh(block, i % 2 ? dark : gold), ...polar(6.6, angle), 0.1);
      mesh.rotation.z = angle;
      frame.add(mesh);
    }
    const hub = new THREE.Group();
    hub.add(new THREE.Mesh(disc, dark), at(new THREE.Mesh(discRim, gold), 0, 0, 0.3));
    const seal = glow(SEAL, { k: { value: 0 } });
    const sealMesh = at(new THREE.Mesh(new THREE.PlaneGeometry(10.8, 10.8), seal), 0, 0, 0.86);
    const leak = glow(FLARE);
    const leakMesh = at(new THREE.Mesh(new THREE.PlaneGeometry(26, 26), leak), 0, 0, -1.2);
    const light = new THREE.PointLight(0xffffff, 0, 60, 1.4);
    // Above the middle, so its glare does not wash out the pack held there.
    light.position.set(0, 5.2, 4.2);
    group.add(frame, hub, sealMesh, leakMesh, light);
    return { group, blades, frame, hub, seal, sealMesh, leak, leakMesh, light };
  });
}

// ---- the cards ------------------------------------------------------------
export const CARD_WIDTH = 2;
const CARD_HEIGHT = 3;
const CARD_THICKNESS = 0.02;
const CARD_CORNER = CARD_WIDTH * CARD_DISPLAY_CORNER_RATIO;
/** Rim light per rarity, readable while the cards are still face down. */
const RIM: Record<string, { colour: [number, number, number]; strength: number }> = {
  R: { colour: [0.55, 0.72, 1], strength: 0.22 },
  SR: { colour: [0.12, 0.5, 1], strength: 0.55 },
  SSR: { colour: [1, 0.62, 0.12], strength: 0.9 },
  UR: { colour: [1, 0.8, 0.6], strength: 1.15 },
};

function cardShape() {
  const x = CARD_WIDTH / 2;
  const y = CARD_HEIGHT / 2;
  const q = CARD_CORNER;
  const shape = new THREE.Shape();
  shape.moveTo(-x + q, -y);
  shape.absarc(x - q, -y + q, q, -Math.PI / 2, 0);
  shape.absarc(x - q, y - q, q, 0, Math.PI / 2);
  shape.absarc(-x + q, y - q, q, Math.PI / 2, Math.PI);
  shape.absarc(-x + q, -y + q, q, Math.PI, Math.PI * 1.5);
  return shape;
}

function cardFace(crop: { left: number; right: number; top: number; bottom: number } | null) {
  const { left, right, top, bottom } = crop ?? { left: 0, right: 0, top: 0, bottom: 0 };
  const geometry = new THREE.ShapeGeometry(cardShape(), 6);
  const position = geometry.attributes.position;
  const uv = geometry.attributes.uv;
  for (let i = 0; i < position.count; i++) {
    uv.setXY(i, mix(left, 1 - right, position.getX(i) / CARD_WIDTH + 0.5), mix(bottom, 1 - top, position.getY(i) / CARD_HEIGHT + 0.5));
  }
  return geometry;
}

export type DeckCard = { group: THREE.Group; halo: Glow; sheen: Glow; strength: number };

export function createCard(front: THREE.Texture, back: THREE.Texture, image: string, rarity: string): DeckCard {
  const group = new THREE.Group();
  const stock = new THREE.ExtrudeGeometry(cardShape(), { depth: CARD_THICKNESS, bevelEnabled: false }).translate(0, 0, -CARD_THICKNESS / 2);
  const edge = new THREE.Mesh(stock, new THREE.MeshStandardMaterial({ color: 0xd8c08a, metalness: 0.9, roughness: 0.35, envMapIntensity: 3 }));
  const face = new THREE.Mesh(cardFace(getCardDisplayCrop(image)), new THREE.MeshBasicMaterial({ map: front, toneMapped: false }));
  face.position.z = CARD_THICKNESS / 2 + 0.001;
  const reverse = new THREE.Mesh(cardFace(null), new THREE.MeshStandardMaterial({ map: back, metalness: 0.45, roughness: 0.36, envMapIntensity: 3.4 }));
  reverse.rotation.y = Math.PI;
  reverse.position.z = -CARD_THICKNESS / 2 - 0.001;
  const rim = RIM[rarity] ?? RIM.R;
  const halo = glow(HALO, { k: { value: 0 } });
  halo.uniforms.c.value.setRGB(...rim.colour);
  halo.uniforms.r.value = rarity === "UR" ? 1 : 0;
  const sheen = glow(SHEEN, { k: { value: -1 } });
  sheen.side = THREE.FrontSide;
  sheen.uniforms.r.value = rarity === "UR" ? 1 : 0;
  const sheenMesh = new THREE.Mesh(new THREE.PlaneGeometry(CARD_WIDTH * 0.985, CARD_HEIGHT * 0.985), sheen);
  sheenMesh.position.z = CARD_THICKNESS / 2 + 0.004;
  group.add(edge, face, reverse, new THREE.Mesh(new THREE.PlaneGeometry(4, 5), halo), sheenMesh);
  group.visible = false;
  return { group, halo, sheen, strength: rim.strength };
}
