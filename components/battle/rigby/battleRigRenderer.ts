import * as PIXI from "pixi.js";
import { rigbyPixi, type RigbySkeleton } from "@rigby2d/pixi-js";
import { BATTLE_RIGS, type BattleRigId } from "./battleRigAssets";

const { loadRigby, RigbySkeleton: Skeleton } = rigbyPixi(PIXI);

type DebugBone = { name: string; parent?: string };

export type BattleRigControls = {
  playing?: boolean;
  speed?: number;
  bones?: boolean;
  mesh?: boolean;
};

function drawBones(graphics: PIXI.Graphics, hero: RigbySkeleton) {
  const definitions: DebugBone[] = hero.skeleton.bones;
  const indices = new Map(definitions.map((bone, index) => [bone.name, index]));
  const world = hero.pose.world;
  graphics.clear();
  for (const [index, bone] of definitions.entries()) {
    const pose = world[index];
    const parent = indices.get(bone.parent ?? "");
    if (parent !== undefined && bone.parent !== "root") {
      const origin = world[parent];
      graphics.moveTo(origin.tx, -origin.ty).lineTo(pose.tx, -pose.ty);
    }
  }
  graphics.stroke({ color: 0x7cf4dc, width: 2.4, alpha: 0.9 });
  for (const [index, bone] of definitions.entries()) {
    if (bone.name === "root") continue;
    const pose = world[index];
    graphics.circle(pose.tx, -pose.ty, bone.name.endsWith("_ik") ? 5 : 3.6)
      .fill(bone.name.endsWith("_ik") ? 0xffc777 : 0x7cf4dc);
  }
}

function drawMesh(graphics: PIXI.Graphics, hero: RigbySkeleton) {
  graphics.clear();
  for (const view of hero.children) {
    for (const mesh of view.children) {
      if (!(mesh instanceof PIXI.Mesh) || !mesh.visible) continue;
      const { positions, indices } = mesh.geometry;
      for (let i = 0; i < indices.length; i += 3) {
        const a = indices[i] * 2;
        const b = indices[i + 1] * 2;
        const c = indices[i + 2] * 2;
        graphics.moveTo(positions[a], -positions[a + 1])
          .lineTo(positions[b], -positions[b + 1])
          .lineTo(positions[c], -positions[c + 1])
          .closePath();
      }
    }
  }
  graphics.stroke({ color: 0x83b9ff, width: 1.15, alpha: 0.55 });
}

export async function mountBattleRig(
  canvas: HTMLCanvasElement,
  rig: BattleRigId,
  controls: () => BattleRigControls,
  fail: () => void,
  signal: AbortSignal,
) {
  const { asset, width, height, x, y } = BATTLE_RIGS[rig];
  const data = await loadRigby(`${asset}.json`, `${asset}.atlas`);
  if (signal.aborted) return;
  const app = new PIXI.Application();
  let request = 0;
  let disposed = false;
  const onContextLost = (event: Event) => {
    event.preventDefault();
    fail();
    queueMicrotask(dispose);
  };
  function dispose() {
    if (disposed) return;
    disposed = true;
    cancelAnimationFrame(request);
    canvas.removeEventListener("webglcontextlost", onContextLost);
    signal.removeEventListener("abort", dispose);
    if (app.renderer) app.destroy(false, { children: true });
  }

  try {
    const screenWidth = canvas.getBoundingClientRect().width;
    const resolution = Math.min(2, Math.max(1, screenWidth * (window.devicePixelRatio || 1) / width));
    await app.init({
      canvas,
      width,
      height,
      resolution,
      backgroundAlpha: 0,
      antialias: false,
      preference: "webgl",
      autoStart: false,
    });
    if (signal.aborted) {
      dispose();
      return;
    }
    const hero = new Skeleton(data, { animation: "idle", autoUpdate: false });
    const bones = new PIXI.Graphics();
    const mesh = new PIXI.Graphics();
    const group = new PIXI.Container({ x, y, scale: 0.5 });
    group.addChild(hero, mesh, bones);
    app.stage.addChild(group);
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let previousTime = performance.now();
    let previousBones: boolean | undefined;
    let previousMesh: boolean | undefined;
    let firstFrame = true;

    function frame(now: number) {
      const options = controls();
      const advance = (options.playing ?? !reduceMotion.matches) && !document.hidden;
      const elapsed = Math.min(0.25, (now - previousTime) / 1000);
      previousTime = now;
      const changed = options.bones !== previousBones || options.mesh !== previousMesh;
      if (!firstFrame && advance) hero.update(elapsed * (options.speed ?? 1));
      if (firstFrame || advance || changed) {
        bones.visible = Boolean(options.bones);
        mesh.visible = Boolean(options.mesh);
        if (mesh.visible) drawMesh(mesh, hero);
        if (bones.visible) drawBones(bones, hero);
        app.render();
        previousBones = options.bones;
        previousMesh = options.mesh;
      }
      firstFrame = false;
    }
    function tick(now: number) {
      try {
        frame(now);
        request = requestAnimationFrame(tick);
      } catch {
        fail();
        dispose();
      }
    }
    signal.addEventListener("abort", dispose, { once: true });
    canvas.addEventListener("webglcontextlost", onContextLost);
    frame(previousTime);
    request = requestAnimationFrame(tick);
  } catch (error) {
    dispose();
    throw error;
  }
}
