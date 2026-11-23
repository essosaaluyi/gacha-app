import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

/**
 * The four cabinet spotlight arms (docs/spotlight-arm-3d-spec.md), drawn with three.js over the
 * battle screen.
 *
 * The GLB holds the four fixtures exactly where the Blender preview placed and audited them, and
 * their 1.5 s emerge as one scene animation. Its units are stage pixels / 1000 on the 1920 x 1080
 * cabinet stage, x right and y up (a stage pixel (x, y) is (x / 1000, -y / 1000)), so an
 * orthographic camera framed on the region the canvas covers puts every arm on its stage pixel.
 *
 * The canvas covers only the screen's picture: whatever of an arm lies outside it is behind the
 * frame and the HUD, which is how the arms come out of nowhere.
 *
 * Light is added, not painted: the beams write colour with zero alpha into a premultiplied canvas,
 * so the page composites them additively over whatever is behind.
 */
export const SPOTLIGHT_ARMS_URL = "/models/spotlight-arm/spotlight-arms-emerge.v1.glb";

export type ArmLampColour = "white" | "gold" | "green" | "blue" | "red" | "violet" | "rainbow";

export type ArmsState = {
  /** The machines are out (or coming out). */
  out: boolean;
  /** The lamps' colour, or null while the machines stand dark. */
  colour: ArmLampColour | null;
};

export type SpotlightArms = {
  setState(state: ArmsState): void;
  /** The region the canvas covers, in stage pixels. */
  setRegion(region: { x: number; y: number; w: number; h: number }, screenScale: number): void;
  dispose(): void;
};

const HEX: Record<Exclude<ArmLampColour, "rainbow">, string> = {
  white: "#ffffff",
  gold: "#ffc53a",
  green: "#3fe07c",
  blue: "#3f9bff",
  red: "#ff3a2a",
  violet: "#b266ff",
};

const CORNERS = ["TL", "TR", "BL", "BR"] as const;
/** The preview's head-local beam (Blender units, scaled with the fixture by SCALE = 0.42). */
const SCALE = 0.42;
// Owner 2026-11-23: 1.5x the preview's reach (the cone keeps its angle), twice its strength.
const BEAM = { start: 0.058, length: 0.45 / SCALE, r0: 0.014, r1: 0.09 / SCALE };
const LED_INTENSITY = 14;
const BEAM_STRENGTH = 1.8;
/** The lamps come on with a stutter: [seconds from switch-on, level]. */
const FLICKER: [number, number][] = [[0, 1], [0.03, 0.1], [0.07, 1], [0.1, 0.25], [0.14, 1]];
const RETRACT_SPEED = 2.5;
const RAINBOW_PERIOD = 1.1;

function beamMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uColour: { value: new THREE.Color(1, 1, 1) }, uStrength: { value: 0 } },
    vertexShader: /* glsl */ `
      varying float vAlong;
      varying vec3 vNormal;
      void main() {
        vAlong = uv.y;                                   // 0 at the lens, 1 at the far end
        vNormal = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColour;
      uniform float uStrength;
      varying float vAlong;
      varying vec3 vNormal;
      void main() {
        float fall = pow(1.0 - vAlong, 2.2);
        float facing = abs(normalize(vNormal).z);        // orthographic: the view runs along z
        float shape = fall * pow(facing, 1.6);
        gl_FragColor = vec4(uColour * shape * uStrength, 0.0);
      }`,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneFactor,
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneFactor,
    toneMapped: false,
  });
}

function beamGeometry() {
  // Cylinder along +Y, turned onto +Z: the head's lens looks down glTF +Z (Blender -Y).
  // Its uv.y already runs 0 at -Y (the lens end, radius r0) to 1 at +Y (the far end).
  const g = new THREE.CylinderGeometry(BEAM.r1, BEAM.r0, BEAM.length, 24, 1, true);
  g.rotateX(Math.PI / 2);
  g.translate(0, 0, BEAM.start + BEAM.length / 2);
  return g;
}

export function createSpotlightArms(canvas: HTMLCanvasElement, onReady?: () => void): SpotlightArms {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, premultipliedAlpha: true });
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = envRT.texture;
  scene.environmentIntensity = 0.7;
  const key = new THREE.DirectionalLight(0xffffff, 1.6);
  key.position.set(-0.4, 1, 1.2);
  scene.add(key, new THREE.AmbientLight(0xffffff, 0.15));

  const camera = new THREE.OrthographicCamera(0, 1.92, 0, -1.08, 0.1, 40);
  camera.position.set(0, 0, 10);

  const leds: THREE.MeshStandardMaterial[] = [];
  const beams: THREE.ShaderMaterial[] = [];
  const owned: { dispose(): void }[] = [pmrem, envRT];
  let mixer: THREE.AnimationMixer | null = null;
  let action: THREE.AnimationAction | null = null;
  let loaded = false;
  let disposed = false;

  // What is wanted, and what is under way.
  let state: ArmsState = { out: false, colour: null };
  let phase: "away" | "emerging" | "out" | "retracting" = "away";
  let litAt = -Infinity;
  let lit: ArmLampColour | null = null;
  let frame = 0;
  let last = 0;

  new GLTFLoader().load(SPOTLIGHT_ARMS_URL, (gltf) => {
    if (disposed) return;
    scene.add(gltf.scene);
    gltf.scene.traverse((node) => {
      const mesh = node as THREE.Mesh;
      if (!mesh.isMesh) return;
      owned.push(mesh.geometry);
      const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      materials.forEach((m) => {
        owned.push(m);
        const mat = m as THREE.MeshPhysicalMaterial;
        if (/_LED/.test(mat.name)) {
          mat.emissive = new THREE.Color(0, 0, 0);
          mat.emissiveIntensity = LED_INTENSITY;
          if (!leds.includes(mat)) leds.push(mat);
        }
        if (/Glass/.test(mat.name)) {
          // Refraction costs a second pass for a lens a few pixels wide.
          mat.transmission = 0;
          mat.transparent = true;
          mat.opacity = 0.25;
          mat.depthWrite = false;
        }
      });
    });
    const geometry = beamGeometry();
    owned.push(geometry);
    for (const corner of CORNERS) {
      const head = gltf.scene.getObjectByName(`${corner}_SA_Head`);
      if (!head) continue;
      const material = beamMaterial();
      owned.push(material);
      beams.push(material);
      const beam = new THREE.Mesh(geometry, material);
      beam.renderOrder = 10;
      head.add(beam);
    }
    mixer = new THREE.AnimationMixer(gltf.scene);
    const clip = new THREE.AnimationClip("emerge", -1, gltf.animations.flatMap((a) => a.tracks));
    action = mixer.clipAction(clip);
    action.setLoop(THREE.LoopOnce, 1);
    action.clampWhenFinished = true;
    action.play();
    action.paused = true;
    action.time = 0;
    mixer.update(0);
    loaded = true;
    onReady?.();
    apply();
  });

  function level(now: number) {
    if (!lit) return 0;
    const t = (now - litAt) / 1000;
    let k = 0;
    for (const [at, value] of FLICKER) if (t >= at) k = value;
    return k;
  }

  function paintLamps(now: number) {
    const k = level(now);
    const colour = new THREE.Color();
    if (lit === "rainbow") colour.setHSL(((now / 1000) / RAINBOW_PERIOD) % 1, 1, 0.55);
    else colour.set(HEX[lit ?? "white"]);
    leds.forEach((m) => m.emissive.copy(colour).multiplyScalar(k));
    beams.forEach((m) => {
      m.uniforms.uColour.value.copy(colour);
      m.uniforms.uStrength.value = BEAM_STRENGTH * k;
    });
  }

  function busy(now: number) {
    return phase === "emerging" || phase === "retracting" || lit === "rainbow" ||
      (lit !== null && (now - litAt) / 1000 < FLICKER[FLICKER.length - 1][0] + 0.05);
  }

  function tick() {
    frame = 0;
    if (disposed || !loaded || !mixer || !action) return;
    const now = performance.now();
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    mixer.update(dt);
    const end = action.getClip().duration;
    if (phase === "emerging" && action.time >= end - 1e-3) phase = "out";
    if (phase === "retracting" && action.time <= 1e-3) {
      phase = "away";
      canvas.style.visibility = "hidden";
    }
    paintLamps(now);
    renderer.render(scene, camera);
    if (busy(now)) frame = requestAnimationFrame(tick);
  }

  function kick() {
    if (frame || disposed) return;
    last = performance.now();
    frame = requestAnimationFrame(tick);
  }

  /** Bring what is shown in line with what is wanted. */
  function apply() {
    if (!loaded || !action) return;
    const now = performance.now();
    if (state.out && (phase === "away" || phase === "retracting")) {
      if (phase === "away") action.time = 0;
      action.timeScale = 1;
      action.paused = false;
      phase = "emerging";
      canvas.style.visibility = "visible";
    } else if (!state.out && (phase === "emerging" || phase === "out")) {
      action.timeScale = -RETRACT_SPEED;
      action.paused = false;
      phase = "retracting";
    }
    const colour = state.out ? state.colour : null;
    if (colour !== lit) {
      // Switching on (or to another colour) stutters; switching off is instant.
      if (colour && !lit) litAt = now;
      if (colour && lit && colour !== lit) litAt = now - 70;
      lit = colour;
    }
    kick();
  }

  return {
    setState(next) {
      state = next;
      apply();
    },
    setRegion({ x, y, w, h }, screenScale) {
      camera.left = x / 1000;
      camera.right = (x + w) / 1000;
      camera.top = -y / 1000;
      camera.bottom = -(y + h) / 1000;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(Math.min(2, Math.max(0.5, screenScale * (window.devicePixelRatio || 1))));
      renderer.setSize(w, h, false);
      kick();
    },
    dispose() {
      disposed = true;
      if (frame) cancelAnimationFrame(frame);
      mixer?.stopAllAction();
      owned.forEach((o) => o.dispose());
      renderer.dispose();
    },
  };
}
