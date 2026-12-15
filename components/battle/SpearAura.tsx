"use client";

// PROVISIONAL — the aura on the summoned spear (owner 2026-12-15), drawn with Three.js over the
// summon video. One full-frame shader: rising flame tongues and sparks around the spear's
// silhouette (a mask drawn from the 3D spear, outputs/ally-summon-spear-v1/aura5), which follows
// the spear's hover frame by frame (spearAuraTrack). Colour, shake and burst come from the cut
// (AllySummonCut) through `driver`, called once per animation frame.

import { useEffect, useRef } from "react";
import * as THREE from "three";
import { SPEAR_AURA_TRACK } from "./spearAuraTrack";
import { SPEAR_THROW_TRACK } from "./spearThrowTrack";

const MASK = "/images/battle-assets/ally-summon/spear-aura-mask.v1.webp";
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
vec3 maskAt(vec2 v) {
  vec2 r = vec2(dot(uM0, vec3(v, 1.0)), dot(uM1, vec3(v, 1.0)));
  vec2 uv = r / vec2(${VIDEO_W}.0, ${VIDEO_H}.0);
  if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) return vec3(0.0);
  return texture2D(uMask, uv).rgb;
}

void main() {
  vec2 c = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  vec2 v = (c - uCover.yz) / uCover.x;
  float t = uTime;
  float sh = uShake;
  // the shake: the whole aura trembles
  v += sh * vec2(sin(t * 61.0) * 5.0 + sin(t * 37.0) * 3.0, cos(t * 53.0) * 3.5);

  // flames rise: sample the envelope below the pixel by a noisy amount (noise stretched upward)
  float n1 = fbm(vec2(v.x * 0.03, v.y * 0.012 + t * 2.0));
  float n2 = fbm(vec2(v.x * 0.07 + 4.0, v.y * 0.03 + t * 3.6));
  float turb = 1.0 + sh * 1.4 + uBurst * 0.8;
  vec2 off = vec2((n2 - 0.5) * 10.0 * turb, (n1 * 0.75 + n2 * 0.35) * 52.0 * turb);
  vec3 m = maskAt(v);
  vec3 mf = maskAt(v + off);

  float body = m.r;
  float dens = mf.b - (1.0 - n1) * 0.45 - (1.0 - n2) * 0.2;
  float flame = smoothstep(0.05, 0.45, dens);
  float inner = smoothstep(0.2, 0.9, mf.g);
  float halo = m.b * 0.35;
  float rim = clamp(m.g * 1.3, 0.0, 1.0) * (1.0 - body);
  float a = max(flame * (0.7 + 0.3 * inner), halo);
  a = max(a, rim * 0.9);
  a *= 1.0 - body * 0.85;

  // sparks drifting up through the flames
  vec2 g = (v + vec2(0.0, t * 90.0)) / 22.0;
  vec2 id = floor(g);
  vec2 fp = fract(g) - 0.5;
  vec2 sp = vec2(hash(id + 3.1) - 0.5, hash(id + 7.7) - 0.5) * 0.6;
  float spark = smoothstep(0.13, 0.0, length(fp - sp)) * step(0.8, hash(id)) * smoothstep(0.1, 0.5, mf.b);

  // the colour outside, hotter (toward white) next to the spear and in a rise's flash
  vec3 hot = mix(uColor, vec3(1.0), 0.4);
  vec3 col = mix(uColor, hot, clamp(inner * 0.3 + rim * 0.4 + uBurst * 0.7, 0.0, 1.0));
  // a deeper band of the colour along the flames' outer edge, so the aura reads against the sky
  float edge = smoothstep(0.03, 0.14, dens) * (1.0 - smoothstep(0.14, 0.32, dens));
  col = mix(col, uColor * 0.45, edge * 0.7 * (1.0 - inner));
  a = max(a, edge * 0.85);
  a = clamp((a + spark) * (1.0 + uBurst * 0.7), 0.0, 1.0) * uAlpha;
  // a little additive: the aura glows over the sky
  gl_FragColor = vec4(min(col * a * 1.05, vec3(1.0)), a);
}
`;

type Props = { className?: string; driver: () => AuraFrame | null };

export default function SpearAura({ className, driver }: Props) {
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
    const mask = new THREE.TextureLoader().load(MASK);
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
      uColor: { value: new THREE.Vector3(1, 1, 1) },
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

    const { first, last, m } = SPEAR_AURA_TRACK;
    let raf = 0;
    let blank = false;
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
        const { len, m: tm } = SPEAR_THROW_TRACK;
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
      uniforms.uAlpha.value = d.alpha;
      uniforms.uShake.value = d.shake;
      uniforms.uBurst.value = d.burst;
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
