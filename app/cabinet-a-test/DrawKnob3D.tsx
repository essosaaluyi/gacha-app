"use client";

import { useEffect, useState } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { HDRLoader } from "three/examples/jsm/loaders/HDRLoader.js";
import { backingScale, cameraForCrop, ENV_VER, m4, RIG_DIR, type CabinetRig } from "./cabinetRig";
import mount from "./orbit-draw.json";

/**
 * Cabinet A test play: the DRAW handle as a live three.js part (owner 2026-11-28: only the protruding handle
 * moves, like a real handle). The still has the handle invisible to the camera (its shadow stays); this draws
 * the handle exported from the same Blender scene (tools/blender/cab_a_web_draw3d.py) through the same game
 * camera, cropped to the DRAW rect, so it sits exactly where Cycles had it.
 * - press (pointer, or the button's data-pressed for keys): slides `stroke` down its own axis on a spring
 * - drag while held: the handle leans toward the pointer about its seat, up to rig.tiltMaxDeg, like a lever
 * - the game's DRAW button stays the (invisible) hit area; its data-led-state drives the lamp
 * Renders inside StageLayer (1920x1080 stage px).
 */
export default function DrawKnob3D({ ver, stage }: { ver: string; stage: HTMLElement }) {
  const [ready, setReady] = useState(false);
  const [crop, setCrop] = useState<[number, number, number, number]>([1580, 200, 1900, 500]);
  const [canvas, setCanvas] = useState<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!canvas) return;
    let disposed = false;
    let raf = 0;
    const context = canvas.getContext("webgl2", { alpha: true, antialias: true });
    if (!context) return;
    const renderer = new THREE.WebGLRenderer({ canvas, context, alpha: true, antialias: true });
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setClearColor(0x000000, 0);
    const scene = new THREE.Scene();
    let camera = new THREE.PerspectiveCamera();
    const pivot = new THREE.Group();
    pivot.matrixAutoUpdate = false;
    scene.add(pivot);
    let rig: CabinetRig | null = null;
    let seat = new THREE.Matrix4();
    let led: THREE.MeshStandardMaterial | null = null;
    let ledOnIntensity = 1;

    // spring state: travel (0..stroke) and lean (radians about the seat's X / Y)
    const s = { t: 0, vt: 0, ax: 0, vax: 0, ay: 0, vay: 0 };
    const goal = { t: 0, ax: 0, ay: 0 };
    let drag: { x: number; y: number } | null = null;
    let lastTime = 0;

    const size = () => {
      if (!rig) return;
      const [x0, y0, x1, y1] = rig.crop;
      const k = Math.max(1.5, backingScale(stage));
      renderer.setPixelRatio(1);
      renderer.setSize(Math.round((x1 - x0) * k), Math.round((y1 - y0) * k), false);
    };
    const draw = () => {
      const r = new THREE.Matrix4().makeRotationX(s.ax).multiply(new THREE.Matrix4().makeRotationY(s.ay));
      pivot.matrix.copy(seat).multiply(r).multiply(new THREE.Matrix4().makeTranslation(0, 0, -s.t));
      pivot.matrixWorldNeedsUpdate = true;
      renderer.render(scene, camera);
    };
    const tick = (now: number) => {
      raf = 0;
      if (disposed || !rig) return;
      const dt = Math.min(0.033, lastTime ? (now - lastTime) / 1000 : 0.016);
      lastTime = now;
      // a stiff press; a softer lever that overshoots a little when let go
      const step = (x: "t" | "ax" | "ay", v: "vt" | "vax" | "vay", k: number, c: number) => {
        s[v] += (k * (goal[x] - s[x]) - c * s[v]) * dt;
        s[x] += s[v] * dt;
      };
      step("t", "vt", 2600, 60);
      step("ax", "vax", 900, 22);
      step("ay", "vay", 900, 22);
      s.t = Math.max(-0.004, Math.min(rig.stroke * 1.04, s.t));
      draw();
      const moving = Math.abs(s.vt) + Math.abs(s.vax) + Math.abs(s.vay) > 1e-4 ||
        Math.abs(goal.t - s.t) + Math.abs(goal.ax - s.ax) + Math.abs(goal.ay - s.ay) > 1e-5;
      if (moving) raf = requestAnimationFrame(tick);
      else lastTime = 0;
    };
    const kick = () => { if (!raf) raf = requestAnimationFrame(tick); };

    function btn() { return stage.querySelector<HTMLButtonElement>(".bcab-draw-btn"); }
    function applyLed() {
      const b = btn();
      const off = b?.dataset.ledState === "off" && b?.dataset.pressed !== "true";
      if (led && rig) {
        led.emissive.set(off ? rig.ledOffColor : rig.ledOnColor);
        led.emissiveIntensity = off ? ledOnIntensity * (rig.ledOffStrength / rig.ledOnStrength) : ledOnIntensity;
        if (!raf) draw();
      }
    }
    const syncPress = () => {
      const pressed = btn()?.dataset.pressed === "true";
      goal.t = pressed && rig ? rig.stroke : 0;
      if (!pressed && !drag) { goal.ax = 0; goal.ay = 0; }
      applyLed();
      kick();
    };

    (async () => {
      const [rigJson, gltf, env] = await Promise.all([
        fetch(`${RIG_DIR}/cabinet-a-draw-rig.${ver}.json`).then((r) => r.json() as Promise<CabinetRig>),
        new GLTFLoader().loadAsync(`${RIG_DIR}/cabinet-a-draw-knob.${ver}.glb`),
        new HDRLoader().loadAsync(`${RIG_DIR}/cabinet-a-draw-env.${ENV_VER}.hdr`),
      ]);
      if (disposed) return;
      rig = rigJson;
      setCrop(rig.crop);
      env.mapping = THREE.EquirectangularReflectionMapping;
      scene.environment = env;
      camera = cameraForCrop(rig, rig.crop);
      // the handle was exported in world space; hang it on a pivot at the seat so it can slide and lean there
      seat = m4(rig.seatWorld);
      const local = new THREE.Group();
      local.matrixAutoUpdate = false;
      local.matrix.copy(seat).invert();
      local.add(gltf.scene);
      pivot.add(local);
      // ORBIT's raised collar, LED plane and moving shaft share one inclined axis.
      // Keep the spring offsets local so the cap still travels into the socket.
      seat = m4(mount.seat);
      gltf.scene.traverse((o) => {
        const mat = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
        if (mat?.name.includes("D01 glass lens")) {
          const lens = mat as THREE.MeshPhysicalMaterial;
          lens.transmission = 0;
          lens.transparent = true;
          lens.opacity = 0.14;
          lens.depthWrite = false;
          lens.side = THREE.FrontSide;
        }
        if (mat?.name.includes("D03 white resin")) {
          mat.emissive.set(0xe5f7ff);
          mat.emissiveIntensity = 0.54;
        }
        if (mat && mat.name === rig!.ledName) { led = mat; ledOnIntensity = mat.emissiveIntensity || 1; }
      });
      size();
      draw();
      applyLed();
      setReady(true);
    })().catch((e) => console.warn("DRAW knob 3D:", e));

    const mo = new MutationObserver(syncPress);
    const watch = () => {
      const b = btn();
      if (b) mo.observe(b, { attributes: true, attributeFilter: ["data-pressed", "data-led-state"] });
      return b;
    };
    let watched = watch();
    const relink = new MutationObserver(() => {
      if (!watched || !watched.isConnected) { mo.disconnect(); watched = watch(); syncPress(); }
    });
    relink.observe(stage, { childList: true, subtree: true });

    const onDown = (e: PointerEvent) => {
      if (btn()?.disabled || !(e.target as Element | null)?.closest(".bcab-draw-btn")) return;
      drag = { x: e.clientX, y: e.clientY };
      goal.t = rig ? rig.stroke : 0;
      kick();
    };
    const onMove = (e: PointerEvent) => {
      if (!drag || !rig) return;
      const k = stage.getBoundingClientRect().width / 1920;
      const max = (rig.tiltMaxDeg * Math.PI) / 180;
      let ax = ((e.clientY - drag.y) / k) * 0.0016, ay = ((e.clientX - drag.x) / k) * 0.0016;
      const m = Math.hypot(ax, ay);
      if (m > max) { ax *= max / m; ay *= max / m; }
      goal.ax = ax; goal.ay = ay;
      kick();
    };
    const onUp = (e: PointerEvent) => {
      if (!drag) return;
      drag = null;
      // a press that started on DRAW is a press wherever it is let go (owner 2026-11-28: after leaning the
      // handle, letting go did nothing). The button only gets its own pointerup / click when released over it.
      const b = btn();
      if (b && e.type === "pointerup" && !b.contains(e.target as Node)) {
        b.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, pointerId: e.pointerId, pointerType: e.pointerType }));
        if (!b.disabled) b.click();
      }
      goal.ax = 0; goal.ay = 0;
      goal.t = btn()?.dataset.pressed === "true" && rig ? rig.stroke : 0;
      kick();
    };
    window.addEventListener("pointerdown", onDown, true);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    const onScale = () => { size(); if (!raf && rig) draw(); };
    window.addEventListener("cabinet-a:scale", onScale);
    (window as unknown as { __drawKnob?: unknown }).__drawKnob = { s, goal, draw, get camera() { return camera; }, pivot };

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      mo.disconnect();
      relink.disconnect();
      window.removeEventListener("cabinet-a:scale", onScale);
      window.removeEventListener("pointerdown", onDown, true);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      renderer.dispose();
    };
  }, [canvas, stage, ver]);

  const [x0, y0, x1, y1] = crop;
  const box = { position: "absolute" as const, left: x0, top: y0, width: x1 - x0, height: y1 - y0, pointerEvents: "none" as const };
  return (
    <>
      {!ready && <div style={{
        ...box, left: mount.cap[0] - 81, top: mount.cap[1] - 81, width: 162, height: 162,
        transform: `perspective(760px) rotateX(-${mount.tilt}deg)`,
        display: "grid", placeItems: "center", borderRadius: "50%", color: "white",
        background: "radial-gradient(#11171b,#050608)", font: "bold 30px Arial",
        boxShadow: "0 0 0 4px #bbc5cb, 0 0 0 6px #756243, 0 13px 0 5px #13171b, 0 16px 12px 10px #040a11",
      }}>DRAW</div>}
      <canvas ref={setCanvas} style={box} />
    </>
  );
}
