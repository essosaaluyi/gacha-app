"use client";

// PROVISIONAL — the aura on the summoned spear (owner 2026-12-15; v9 2026-12-18 a slow, organic glow), drawn with Three.js over the
// summon video. One full-frame shader: rising flame tongues and sparks around the spear's
// silhouette (a mask drawn from the 3D spear, outputs/ally-summon-spear-v1/aura5), which follows
// the spear's hover frame by frame (spearAuraTrack). Colour, shake and burst come from the cut
// (AllySummonCut) through `driver`, called once per animation frame.

import { useEffect, useRef } from "react";
import * as THREE from "three";
import { SPEAR_AURA_TRACK } from "./spearAuraTrack";
import { SPEAR_THROW_TRACK } from "./spearThrowTrack";
import type { AuraTrack, ShotTrack } from "./allySummonKinds";

const MASK = "/images/battle-assets/ally-summon/spear-aura-mask.v2.webp";
const VIDEO_W = 1776;
const VIDEO_H = 888;

export type AuraFrame = {
  /** Video frame (1-based, fractional) whose spear pose to follow; with throwClip, the 0-based
   *  frame of that throw clip instead. */
  frame: number;
  /** The throw clip (SPEAR_THROW_TRACK) playing, if the spear is being thrown. */
  throwClip?: number;
  /** Seconds; drives the flames. */
  time: number;
  alpha: number;
  color: [number, number, number];
  /** 0..~1.4: the aura shakes (a colour rise). */
  shake: number;
  /** 0..1: the flash of a colour rise. */
  burst: number;
};

const VERT = /* glsl */ `
void main() {
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const FRAG = /* glsl */ `
precision highp float;
uniform sampler2D uMask;
uniform vec2 uRes;
uniform vec3 uCover;
uniform vec3 uM0;
uniform vec3 uM1;
uniform float uTime;
uniform float uAlpha;
uniform float uShake;
uniform float uBurst;
uniform vec3 uColor;
uniform float uThrow;
uniform float uSplash;
uniform vec2 uCen;
uniform float uSpread;
uniform float uRim;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p = p * 2.03 + vec2(1.7, 9.2);
    a *= 0.5;
  }
  return v;
}
vec2 toR(vec2 v) {
  return vec2(dot(uM0, vec3(v, 1.0)), dot(uM1, vec3(v, 1.0)));
}
vec3 maskR(vec2 r) {
  vec2 uv = r / vec2(${VIDEO_W}.0, ${VIDEO_H}.0);
  if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) return vec3(0.0);
  return texture2D(uMask, uv).rgb;
}
vec3 maskAt(vec2 v) {
  return maskR(toR(v));
}

void main() {
  vec2 c = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  vec2 v = (c - uCover.yz) / uCover.x;
  float t = uTime;
  float sh = uShake;
  // the shake: the whole aura trembles
  v += sh * vec2(sin(t * 61.0) * 5.0 + sin(t * 37.0) * 3.0, cos(t * 53.0) * 3.5);

  // v9 (owner 2026-12-18, the pachinko-hero reference): no rising flames. A slow, organic glow of
  // the colour around the weapon: its edge wobbles gently (low-frequency noise on a slow clock),
  // a little drift upward, soft falloff, a slow breath, and a slow inner variation.
  float turb = 1.0 + sh * 0.6 + uBurst * 0.5;
  vec3 m = maskAt(v);
  float fit = 1.0 - uThrow;
  float body = m.r * fit;
  float tt = t * 0.32;
  vec2 wob = vec2(fbm(v * 0.005 + vec2(tt, 0.0)) - 0.5, fbm(v * 0.005 + vec2(3.1, tt * 0.8)) - 0.5) * 46.0 * turb * uSpread;
  vec2 r0 = toR(v + wob + vec2(0.0, 12.0));
  // uSpread (per weapon, 1 = the spear): how far the glow reaches beyond the mask
  float grown = maskR(uCen + (r0 - uCen) / (1.0 + 0.55 * uSpread)).b;
  float wide = maskR(uCen + (r0 - uCen) / (1.0 + 0.9 * uSpread)).b;
  float env = max(max(maskR(r0).b, grown * 0.85), wide * 0.5);
  float layer = fbm(v * 0.011 + vec2(0.0, -tt * 0.7));
  float soft = smoothstep(0.02, 0.62, env);
  float breath = 0.9 + 0.1 * sin(t * 1.9);
  float dens = soft * (0.62 + 0.38 * layer) * breath;
  float hi = smoothstep(0.6, 1.0, env) * (0.5 + 0.5 * layer);
  // the weapon glows from inside in the aura's colour (not an edge glow)
  float flick = 0.92 + 0.08 * sin(t * 1.9 + 1.0);
  float inner = body * 0.3 * flick;

  // the rise: fragments of the aura fly outward from the weapon (scaled-out samples, broken up)
  float sp = 0.0;
  if (uSplash < 0.7) {
    float k = uSplash / 0.7;
    vec2 r = toR(v);
    float e = 1.25 + 2.6 * (1.0 - pow(1.0 - k, 2.5));
    vec2 rs = uCen + (r - uCen) / e;
    float fb = maskR(rs).b;
    float blobs = smoothstep(0.55, 0.75, fbm(rs * 0.045 + 7.0));
    float streak = smoothstep(0.6, 0.95, noise(vec2(atan(r.y - uCen.y, r.x - uCen.x) * 9.0, 3.0)));
    // only outside the aura's own body: the pieces fly off it
    sp = fb * max(blobs, streak * 0.6) * pow(1.0 - k, 1.4) * fit * (1.0 - smoothstep(0.2, 0.7, m.b));
  }

  float a = max(dens * 0.85, sp);
  // on the weapon itself only its inner glow: the aura stays around it, never over it
  a = mix(a, inner, smoothstep(0.1, 0.6, body));

  // uRim (owner 2026-12-23, the bow): a crisp look instead of a soft colour haze. The weapon's
  // outline is the brightest thing (pure white), and around it a dense, short glow of the colour.
  float rimW = 0.0;
  if (uRim > 0.5) {
    vec2 r = toR(v);
    vec2 rw = toR(v + wob * 0.12);
    float nb = 0.0, mn = 1.0, g = 0.0;
    for (int i = 0; i < 8; i++) {
      float ang = float(i) * 0.7853982;
      vec2 d = vec2(cos(ang), sin(ang));
      float s1 = maskR(r + d * 2.5).r;
      nb = max(nb, s1);
      mn = min(mn, s1);
      g += maskR(rw + d * 7.0).r * 0.4 + maskR(rw + d * 15.0).r * 0.35 + maskR(rw + d * 26.0).r * 0.25;
    }
    g /= 8.0;
    rimW = clamp((nb - mn) * 1.6, 0.0, 1.0) * fit * (0.9 + 0.1 * flick);
    float glow = smoothstep(0.0, 0.3, g) * (1.0 - body) * (0.8 + 0.2 * layer) * breath;
    a = max(max(glow * 0.95, inner), sp);
    a = max(a, rimW);
  }
  a = clamp(a * (1.0 + uBurst * 0.4), 0.0, 1.0) * uAlpha;

  // colour: deep and saturated; the strands and the weapon's inside run brighter, a white only
  // in the strands' hearts and the rise's flash
  vec3 deep = uColor * 0.78;
  vec3 col = mix(deep, uColor, clamp(layer * 0.7 + hi, 0.0, 1.0));
  col = mix(col, vec3(1.0), clamp(hi * 0.35 + uBurst * 0.5 + sp * 0.3, 0.0, 1.0));
  col = mix(col, mix(uColor, vec3(1.0), 0.35), clamp(inner * 1.6, 0.0, 1.0));
  col = mix(col, vec3(1.0), rimW);
  // mostly covering (dense colour), a little additive on the bright strands
  gl_FragColor = vec4(min(col * a * (1.0 + hi * 0.3), vec3(1.0)), a * (0.92 - hi * 0.15));
}
`;

// The weapon (allySummonKinds): its mask and screen tracks; the spear's by default. Read once
// when the aura mounts (the cut keys it per showing).
type Props = {
  className?: string;
  driver: () => AuraFrame | null;
  mask?: string;
  track?: AuraTrack;
  shotTrack?: ShotTrack;
  /** How far the glow reaches beyond the mask (1 = the spear's). */
  spread?: number;
  /** A white outline and a short dense colour glow (owner 2026-12-23: every weapon); false = the
   *  old soft haze. */
  rim?: boolean;
  /** The weapon stays put while its shot clip plays (the bow): the aura keeps fitting it and
   *  fades only with the driver's alpha (auraOut), instead of letting go within three frames. */
  holdOnShot?: boolean;
};

export default function SpearAura({ className, driver, mask: maskSrc = MASK, track = SPEAR_AURA_TRACK, shotTrack = SPEAR_THROW_TRACK, spread = 1, rim = true, holdOnShot = false }: Props) {
  const artRef = useRef({ maskSrc, track, shotTrack, spread, rim, holdOnShot });
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const driverRef = useRef(driver);

  useEffect(() => {
    driverRef.current = driver;
  }, [driver]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas, alpha: true, premultipliedAlpha: true, antialias: false });
    } catch {
      return; // no WebGL: the cut plays without the aura
    }
    renderer.setClearColor(0x000000, 0);
    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const art = artRef.current;
    // the mask's centre (video px; the rise's fragments fly out from it)
    const mask = new THREE.TextureLoader().load(art.maskSrc, (tex) => {
      const img = tex.image as HTMLImageElement;
      const cw = 222, ch = 111;
      const c2 = document.createElement("canvas");
      c2.width = cw; c2.height = ch;
      const g2 = c2.getContext("2d");
      if (!g2) return;
      g2.drawImage(img, 0, 0, cw, ch);
      const px = g2.getImageData(0, 0, cw, ch).data;
      let sw = 0, sx = 0, sy = 0;
      for (let y = 0; y < ch; y++)
        for (let x = 0; x < cw; x++) {
          const wgt = px[(y * cw + x) * 4 + 1];
          sw += wgt; sx += wgt * x; sy += wgt * y;
        }
      if (sw > 0) uniforms.uCen.value.set(((sx / sw + 0.5) * VIDEO_W) / cw, ((sy / sw + 0.5) * VIDEO_H) / ch);
    });
    mask.colorSpace = THREE.NoColorSpace;
    mask.generateMipmaps = false;
    mask.minFilter = THREE.LinearFilter;
    mask.flipY = false;
    const uniforms = {
      uMask: { value: mask },
      uRes: { value: new THREE.Vector2(1, 1) },
      uCover: { value: new THREE.Vector3(1, 0, 0) },
      uM0: { value: new THREE.Vector3(1, 0, 0) },
      uM1: { value: new THREE.Vector3(0, 1, 0) },
      uTime: { value: 0 },
      uAlpha: { value: 0 },
      uShake: { value: 0 },
      uBurst: { value: 0 },
      uThrow: { value: 0 },
      uSplash: { value: 9 },
      uCen: { value: new THREE.Vector2(VIDEO_W / 2, VIDEO_H / 2) },
      uColor: { value: new THREE.Vector3(1, 1, 1) },
      uSpread: { value: art.spread },
      uRim: { value: art.rim ? 1 : 0 },
    };
    const material = new THREE.ShaderMaterial({
      uniforms,
      vertexShader: VERT,
      fragmentShader: FRAG,
      blending: THREE.NoBlending,
      depthTest: false,
      depthWrite: false,
    });
    const geometry = new THREE.PlaneGeometry(2, 2);
    scene.add(new THREE.Mesh(geometry, material));

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const w = Math.max(1, Math.round(rect.width * dpr));
      const h = Math.max(1, Math.round(rect.height * dpr));
      renderer.setSize(w, h, false);
      uniforms.uRes.value.set(w, h);
      // the same framing as the video's object-fit: cover
      const s = Math.max(w / VIDEO_W, h / VIDEO_H);
      uniforms.uCover.value.set(s, (w - VIDEO_W * s) / 2, (h - VIDEO_H * s) / 2);
    };
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    resize();

    const { first, last, m } = art.track;
    let raf = 0;
    let blank = false;
    // a colour rise shows as the burst jumping up: note when (the fragments' clock)
    let lastBurst = 0;
    let riseAt = -99;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const d = driverRef.current();
      if (!d || d.alpha <= 0.001) {
        if (!blank) {
          renderer.clear();
          blank = true;
        }
        return;
      }
      blank = false;
      let at: (j: number) => number;
      if (d.throwClip !== undefined) {
        const { len, m: tm } = art.shotTrack;
        const f = Math.min(Math.max(d.frame, 0), len - 1);
        const i0 = Math.min(Math.floor(f), len - 2);
        const k = f - i0;
        const base = d.throwClip * len + i0;
        at = (j) => tm[base * 6 + j] * (1 - k) + tm[(base + 1) * 6 + j] * k;
      } else {
        const f = Math.min(Math.max(d.frame, first), last);
        const i0 = Math.min(Math.floor(f), last - 1) - first;
        const k = f - first - i0;
        at = (j) => m[i0 * 6 + j] * (1 - k) + m[(i0 + 1) * 6 + j] * k;
      }
      uniforms.uM0.value.set(at(0), at(1), at(2));
      uniforms.uM1.value.set(at(3), at(4), at(5));
      uniforms.uTime.value = d.time;
      // thrown, the aura (fitted to the hover pose) lets go of the spear within three frames
      const letGo = d.throwClip !== undefined && !art.holdOnShot;
      uniforms.uAlpha.value = letGo ? d.alpha * Math.max(0, 1 - d.frame / 3) : d.alpha;
      uniforms.uShake.value = d.shake;
      uniforms.uBurst.value = d.burst;
      if (d.burst > lastBurst + 0.25) riseAt = d.time;
      lastBurst = d.burst;
      uniforms.uSplash.value = d.time - riseAt;
      uniforms.uThrow.value = letGo ? 1 : 0;
      uniforms.uColor.value.set(...d.color);
      renderer.render(scene, camera);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
      geometry.dispose();
      material.dispose();
      mask.dispose();
      renderer.dispose();
    };
  }, []);

  return <canvas ref={canvasRef} className={className} />;
}
