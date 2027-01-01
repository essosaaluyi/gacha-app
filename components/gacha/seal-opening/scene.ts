// "The seals": the chosen pack is pulled away and locked behind three gates,
// every gate that breaks may raise the colour, the pack comes back, tears open,
// and the cards end up in the player's hands without a cut.
import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { currentPlayerCardImage, resolvePlayerCardBack } from "@/lib/cards/cardAssets";
import type { OpeningPlan, SealColour } from "@/lib/gacha/openingPlan";
import type { RevealCard } from "../pack-reveal/types";
import { BEAM, CONE, FINISH, FLARE, POOL, SPARK, TUNNEL, glow } from "./shaders";
import { SHATTER_ENDS, createShatter, loadShatter } from "./shatter";
import { createLightning, strokeLight } from "./lightning";
import { TAU, clamp01, inCubic, mix, outCubic, outQuint, pulse, rand, smooth, span } from "./motion";
import { MOUTH, PACK_WIDTH, createCard, createGates, createPack } from "./props";
import { BURST, CHARGE, CLOSE, CONTACT, LAST_TURN, LAST_WAIT, LIVE, OPEN, SLIDE, SPOTS, gateBlows, momentAt, openStartsAt, FREEZE_LEAD } from "./timing";

export type OpeningPhase = "gates" | "opening" | "ready" | "sliding";
export type OpeningCue = "land" | "tear";
export type SealScene = {
  tilt: (x: number, y: number) => void;
  advance: () => void;
  skip: () => void;
  thaw: () => void;
  dispose: () => void;
};
export type SealSceneOptions = {
  cards: readonly RevealCard[];
  plan: OpeningPlan;
  /** Start with the cards already dealt, without the flashes. */
  reduced: boolean;
  signal: AbortSignal;
  onPhase: (phase: OpeningPhase, index: number) => void;
  onCue: (cue: OpeningCue) => void;
  /** Called every frame of the gates: where the film's sound is, if it is playing. */
  soundTime: (play: number) => number | null;
  /** The freeze cuts in; the scene waits until thaw(). */
  onFreeze: () => void;
  onFail: () => void;
};

const PACK_ART = "/images/gacha-opening/pack-universal-";
const COLOURS: [number, number, number][] = [[0.05, 0.32, 1], [1.5, 0.92, 0.12], [0.02, 0.95, 0.32], [1, 0.04, 0.05], [1, 0.55, 0.1]];
const PACK_DEPTH = -246;
const GATE_GAP = 50;
/** How far in front of a gate the camera waits, and in front of the pack. */
const GATE_REST = 6.9;
const PACK_REST = 9.6;
const PACK_OFFSET = 0.55;
/** The dealt cards' plane, and the plane the held card turns in. */
const HAND_DEPTH = PACK_DEPTH + PACK_OFFSET + 0.4;
const HELD_DEPTH = PACK_DEPTH + PACK_OFFSET + 0.6;
const HELD_SCALE = 1.22;
/** The held card sits above the middle, clear of its name and the buttons. */
const HELD_Y = 0.4;
const LINES = 420;
const FLYING_CARDS = 46;
const SPARKS = 520;
const MAX_PIXELS = 1920 * 1080;

export async function createSealScene(host: HTMLElement, options: SealSceneOptions): Promise<SealScene> {
  const { cards, plan, reduced, signal, onPhase, onCue, soundTime, onFreeze, onFail } = options;
  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: "high-performance" });
  renderer.toneMapping = THREE.NeutralToneMapping;
  const canvas = renderer.domElement;
  const world = new THREE.Scene();
  world.background = new THREE.Color(0);
  const camera = new THREE.PerspectiveCamera(50, 1, 0.05, 400);
  const textures: THREE.Texture[] = [];
  let composer: EffectComposer | null = null;
  let frame = 0;
  let destroyed = false;
  let observer: ResizeObserver | null = null;

  const lost = (event: Event) => { event.preventDefault(); if (!destroyed) onFail(); };
  const dispose = () => {
    if (destroyed) return;
    destroyed = true;
    cancelAnimationFrame(frame);
    observer?.disconnect();
    canvas.removeEventListener("webglcontextlost", lost);
    world.traverse((object) => {
      const mesh = object as THREE.Mesh;
      mesh.geometry?.dispose();
      const material = mesh.material as THREE.Material | THREE.Material[] | undefined;
      for (const one of Array.isArray(material) ? material : material ? [material] : []) one.dispose();
      if (object instanceof THREE.InstancedMesh) object.dispose();
    });
    world.environment?.dispose();
    textures.forEach((texture) => texture.dispose());
    composer?.passes.forEach((pass) => pass.dispose());
    composer?.dispose();
    renderer.dispose();
    canvas.remove();
  };
  signal.addEventListener("abort", dispose, { once: true });
  canvas.addEventListener("webglcontextlost", lost);

  try {
    // ---- pictures
    const loader = new THREE.TextureLoader();
    const cache = new Map<string, Promise<THREE.Texture>>();
    const load = (url: string, colour = true) => {
      const known = cache.get(url);
      if (known) return known;
      const pending = loader.loadAsync(url).then((texture) => {
        if (destroyed) { texture.dispose(); throw new Error("Opening disposed"); }
        if (colour) texture.colorSpace = THREE.SRGBColorSpace;
        texture.anisotropy = 8;
        textures.push(texture);
        return texture;
      });
      cache.set(url, pending);
      return pending;
    };
    const [colour, surface, relief, commonBack, art, broken] = await Promise.all([
      load(`${PACK_ART}color.v1.webp`), load(`${PACK_ART}surface.v1.webp`, false), load(`${PACK_ART}relief.v1.webp`, false),
      load(resolvePlayerCardBack()),
      Promise.all(cards.map(async (card) => {
        const image = currentPlayerCardImage(card.image);
        const [front, back] = await Promise.all([load(image), load(resolvePlayerCardBack(card.backImage))]);
        return { image, front, back };
      })),
      plan.film.stop && plan.freezeAt === null ? loadShatter(signal) : null,
    ]);
    if (destroyed) throw new Error("Opening disposed");
    const generator = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    world.environment = generator.fromScene(room, 0.03).texture;
    room.dispose();
    generator.dispose();

    // ---- the set
    const tunnel = glow(TUNNEL, { z: { value: 0 }, s: { value: 1 }, flow: { value: 0 } }, { side: THREE.BackSide });
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(9, 9, 400, 96, 1, true).rotateX(Math.PI / 2), tunnel);
    const flare = glow(FLARE);
    const farLight = new THREE.Mesh(new THREE.PlaneGeometry(70, 70), flare);
    const streak = () => new THREE.MeshBasicMaterial({ blending: THREE.AdditiveBlending, transparent: true, depthWrite: false });
    const lines = new THREE.InstancedMesh(new THREE.BoxGeometry(0.018, 0.018, 1), streak(), LINES);
    const flying = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1.5), new THREE.MeshStandardMaterial({
      map: commonBack, side: THREE.DoubleSide, transparent: true, alphaTest: 0.4, metalness: 0.35, roughness: 0.35, envMapIntensity: 3,
    }), FLYING_CARDS);
    const sparks = new THREE.InstancedMesh(new THREE.BoxGeometry(0.03, 0.03, 1), streak(), SPARKS);
    for (const mesh of [lines, flying, sparks]) mesh.frustumCulled = false;
    const { film: script } = plan;
    const { stop, land } = script;
    /** One gate per change of colour, the last one just before the pack. */
    const depths = script.changes.map((_, i) => PACK_DEPTH + GATE_GAP * (script.changes.length - i));
    const lastGate = depths.length - 1;
    const startDepth = depths[0] + 15;
    const gates = createGates(depths);
    const cones = [-1, 1].map((side) => {
      const material = glow(CONE, {}, { depthTest: false });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(9, 12), material);
      mesh.position.set(side * 4.1, 2.3, startDepth - 1.2);
      mesh.rotation.z = side * -0.72;
      return { material, mesh };
    });
    const pool = glow(POOL);
    const poolMesh = new THREE.Mesh(new THREE.PlaneGeometry(11, 5), pool);
    poolMesh.rotation.x = -1.35;
    poolMesh.position.set(0, -2.6, startDepth);
    const glass = broken && stop ? createShatter(broken, stop.hits) : null;
    signal.addEventListener("abort", () => { glass?.dispose(); }, { once: true });
    const pack = createPack({ colour, surface, relief });
    const bolts = createLightning();
    const beam = glow(BEAM, { k: { value: 0 } });
    const beamMesh = new THREE.Mesh(new THREE.PlaneGeometry(7, 6), beam);
    const tearSpark = glow(SPARK, {}, { depthTest: false });
    const tearSparkMesh = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6), tearSpark);
    /** Everything the player tilts; it turns round the held card. */
    const hand = new THREE.Group();
    hand.position.z = HELD_DEPTH;
    const deck = art.map(({ front, back, image }, i) => createCard(front, back, image, cards[i].rarity));
    deck.forEach((card) => hand.add(card.group));
    const scenery = [tube, farLight, lines, flying, sparks];
    world.add(...cones.map((cone) => cone.mesh), poolMesh);
    world.add(...scenery, ...gates.map((gate) => gate.group), pack.group, bolts.mesh, beamMesh, tearSparkMesh, hand);

    // ---- finishing
    const coarse = window.matchMedia("(pointer: coarse)").matches;
    composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(16, 16, { type: THREE.HalfFloatType, samples: coarse ? 2 : 4 }));
    composer.addPass(new RenderPass(world, camera));
    const bloom = new UnrealBloomPass(new THREE.Vector2(16, 16), 0.22, 0.55, 0.9);
    composer.addPass(bloom);
    composer.addPass(new OutputPass());
    const finish = new ShaderPass(FINISH);
    composer.addPass(finish);
    const film = finish.uniforms;

    // ---- state
    const count = cards.length;
    const lastIndex = count - 1;
    const strongLast = count > 1 && ["SSR", "UR"].includes(cards[lastIndex].rarity);
    const blowsOf = gateBlows(script);
    const breaks = script.changes.map((change) => change.at);
    const lastBreak = breaks[lastGate];
    const colours: SealColour[] = [0, ...script.changes.map((change) => change.colour)];
    /** On the way to gate i the camera is there when its first blow falls. */
    const reachedAt = (i: number) => (i <= lastGate ? blowsOf[i][0] : land);
    const openAt = openStartsAt(plan);
    const colourOf = (level: SealColour, target: THREE.Color) => target.setRGB(...COLOURS[level]);
    const stage = new THREE.Color();
    const scratch = new THREE.Color();
    const dummy = new THREE.Object3D();
    const white = new THREE.Color(1, 1, 1);
    const warm = new THREE.Color(1, 0.95, 0.85);
    let play = reduced ? openAt + OPEN.glow : 0;
    /** Open time at which each card was sent away. */
    const slides: number[] = [];
    let phase: OpeningPhase | null = null;
    let phaseIndex = -1;
    let wantX = 0;
    let wantY = 0;
    let tiltX = 0;
    let tiltY = 0;
    let touched = false;
    let frozen = false;
    let thawed = false;

    const cues: { at: number; cue: OpeningCue }[] = [];
    // The film's own sound covers the gates; after a freeze it is over.
    if (plan.freezeAt !== null) cues.push({ at: plan.freezeAt + FREEZE_LEAD, cue: "land" });
    cues.push({ at: openAt + OPEN.tear, cue: "tear" });

    /** The current in the air: it never stops between contact and the return of the pack. */
    const arcAt = (t: number, stopped: boolean) => {
      if (stopped) return { gate: lastGate, shape: 9000, trunks: 5, crawl: 2, light: 1.15, leaking: true };
      if (t < CHARGE) return null;
      if (t < CONTACT) {
        const beat = Math.floor((t - CHARGE) * 14);
        return { gate: 0, shape: beat, trunks: 0, crawl: 5 + beat, light: 0.8 * strokeLight(((t - CHARGE) * 14 % 1) / 14, beat), leaking: false };
      }
      if (t < BURST) {
        const beat = Math.floor((t - CONTACT) * 8);
        const charge = span(t, CONTACT, BURST);
        return { gate: 0, shape: 100 + beat, trunks: 6 + beat, crawl: 6, light: 0.45 + 0.4 * charge + 0.7 * strokeLight(((t - CONTACT) * 8 % 1) / 8, beat), leaking: false };
      }
      for (let gate = 0; gate <= lastGate; gate++) {
        const blows = blowsOf[gate];
        if (t < blows[0] || t > blows[3] + 0.2) continue;
        let hit = 0;
        while (hit < 3 && t >= blows[hit + 1]) hit++;
        const since = t - blows[hit];
        if (since < 0.24) {
          return { gate, shape: 200 + gate * 100 + hit * 10, trunks: 4 + hit * 2, crawl: 4 + hit * 2, light: strokeLight(since, gate * 7 + hit) * (0.75 + 0.16 * hit), leaking: hit >= 2 };
        }
        const beat = Math.floor(since * 7);
        return { gate, shape: 1000 + gate * 1000 + hit * 200 + beat, trunks: 2 + hit, crawl: 5, light: (0.2 + 0.06 * hit) + (0.35 + 0.12 * hit) * strokeLight((since * 7 % 1) / 7, gate * 40 + beat), leaking: hit >= 2 };
      }
      return null;
    };
    const arcLight = (t: number) => arcAt(t, false)?.light ?? 0;

    // ---- layout
    let restFov = 34;
    let gateFov = 50;
    let viewWidth = 9;
    let quality = 1;
    const resize = () => {
      if (destroyed || !composer) return;
      const width = Math.max(1, host.clientWidth);
      const height = Math.max(1, host.clientHeight);
      const aspect = width / height;
      const fovFor = (halfHeight: number) => THREE.MathUtils.radToDeg(2 * Math.atan(halfHeight));
      camera.aspect = aspect;
      // On a tall screen the held card, not the height, decides the lens.
      restFov = Math.max(34, fovFor(1.5 / aspect / (PACK_REST - PACK_OFFSET)));
      gateFov = Math.max(50, fovFor(0.42 / aspect));
      viewWidth = 2 * Math.tan(THREE.MathUtils.degToRad(restFov / 2)) * (PACK_REST - PACK_OFFSET) * aspect;
      const wanted = Math.min(window.devicePixelRatio || 1, 2);
      const ratio = Math.min(wanted, Math.sqrt(MAX_PIXELS / (width * height))) * quality;
      renderer.setPixelRatio(ratio);
      renderer.setSize(width, height, false);
      composer.setPixelRatio(ratio);
      composer.setSize(width, height);
    };

    const strongTurnAt = () => slides[lastIndex - 1] + LAST_WAIT;
    const readyAt = () => {
      if (!slides.length) return LIVE;
      const settled = slides[slides.length - 1] + SLIDE;
      return strongLast && slides.length === lastIndex ? strongTurnAt() + LAST_TURN : settled;
    };

    const setTone = (material: ReturnType<typeof glow>, time: number, rainbow: number, tint = stage) => {
      material.uniforms.t.value = time;
      material.uniforms.c.value.copy(tint);
      material.uniforms.r.value = rainbow;
    };

    // ---- the cards: out of the mouth, off the top, dealt, gathered, held
    const poseCards = (open: number, time: number) => {
      const current = slides.length;
      const live = smooth(span(open, LIVE, LIVE + 0.5));
      const greeting = touched ? 0 : 0.3 * Math.sin((open - LIVE) * 3.4) * Math.exp(-Math.max(0, open - LIVE) * 0.9);
      hand.rotation.set(-tiltY * 0.65 * live, (tiltX * 0.95 + greeting) * live, -tiltX * 0.07 * live);
      hand.position.y = HELD_Y + Math.sin(open * 1.45) * 0.025 * live;
      const middle = (count - 1) / 2;
      const spacing = Math.min(1.62, Math.max(0.1, (viewWidth - (viewWidth < 5 ? 1.95 : 1.55)) / Math.max(1, count - 1)));
      const tight = clamp01((1.5 - spacing) / 0.8);
      const mouthY = -0.55 + MOUTH;

      deck.forEach((card, i) => {
        const { group, halo, sheen } = card;
        const offset = i - middle;
        const rising = open - OPEN.out - i * OPEN.outGap;
        const dealt = open - OPEN.deal - i * OPEN.dealGap;
        group.visible = open >= 0 && (dealt >= 0 || (rising >= 0 && rising < OPEN.rise));
        if (!group.visible) return;
        let x = 0;
        let y = 0;
        let z = 0;
        let scale = 0.7;
        let turn = Math.PI;
        let lean = 0;
        if (dealt < 0) {
          // Straight up between the two sheets of foil, so nothing crosses it.
          y = mix(mouthY - 1.5, 5.2, smooth(span(rising, 0, OPEN.rise))) - HELD_Y;
          z = PACK_DEPTH + PACK_OFFSET + 0.35 - HELD_DEPTH + (i - middle) * 0.004;
          x = (i % 2 ? 0.14 : -0.14) * (offset === 0 ? 0 : 1);
          scale = 0.78;
        } else {
          const down = outCubic(span(dealt, 0, OPEN.dealFor));
          const rowY = 0.12 - 0.1 * Math.abs(offset) ** 1.6 * (5 / Math.max(5, count)) ** 2;
          const gather = smooth(span(open, OPEN.gather, OPEN.flip - 0.05));
          x = mix(offset * spacing, 0, gather);
          y = mix(mix(5, rowY, down) + 0.03 * Math.sin(open * 3 + i) * down - HELD_Y, 0, gather);
          z = mix(HAND_DEPTH - HELD_DEPTH + i * 0.04, -i * 0.04, gather);
          lean = (-offset * mix(0.05, 0.13, tight) + (1 - down) * 0.3 * (rand(i) - 0.5)) * (1 - gather);
          scale = mix(mix(0.7, 0.62, tight), HELD_SCALE, gather);
        }

        if (open >= OPEN.flip) {
          const waiting = strongLast && i === lastIndex;
          const place = i - current;
          const settle = current > 0 ? smooth(span(open - slides[current - 1], 0, SLIDE)) : 1;
          z = -Math.max(0, place + (1 - settle)) * 0.04;
          if (i === 0) {
            // The card comes forward by more than its half width while it turns,
            // so its edge never reaches the ones behind it.
            const turned = smooth(span(open, OPEN.flip, LIVE));
            turn = Math.PI * (1 - turned);
            z += 1.75 * Math.sin(Math.PI * turned);
          } else {
            turn = open >= LIVE && !waiting ? 0 : Math.PI;
          }
          if (waiting && current === lastIndex) {
            const since = open - strongTurnAt();
            const tension = span(since, -0.8, 0) * (since < 0 ? 1 : 0);
            const turned = smooth(span(since, 0, LAST_TURN));
            turn = Math.PI * (1 - turned);
            z += 1.75 * Math.sin(Math.PI * turned);
            x = (rand(Math.floor(open * 50)) - 0.5) * 0.1 * tension;
            scale *= 1 - 0.06 * tension + 0.12 * pulse(since - LAST_TURN * 0.6, 0.16);
          }
          if (i < current) {
            const gone = open - slides[i];
            const away = outCubic(span(gone, 0, SLIDE));
            turn = 0;
            x = (viewWidth / 2 + 3.2) * away;
            y = -0.3 * away;
            lean = -0.3 * away;
            z = 0.12 + 0.5 * away;
            group.visible = gone < SLIDE;
          }
        }
        group.position.set(x, y, z);
        group.rotation.set(0, turn, lean);
        group.scale.setScalar(scale);

        halo.uniforms.t.value = time;
        const top = i === current;
        halo.uniforms.k.value = open < OPEN.flip
          ? card.strength * smooth(span(open, OPEN.glow, OPEN.glow + 0.35)) * (0.8 + 0.25 * Math.sin(open * 7))
          : top ? card.strength : 0;
        if (strongLast && i === lastIndex && top && slides.length) {
          const since = open - strongTurnAt();
          halo.uniforms.k.value = card.strength * (0.45 + 0.9 * span(since, -0.85, 0) * (since < 0 ? 1 : 0.6) + pulse(since - LAST_TURN * 0.6, 0.3));
        }
        // The gloss sweeps once when a card arrives; afterwards the player's tilt moves it.
        sheen.uniforms.t.value = time;
        const arrived = i === 0 ? OPEN.flip + 0.35 : strongLast && i === lastIndex ? (slides[lastIndex - 1] ?? 1e9) + LAST_WAIT + 0.3 : (slides[i - 1] ?? 1e9) + 0.1;
        const sweep = span(open, arrived, arrived + 0.75);
        const byHand = 0.6 + (tiltX + greeting) * 1.5 + tiltY * 0.6;
        sheen.uniforms.k.value = mix(mix(-0.4, 1.8, sweep), byHand, smooth(span(open, arrived + 0.75, arrived + 1.0)) * live);
        sheen.uniforms.a.value = mix(1, clamp01(Math.hypot(tiltX, tiltY) * 3 + Math.abs(greeting) * 4), smooth(span(open, arrived + 0.75, arrived + 1.0)));
      });
    };

    // ---- one picture
    const draw = () => {
      const { scene: now, world: t, recovered } = momentAt(plan, play);
      const stopped = now !== t;
      const open = play - openAt;
      // The world keeps streaming past even while the camera waits at a gate.
      const flow = t * 16;
      let passed = 0;
      while (passed <= lastGate && t >= breaks[passed]) passed++;
      const level: SealColour = recovered ? 4 : colours[passed];
      const rainbow = level === 4 ? 1 : 0;
      colourOf(level, stage);
      /** 0 in the dark room, 1 once the first colour has burst out. */
      const lit = span(t, BURST - 0.02, BURST + 0.1);
      const spot = SPOTS.map((at) => (t < at ? 0 : 1 + 0.9 * pulse(t - at, 0.07) - 0.55 * pulse(t - at - 0.1, 0.04)));
      const room = 1 - smooth(span(t, CLOSE + 0.2, CONTACT));

      // The camera creeps up on the pack, waits at each gate and is thrown through it.
      const arrive = GATE_REST + 4.6;
      let z = mix(mix(startDepth + PACK_REST + 4, startDepth + PACK_REST, outCubic(span(t, 0, CLOSE))), depths[0] + arrive, smooth(span(t, CLOSE, CONTACT)))
        - 1.6 * span(t, BURST, breaks[0]);
      breaks.forEach((at, i) => {
        if (t < at) return;
        const next = i < lastGate ? depths[i + 1] + arrive : PACK_DEPTH + PACK_REST;
        const until = reachedAt(i + 1);
        const u = span(t, at, until);
        const eased = u < 0.12 ? inCubic(u / 0.12) * 0.06 : 0.06 + 0.94 * outCubic((u - 0.12) / 0.88);
        z = mix(depths[i] + GATE_REST + 3, next, eased) - (i < lastGate ? 1.6 * span(t, until, breaks[i + 1]) : 0);
      });
      let shake = Math.max(0.8 * pulse(t - CONTACT, 0.14), 0.9 * pulse(t - BURST, 0.16), pulse(t - land, 0.16), 0.12 * span(t, CONTACT, BURST) * (t < BURST ? 1 : 0));
      blowsOf.forEach((blows) => blows.forEach((at, i) => { shake = Math.max(shake, i === 3 ? pulse(t - at, 0.22) : pulse(t - at, 0.09) * (0.3 + 0.12 * i)); }));
      if (stop) {
        for (const at of stop.hits) shake = Math.max(shake, 0.55 * pulse(now - at, 0.07));
        if (stopped) shake = Math.max(0, ...stop.hits.map((at) => 0.55 * pulse(now - at, 0.07)));
      }
      const rush = Math.max(
        0,
        ...breaks.map((at, i) => (t < at ? 0 : (1 - span(t, at + 0.15, reachedAt(i + 1))) ** 1.4)),
        t < BURST ? 0 : 0.6 * (1 - span(t, BURST, BURST + 1.1)) ** 1.4,
      );
      const beat = Math.floor(play * 50);
      const jx = (rand(beat) - 0.5) * shake;
      const jy = (rand(beat + 99) - 0.5) * shake;
      const level01 = t < land ? 1 : 1 - span(t, land, land + 0.4);
      camera.position.set(jx * 0.55, jy * 0.55, z);
      camera.rotation.set(jy * 0.02, jx * 0.02, 0.05 * Math.sin(t * 0.9) * level01 + jx * 0.03);
      // The stopped picture is not quite still: it drifts closer and leans.
      const drift = stopped && stop ? smooth(span(now, stop.at, stop.at + 2.5)) : 0;
      camera.zoom = 1 + 0.14 * drift;
      camera.rotation.z -= 0.07 * drift;
      camera.fov = t < CONTACT
        ? mix(restFov, gateFov, smooth(span(t, CLOSE, CONTACT)))
        : t > land - 0.35 ? mix(gateFov + 16, restFov, outCubic(span(t, land - 0.35, land + 0.25))) : Math.min(110, gateFov + 22 * rush);

      // ---- the dark room
      cones.forEach(({ material, mesh }, i) => {
        mesh.visible = spot[i] > 0 && room > 0;
        setTone(material, t, 0, white);
        material.uniforms.a.value = 0.8 * spot[i] * room;
      });
      poolMesh.visible = cones[0].mesh.visible;
      setTone(pool, t, 0, white);
      pool.uniforms.a.value = 0.4 * (spot[0] + spot[1]) * room;

      // ---- tunnel
      setTone(tunnel, t, rainbow);
      setTone(flare, t, rainbow);
      tunnel.uniforms.z.value = z;
      tunnel.uniforms.flow.value = flow;
      tunnel.uniforms.s.value = 0.25 + 1.3 * rush;
      tunnel.uniforms.a.value = lit * (t > land ? 0.45 : 0.8);
      tube.position.z = z - 150;
      farLight.position.z = z - 120;
      flare.uniforms.a.value = lit * 1.1;
      for (const object of scenery) object.visible = lit > 0;
      farLight.visible = lit > 0 && t < land;
      const wrap = (value: number, length: number) => ((value % length) + length) % length;
      for (let i = 0; i < LINES; i++) {
        const angle = rand(i) * TAU;
        const radius = 2.6 + 6 * rand(i + 500);
        dummy.position.set(Math.cos(angle) * radius, Math.sin(angle) * radius, z - wrap(rand(i + 1300) * 130 + z * 1.35 - flow * (1 + rand(i + 1700)), 130) + 4);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 4 + 26 * rush * rand(i + 900));
        dummy.updateMatrix();
        lines.setMatrixAt(i, dummy.matrix);
        if (rainbow) scratch.setHSL((i * 0.137 + t * 0.4) % 1, 1, 0.6);
        else scratch.copy(stage).lerp(white, 0.35 * rand(i + 7));
        lines.setColorAt(i, scratch.multiplyScalar((0.45 + 1.5 * rush) * lit));
      }
      lines.instanceMatrix.needsUpdate = true;
      if (lines.instanceColor) lines.instanceColor.needsUpdate = true;
      flying.visible = lit > 0 && t < land - 0.5;
      if (flying.visible) {
        for (let i = 0; i < FLYING_CARDS; i++) {
          const angle = rand(i + 40) * TAU + t * 0.35;
          const radius = 3.7 + 3.4 * rand(i + 60);
          dummy.position.set(Math.cos(angle) * radius, Math.sin(angle) * radius, z - wrap(rand(i + 80) * 100 + z - t * 9, 100) + 3);
          dummy.rotation.set(t * (1 + 2 * rand(i + 3)) + i, t * (1.4 + 2 * rand(i + 5)), i);
          dummy.scale.setScalar(0.9);
          dummy.updateMatrix();
          flying.setMatrixAt(i, dummy.matrix);
        }
        flying.instanceMatrix.needsUpdate = true;
      }

      // ---- gates
      gates.forEach((gate, index) => {
        const depth = depths[index];
        gate.group.visible = t > CLOSE - 0.1 && (index === 0 || t > BURST) && !recovered && z > depth - 14 && z - depth < 95;
        if (!gate.group.visible) return;
        const blows = blowsOf[index];
        const since = t - blows[3];
        const broken = since > 0;
        const closing = index === 0 ? 1 - 0.72 * smooth(span(t, CLOSE, CHARGE + 0.1)) - 0.28 * inCubic(span(t, CONTACT - 0.3, CONTACT)) : 0;
        const ignited = index === 0 ? span(t, CHARGE, CONTACT) : 1;
        const hits = blows.filter((at) => t >= at).length;
        let jolt = 0;
        blows.forEach((at, i) => { if (i < 3) jolt = Math.max(jolt, pulse(t - at, 0.11) * (0.6 + 0.2 * i)); });
        const own = colours[index];
        const next = hits >= 3 && !(stop && index === lastGate) ? colours[index + 1] : own;
        colourOf(own, scratch);
        gate.blades.forEach((blade, i) => {
          blade.position.set(closing * 7 + (broken ? 0 : 0.05 * hits + 0.13 * jolt), 0, 0);
          blade.rotation.set(0, 0, 0);
          if (!broken) return;
          const out = 1 - Math.exp(-since * 3.4);
          const wild = rand(i * 3 + index * 31);
          blade.position.set(0.4 + out * (7 + 5 * wild), (wild - 0.5) * 5 * out, out * (3 + 13 * wild));
          blade.rotation.set(out * (wild - 0.5) * 6, out * (1.5 + 2 * wild), out * (rand(i + index) - 0.5) * 4);
        });
        gate.hub.visible = closing < 0.3;
        // It is thrown past the camera, never across the middle of the picture.
        gate.hub.position.set(broken ? since * (index % 2 ? 24 : -24) : 0, broken ? since * 15 : 0, broken ? since * 12 : 0.18 * jolt);
        gate.hub.rotation.set(broken ? since * 5 : 0, broken ? since * 3 : 0, broken ? since * 2 : 0);
        gate.frame.rotation.z = (index % 2 ? -1 : 1) * t * 0.25;
        setTone(gate.seal, t, own === 4 ? 1 : 0, scratch);
        gate.seal.uniforms.k.value = [0, 0.42, 0.72, 1, 1.25][hits];
        gate.seal.uniforms.a.value = (1 - closing) * ignited * (broken ? Math.max(0, 1 - since / 0.16) : 0.55 + 0.55 * jolt);
        gate.sealMesh.scale.setScalar(broken ? 1 + since * 4 : 1 + 0.03 * jolt);
        if (own === 4) gate.light.color.setRGB(1, 0.9, 0.8);
        else gate.light.color.copy(scratch);
        gate.light.intensity = broken ? 160 * pulse(since, 0.2) : (2 + 24 * ignited) + 70 * jolt + 90 * (stopped ? 0.4 : arcLight(t));
        // The colour waiting behind leaks through the joints on the last blow.
        setTone(gate.leak, t, next === 4 ? 1 : 0, colourOf(next, scratch));
        gate.leak.uniforms.a.value = broken ? 0.45 * pulse(since, 0.14) : lit * (0.22 + 0.16 * hits + 0.45 * jolt);
        gate.leakMesh.scale.setScalar(broken ? 1 + since * 3 : 1);
      });

      // ---- sparks
      let burst = breaks.reduce((found, at, i) => (t >= at && t < at + 1.1 ? i : found), -1);
      let burstAt = burst >= 0 ? breaks[burst] : 0;
      if (t >= land) { burst = lastGate + 1; burstAt = land; }
      const age = t - burstAt;
      sparks.visible = burst >= 0 && age < 1.3;
      if (sparks.visible) {
        const onPack = burst > lastGate;
        const depth = onPack ? PACK_DEPTH + 0.4 : depths[burst];
        for (let i = 0; i < SPARKS; i++) {
          const angle = rand(i + burst * 77) * TAU;
          const forward = rand(i + 11 + burst);
          const speed = 3 + 26 * rand(i + 600) ** 1.5;
          const reach = ((speed * (1 - Math.exp(-age * 3.2))) / 2.2) * (onPack ? 0.55 : 1);
          const width = 1 - clamp01(age / (0.5 + 0.8 * rand(i + 4)));
          dummy.position.set(Math.cos(angle) * reach * 0.9, Math.sin(angle) * reach * 0.9 - 1.8 * age * age, depth + (onPack ? 0.25 : 2.2) * reach * forward);
          dummy.lookAt(Math.cos(angle) * 99, Math.sin(angle) * 99, depth + (onPack ? 5 : 180) * forward);
          dummy.scale.set(width, width, (0.15 + 1.2 * Math.exp(-age * 4)) * width);
          dummy.updateMatrix();
          sparks.setMatrixAt(i, dummy.matrix);
          if (rainbow) scratch.setHSL(rand(i), 1, 0.6);
          else scratch.copy(stage).lerp(warm, 0.55 * rand(i + 8));
          sparks.setColorAt(i, scratch.multiplyScalar(2.2));
        }
        sparks.instanceMatrix.needsUpdate = true;
        if (sparks.instanceColor) sparks.instanceColor.needsUpdate = true;
      }

      // ---- the pack
      const { group: packGroup, seam, aura, auraMesh, strip } = pack;
      packGroup.visible = open < OPEN.dropped;
      packGroup.scale.setScalar(1);
      setTone(seam, t, rainbow);
      setTone(aura, t, rainbow);
      let auraStrength = 0;
      let packY = 0;
      const held = 0.68;
      const cradle = 1.15;
      if (t < land - 0.42) {
        // One pack all the way: drawn into the first gate, and on to the next
        // each time a gate gives way.
        const pulled = smooth(span(t, CLOSE, CONTACT));
        let depth = mix(startDepth + PACK_OFFSET, depths[0] + cradle, pulled);
        let yaw = 0.35 * Math.sin(t * 0.8) * (1 - pulled);
        let roll = 0;
        let size = mix(1, held, pulled);
        breaks.forEach((at, i) => {
          if (t < at) return;
          const u = outCubic(span(t, at, i < lastGate ? at + 0.8 : land - 0.42));
          depth = mix(depths[i] + cradle, i < lastGate ? depths[i + 1] + cradle : PACK_DEPTH - 60, u);
          yaw = u * (i < lastGate ? TAU : 9);
          roll = i < lastGate ? 0 : u * 2;
          size = i < lastGate ? held : mix(held, 1, u);
        });
        const caught = t > CONTACT ? 1 : 0;
        let kick = 0.5 * (t > CONTACT && t < BURST ? span(t, CONTACT, BURST) : 0);
        blowsOf.forEach((blows) => blows.forEach((at, i) => { if (i < 3) kick = Math.max(kick, pulse(t - at, 0.1) * (0.6 + 0.2 * i)); }));
        packGroup.position.set((rand(beat + 5) - 0.5) * 0.12 * kick, 0.03 * Math.sin(t * 3) * (1 + caught) + (rand(beat + 6) - 0.5) * 0.12 * kick, depth + 0.25 * kick);
        packGroup.rotation.set(0, yaw + 0.16 * Math.sin(t * 2.1) * caught, roll);
        packGroup.scale.setScalar(size);
        if (stopped) packGroup.position.set(0, 0, depth);
        seam.uniforms.k.value = caught * (0.35 + 1.1 * kick) * (t < BURST ? 1.6 : 1);
        seam.uniforms.g.value = mix(-0.3, 1.6, span(t, SPOTS[1] + 0.3, SPOTS[1] + 1.3));
      } else {
        const back = outQuint(span(t, land - 0.42, land));
        const landed = t - land;
        // The last second before it opens: the pack strains against its seal.
        const strain = span(open, -1.1, 0) * (open < 0.15 ? 1 : 0);
        const tremble = strain * strain * 0.09;
        const pull = smooth(span(open, 0.1, 0.6));
        const fall = inCubic(span(open, OPEN.drop, OPEN.dropped));
        const floating = smooth(span(landed, 0.3, 1)) * (1 - span(open, -0.5, 0.1));
        packY = -0.55 * pull - 6.2 * fall + 0.05 * Math.sin(t * 2.2) * floating;
        packGroup.position.set(
          (rand(beat + 5) - 0.5) * tremble,
          (rand(beat + 6) - 0.5) * tremble + packY,
          PACK_DEPTH + mix(-60, PACK_OFFSET, back) + 0.5 * pulse(landed, 0.12) + 0.35 * pull - 0.25 * pulse(open - OPEN.torn, 0.12),
        );
        const strainOpen = span(open, 0.15, 0.55) * (1 - span(open, OPEN.tear, OPEN.tear + 0.1));
        packGroup.rotation.set(
          -0.1 * pull * (1 - span(open, OPEN.torn, OPEN.out)),
          (1 - back) * 9 + 0.32 * Math.sin(landed * 1.5) * floating,
          (1 - back) * 2 + 0.05 * Math.sin(open * 30) * strainOpen,
        );
        auraStrength = landed < 0 ? 0.3 : 0.5 + 0.4 * pulse(landed, 0.2) + 0.35 * strain;
        seam.uniforms.g.value = mix(-0.3, 1.6, span(landed % 1.7, 0.35, 1.05));
        seam.uniforms.k.value = (0.5 + 0.2 * Math.sin(t * 5) + strain * (0.7 + 0.3 * Math.sin(t * 46))) * (1 - span(open, 0.1, 0.4));
      }
      world.environmentIntensity = mix(0.004 + 0.03 * (spot[0] + spot[1]) + 0.12 * (1 - room), 0.36, lit);
      pack.left.color.copy(stage);
      if (rainbow) pack.left.color.setRGB(1, 0.75, 0.5);
      pack.right.color.copy(stage);
      if (rainbow) pack.right.color.setRGB(0.45, 0.5, 1);
      if (!lit) {
        pack.left.color.setRGB(1, 0.96, 0.9);
        pack.right.color.setRGB(1, 0.96, 0.9);
      }
      pack.left.intensity = lit ? (t < land - 0.5 ? 1.5 : 15) : mix(1.5, 9 * spot[0], room);
      pack.right.intensity = lit ? pack.left.intensity : mix(1.5, 9 * spot[1], room);
      pack.key.position.set(2.4 * Math.sin(t * 1.3), 2.2, 4.2);
      pack.key.intensity = lit ? 7 : 3.4 * spot[1];

      // ---- lightning
      const stroke = recovered ? null : arcAt(t, stopped);
      const strain = t > land ? span(open, -1.1, 0) : 0;
      const straining = strain > 0 && open < 0.1;
      bolts.mesh.visible = straining || (stroke !== null && stroke.light > 0.02);
      if (straining) {
        const beatAt = Math.floor(t * 9);
        bolts.mesh.position.set(0, 0, PACK_DEPTH + PACK_OFFSET + 0.5);
        bolts.strike(beatAt, 2 + Math.floor(strain * 5), 4, 3.6, [PACK_WIDTH * 0.48, 1.6]);
        setTone(bolts.material, t, rainbow);
        bolts.material.uniforms.a.value = (0.35 + 0.9 * strain) * strokeLight(t * 9 % 1 / 9, beatAt);
      } else if (stroke) {
        // The last gate before a stop gives nothing away; neither do the bolts there.
        const tint = stroke.leaking && !(stop && stroke.gate === lastGate) ? colours[stroke.gate + 1] : colours[stroke.gate];
        bolts.mesh.position.set(0, 0, depths[stroke.gate] + 1.1);
        bolts.strike(stroke.shape, stroke.trunks, stroke.crawl, 6, [0.88, 1.35]);
        setTone(bolts.material, t, tint === 4 ? 1 : 0, colourOf(tint, scratch));
        bolts.material.uniforms.a.value = stroke.light;
      }

      // ---- tearing it open
      const tearing = open >= 0 ? span(open, OPEN.tear, OPEN.torn) : 0;
      pack.peel(tearing);
      const flown = Math.max(0, open - OPEN.torn);
      strip.visible = flown < 0.9;
      strip.position.set(4.2 * flown, 3.4 * flown - 4.5 * flown * flown, 2.2 * flown);
      strip.rotation.set(2 * flown, 1.2 * flown, -2.6 * flown);
      const mouthY = packY + MOUTH;
      const mouthZ = packGroup.position.z;
      tearSparkMesh.visible = open > 0.1 && open < OPEN.torn + 0.12;
      tearSparkMesh.position.set(mix(-PACK_WIDTH / 2, PACK_WIDTH / 2, tearing), mouthY, mouthZ + 0.55);
      tearSparkMesh.scale.setScalar(open < OPEN.tear ? 0.35 + 0.9 * span(open, 0.1, OPEN.tear) : 1.25);
      tearSpark.uniforms.a.value = 1 - span(open, OPEN.torn, OPEN.torn + 0.12);
      beamMesh.visible = open > OPEN.tear && open < OPEN.dropped;
      beamMesh.position.set(0, mouthY + 2.95, mouthZ - 0.12);
      beam.uniforms.k.value = (0.35 * tearing + span(open, OPEN.torn, OPEN.torn + 0.08) + 0.7 * pulse(open - OPEN.torn, 0.2)) * (1 - span(open, OPEN.drop - 0.1, OPEN.dropped));
      setTone(beam, t, rainbow);
      setTone(tearSpark, t, rainbow);
      poseCards(open, t);

      // The light behind the pack stays behind the cards when the pack is gone.
      const strongSince = strongLast && slides.length >= lastIndex ? open - strongTurnAt() : null;
      if (open >= 0) {
        auraStrength *= 1 - 0.55 * span(open, 2, 3);
        if (strongSince !== null) auraStrength *= strongSince < 0 ? 1 - 0.9 * span(strongSince, -LAST_WAIT, -LAST_WAIT + 0.4) : 1 + pulse(strongSince - 0.25, 0.4);
        if (auraMesh.parent !== world) world.add(auraMesh);
        auraMesh.position.set(0, 0, PACK_DEPTH - 0.4);
        auraMesh.rotation.set(0, 0, 0);
      } else {
        if (auraMesh.parent !== packGroup) packGroup.add(auraMesh);
        auraMesh.position.set(0, 0, -0.6);
        auraMesh.rotation.set(0, 0, 0);
      }
      auraMesh.visible = auraStrength > 0;
      aura.uniforms.a.value = auraStrength;

      // ---- finishing
      const breakFlash = Math.max(...breaks.map((at) => pulse(t - at, 0.075)));
      const strongFlash = strongSince !== null ? pulse(strongSince - 0.2, 0.09) : 0;
      const torn = open >= 0 ? pulse(open - OPEN.torn, 0.1) : 0;
      film.seed.value = play % 7;
      film.flashColour.value.set(...(rainbow ? [0.9, 0.85, 0.8] : COLOURS[level].map((value) => 0.35 + 0.6 * value)) as [number, number, number]);
      film.flash.value = clamp01(Math.max(0.45 * breakFlash, 0.5 * pulse(t - land, 0.1), 0.35 * pulse(t - CONTACT, 0.07), 0.95 * pulse(t - BURST, 0.13), 0.5 * inCubic(span(t, BURST - 0.3, BURST)) * (t < BURST ? 1 : 0), 0.55 * torn, 0.75 * strongFlash) - 0.02);
      film.blur.value = 0.004 + 0.016 * (lit && t < land ? 1 : 0) + 0.16 * rush + 0.12 * shake + 0.08 * torn + 0.11 * strongFlash;
      film.split.value = 0.002 * (t < land ? 1 : 0) + 0.012 * shake + 0.004 * rush + 0.006 * torn + 0.009 * strongFlash;
      film.black.value = reduced ? 0 : 1 - span(play, 0, 0.18);
      if (strongSince !== null && strongSince < 0.15) film.black.value = 0.45 * span(strongSince, -LAST_WAIT, -LAST_WAIT + 0.35);
      film.invert.value = stopped ? 1 : 0;
      if (stopped) {
        film.flash.value = 0.35 * pulse(now - (stop?.at ?? 0), 0.05);
        film.blur.value = 0.003 + 0.1 * shake + 0.14 * pulse(now - (stop?.at ?? 0), 0.16);
      }
      if (open >= LIVE) film.blur.value = 0.11 * strongFlash;
      bloom.strength = 0.22 + 0.22 * shake;
      camera.updateProjectionMatrix();
      const cracked = stop && !recovered ? now - stop.crack : -1;
      const burstFor = stop && !recovered ? now - lastBreak : -1;
      if (glass && cracked >= 0 && now < SHATTER_ENDS) {
        // The stopped picture is kept once and then only its pieces are drawn.
        if (burstFor >= 0 || !glass.has()) composer?.render();
        if (!glass.has() && burstFor < 0) glass.take(renderer);
        if (glass.has()) glass.draw(renderer, camera.aspect, now, burstFor >= 0, coarse ? 4 : 12);
      } else {
        composer?.render();
        if (glass && !recovered && now >= glass.startsAt && cracked < 0) glass.stab(renderer, camera.aspect, now, coarse ? 4 : 10);
      }
    };

    const announce = () => {
      const open = play - openAt;
      const next: OpeningPhase = open < 0 ? "gates" : open < LIVE ? "opening" : open < readyAt() ? "sliding" : "ready";
      if (next === phase && slides.length === phaseIndex) return;
      phase = next;
      phaseIndex = slides.length;
      onPhase(next, slides.length);
    };

    // Build every shader before the clock starts, or the first gate stutters.
    observer = new ResizeObserver(resize);
    observer.observe(host);
    resize();
    canvas.style.visibility = "hidden";
    host.appendChild(canvas);
    const start = play;
    // Each broken gate lights the scene differently for a moment, and every set of lights is its own shader.
    for (const at of [2, CONTACT + 0.1, BURST + 0.14, BURST + 0.4, ...breaks.flatMap((at) => [0.15, 0.3, 0.45, 0.6, 0.75, 0.9].map((after) => at + after)), ...(stop ? [stop.at - 0.05, stop.at + 0.4, stop.crack + 0.1, lastBreak + 0.1] : []), land - 0.2, openAt + 0.7, openAt + 1.4, openAt + LIVE + 0.2]) {
      play = Math.max(start, at);
      draw();
      await new Promise((resolve) => setTimeout(resolve));
      if (destroyed) throw new Error("Opening disposed");
    }
    play = start;
    glass?.drop();
    canvas.style.visibility = "";

    let previous = 0;
    let slow = 0;
    // The first frames still carry the loading; they say nothing about the device.
    let measured = -40;
    /** Slow stretches in a row: one hitch must not cost sharpness for good. */
    let strikes = 0;
    const loop = (now: number) => {
      if (destroyed) return;
      frame = requestAnimationFrame(loop);
      // Hidden tabs pause the choreography clock.
      if (document.hidden) { previous = 0; return; }
      const elapsed = previous ? (now - previous) / 1000 : 0;
      previous = now;
      const step = Math.min(0.07, elapsed);
      const before = play;
      play += step;
      const heard = play < openAt ? soundTime(play) : null;
      // The sound cannot be hurried, so the picture follows it.
      if (heard !== null && heard > before) play = Math.abs(heard - play) > 0.25 ? heard : play + (heard - play) * 0.2;
      if (plan.freezeAt !== null && !thawed && before <= plan.freezeAt && play >= plan.freezeAt) {
        // The freeze covers the canvas, so nothing is drawn until it is over.
        play = plan.freezeAt;
        if (!frozen) { frozen = true; onFreeze(); }
        return;
      }
      for (const { at, cue } of cues) if (at > before && at <= play) onCue(cue);
      const damping = 1 - Math.exp(-step * 18);
      tiltX = mix(tiltX, wantX, damping);
      tiltY = mix(tiltY, wantY, damping);
      draw();
      announce();
      // A device that cannot keep up gets a softer picture, not a slower one.
      if (elapsed > 0 && elapsed < 0.5) {
        if (measured >= 0) slow += elapsed;
        measured++;
        if (measured === 24) {
          strikes = slow / measured > 0.027 ? strikes + 1 : 0;
          if (strikes >= 2 && quality > 0.45) { quality *= 0.8; strikes = 0; resize(); }
          slow = 0;
          measured = 0;
        }
      }
    };
    announce();
    frame = requestAnimationFrame(loop);

    return {
      dispose,
      tilt: (x, y) => {
        wantX = x;
        wantY = y;
        if (x || y) touched = true;
      },
      advance: () => {
        const open = play - openAt;
        if (destroyed || slides.length >= lastIndex || open < readyAt()) return;
        slides.push(open);
        wantX = wantY = 0;
        announce();
      },
      thaw: () => { thawed = true; },
      skip: () => {
        const open = play - openAt;
        thawed = true;
        if (destroyed || open >= OPEN.flip) return;
        // Leave the gates for the torn pack, and the pack for the first card.
        play = openAt + (open < 0 ? 0 : OPEN.flip);
        announce();
      },
    };
  } catch (error) {
    dispose();
    throw error;
  }
}
