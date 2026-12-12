"use client";

// Time of day / weather over the battle field.
//
// In play it follows the draws: morning, day, dusk, night, each lasting
// DRAWS_PER_STAGE draws ("turns": the games-played count), then round again
// (owner 2026-12-12). Storm is kept for weather, which is to come only on
// particular cards. `?atmos=morning|day|dusk|night|storm|auto` pins a stage
// and shows the test buttons, as before.
//
// Keeps the current face-off camera and adds time of day / weather on top.
// The trick that stops it looking pasted on: it grades the battlefield as
// one composite (background render AND the characters underneath it) with a
// backdrop filter + a multiply tint, the way a LUT grade works in engines.
// Light sources (sun glow, lightning) are added afterwards with screen blend
// so they still read as light.

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  getGameCount,
  subscribeGameCount,
} from "@/lib/battle-pixi/state/battleGameStore";
import styles from "./BattleAtmosphere.module.css";

type Mode = "morning" | "day" | "dusk" | "night" | "storm";

type Preset = {
  grade: string;
  tint: string;
  tintOpacity: number;
  glow: string;
  glowOpacity: number;
  vignette: number;
  clouds: number;
  rain: number; // particle count
  // Light on the characters that follows the art's own shading: copies of the
  // character frame, filtered and screen-blended onto it (no outline glow).
  // First entry lifts the whole body a little, second adds highlights only.
  charLight: Array<{ filter: string; opacity: number }>;
  label: string;
  labelGlow: string;
};

const PRESETS: Record<Mode, Preset> = {
  // Low sun from the right: a soft peach haze, a little less contrast.
  morning: {
    grade: "brightness(1.05) saturate(0.88) contrast(0.92)",
    tint: "linear-gradient(to bottom, #ffc9a8 0%, #ffe2c4 40%, #cdd3f0 100%)",
    tintOpacity: 0.3,
    glow: "radial-gradient(50% 45% at 88% 28%, #ffe0b8, rgba(255,200,150,0.35) 45%, transparent 75%)",
    glowOpacity: 0.5,
    vignette: 0.12,
    clouds: 0.45,
    rain: 0,
    charLight: [],
    label: "朝",
    labelGlow: "#ffc58a",
  },
  day: {
    grade: "brightness(1) saturate(1) contrast(1)",
    tint: "linear-gradient(#fff, #fff)",
    tintOpacity: 0,
    glow: "radial-gradient(40% 40% at 80% 10%, #fff6d8, transparent 70%)",
    glowOpacity: 0.12,
    vignette: 0,
    clouds: 0.55,
    rain: 0,
    charLight: [],
    label: "昼",
    labelGlow: "#7fd3ff",
  },
  dusk: {
    grade: "brightness(0.86) saturate(1.3) contrast(1.14)",
    tint: "linear-gradient(to bottom, #ff7a2e 0%, #e8743c 38%, #a0587a 62%, #5b3f78 100%)",
    tintOpacity: 0.66,
    glow: "radial-gradient(45% 38% at 86% 36%, #ffb15a, rgba(255,120,40,0.4) 45%, transparent 75%)",
    glowOpacity: 0.55,
    vignette: 0.45,
    clouds: 0.4,
    rain: 0,
    // Owner 2026-11-30: no extra character light at dusk — it made them float.
    charLight: [],
    label: "夕暮れ",
    labelGlow: "#ff8a3d",
  },
  night: {
    grade: "brightness(0.74) saturate(0.6) contrast(1.08)",
    tint: "linear-gradient(to bottom, #3a4f9c 0%, #5d74b8 50%, #4a5896 100%)",
    tintOpacity: 0.66,
    // Moon high on the left: a small bright disc, its halo, and a cool
    // wash of moonlight falling across the field toward the fighters.
    glow: [
      "radial-gradient(2.2% 4.4% at 14% 11%, #ffffff 0%, #eef3ff 70%, transparent 100%)",
      "radial-gradient(14% 26% at 14% 11%, rgba(200,215,255,0.75), transparent 70%)",
      "linear-gradient(118deg, rgba(150,175,255,0.55) 0%, rgba(120,150,240,0.28) 40%, transparent 75%)",
      "radial-gradient(45% 30% at 55% 78%, rgba(140,165,255,0.35), transparent 70%)",
    ].join(", "),
    glowOpacity: 0.6,
    vignette: 0.6,
    clouds: 0.25,
    rain: 0,
    // Owner 2026-11-30: stronger at night (was 0.45 / 0.55).
    charLight: [{ filter: "brightness(0.55) saturate(0.4)", opacity: 0.65 }, { filter: "grayscale(1) contrast(2.6) brightness(0.9) sepia(1) hue-rotate(185deg) saturate(2.2)", opacity: 0.85 }],
    label: "夜",
    labelGlow: "#7f9bff",
  },
  storm: {
    grade: "brightness(0.7) saturate(0.42) contrast(1.12)",
    tint: "linear-gradient(to bottom, #4f5c74 0%, #75839a 55%, #5a6478 100%)",
    tintOpacity: 0.62,
    glow: "radial-gradient(60% 40% at 50% 0%, #c9d6ff, transparent 70%)",
    glowOpacity: 0.08,
    vignette: 0.7,
    clouds: 0.7,
    rain: 320,
    charLight: [{ filter: "brightness(0.5) saturate(0.3)", opacity: 0.3 }, { filter: "grayscale(1) contrast(2.4) brightness(0.8) sepia(0.6) hue-rotate(180deg)", opacity: 0.35 }],
    label: "嵐",
    labelGlow: "#bcd0ff",
  },
};

const AUTO_ORDER: Mode[] = ["morning", "day", "dusk", "night", "storm"];

/** The stages play moves through as it draws, and how many draws each lasts. */
const DRAW_CYCLE: readonly Mode[] = ["morning", "day", "dusk", "night"];
export const DRAWS_PER_STAGE = 5;

export function stageForDraws(draws: number): Mode {
  const step = Math.floor(Math.max(0, draws) / DRAWS_PER_STAGE);
  return DRAW_CYCLE[step % DRAW_CYCLE.length];
}
const AUTO_STEP_MS = 16000;

type Drop = { x: number; y: number; v: number; len: number };
type Mote = { x: number; y: number; v: number; r: number; spin: number; a: number; leaf: boolean };

function readParam(): string | null {
  if (typeof window === "undefined") return null;
  return new URLSearchParams(window.location.search).get("atmos");
}

// A jagged bolt from above the frame down to the horizon, with one branch.
function makeBolt(w: number, h: number, x0: number): string[] {
  const paths: string[] = [];
  const main: Array<[number, number]> = [[x0, -10]];
  let x = x0;
  let y = -10;
  const endY = h * (0.45 + Math.random() * 0.2);
  while (y < endY) {
    y += 18 + Math.random() * 26;
    x += (Math.random() - 0.5) * 46;
    main.push([x, y]);
  }
  paths.push(main.map(([px, py], i) => `${i ? "L" : "M"}${px.toFixed(1)} ${py.toFixed(1)}`).join(" "));
  const from = main[Math.floor(main.length * (0.3 + Math.random() * 0.3))];
  let bx = from[0];
  let by = from[1];
  const dir = Math.random() < 0.5 ? -1 : 1;
  const branch = [`M${bx.toFixed(1)} ${by.toFixed(1)}`];
  for (let i = 0; i < 4; i += 1) {
    bx += dir * (14 + Math.random() * 22);
    by += 14 + Math.random() * 18;
    branch.push(`L${bx.toFixed(1)} ${by.toFixed(1)}`);
  }
  paths.push(branch.join(" "));
  void w;
  return paths;
}

export default function BattleAtmosphere() {
  const [param, setParam] = useState<string | null>(null);
  const draws = useSyncExternalStore(subscribeGameCount, getGameCount, () => 0);
  const [mode, setMode] = useState<Mode>(() => stageForDraws(getGameCount()));
  const [auto, setAuto] = useState(false);
  const [labelKey, setLabelKey] = useState(0);
  const [bolt, setBolt] = useState<{ paths: string[]; key: number } | null>(null);

  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const flashRef = useRef<HTMLDivElement>(null);
  const boltRef = useRef<SVGSVGElement>(null);
  const windRef = useRef({ now: 0, target: 0 });
  const rainRef = useRef(0);
  const modeRef = useRef<Mode>(mode);
  const [charLightOn, setCharLightOn] = useState(true);
  const charLightOnRef = useRef(true);
  useEffect(() => {
    charLightOnRef.current = charLightOn;
  }, [charLightOn]);

  useEffect(() => {
    const p = readParam();
    setParam(p);
    if (!p) return;
    if (p === "auto") setAuto(true);
    else if (p in PRESETS) setMode(p as Mode);
  }, []);

  const changeMode = useCallback((next: Mode) => {
    setMode(next);
    setLabelKey((k) => k + 1);
  }, []);

  // In play (no test param) the stage follows the draw count, announcing
  // each change with its label.
  useEffect(() => {
    if (param) return;
    const next = stageForDraws(draws);
    if (next !== modeRef.current) changeMode(next);
  }, [param, draws, changeMode]);

  useEffect(() => {
    modeRef.current = mode;
    rainRef.current = PRESETS[mode].rain;
  }, [mode]);

  const gust = useCallback((ms = 3200) => {
    windRef.current.target = 1;
    window.setTimeout(() => {
      windRef.current.target = 0;
    }, ms);
  }, []);

  const strike = useCallback(() => {
    const root = rootRef.current?.parentElement;
    if (!root) return;
    const w = root.clientWidth;
    const h = root.clientHeight;
    const x0 = w * (0.15 + Math.random() * 0.7);
    setBolt({ paths: makeBolt(w, h, x0), key: Date.now() });
    const dark = modeRef.current === "night" || modeRef.current === "storm";
    const peak = dark ? 0.85 : 0.55;
    flashRef.current?.style.setProperty("--bolt-x", `${((x0 / w) * 100).toFixed(0)}%`);
    flashRef.current?.animate(
      [
        { opacity: 0 },
        { opacity: peak, offset: 0.08 },
        { opacity: 0.1, offset: 0.22 },
        { opacity: peak * 0.8, offset: 0.34 },
        { opacity: 0, offset: 1 },
      ],
      { duration: 620, easing: "ease-out" },
    );
    requestAnimationFrame(() => {
      boltRef.current?.animate(
        [
          { opacity: 0 },
          { opacity: 1, offset: 0.06 },
          { opacity: 0.15, offset: 0.25 },
          { opacity: 1, offset: 0.36 },
          { opacity: 0, offset: 1 },
        ],
        { duration: 480, easing: "ease-out" },
      );
    });
    // Small camera jolt on the whole screen — same angle, just a shake.
    root.animate(
      [
        { transform: "translate(0,0)" },
        { transform: "translate(-4px,3px)" },
        { transform: "translate(3px,-2px)" },
        { transform: "translate(-2px,1px)" },
        { transform: "translate(0,0)" },
      ],
      { duration: 320, easing: "ease-out" },
    );
  }, []);

  // Auto mode: walk the stages like a slot machine's normal-stage cycle.
  useEffect(() => {
    if (!auto) return;
    let i = 0;
    changeMode(AUTO_ORDER[0]);
    const id = window.setInterval(() => {
      i = (i + 1) % AUTO_ORDER.length;
      changeMode(AUTO_ORDER[i]);
    }, AUTO_STEP_MS);
    return () => window.clearInterval(id);
  }, [auto, changeMode]);

  // Random ambient events: storm lightning, occasional gusts in any mode.
  useEffect(() => {
    if (!param) return;
    let alive = true;
    let t: number;
    const tick = () => {
      if (!alive) return;
      const m = modeRef.current;
      if (m === "storm" && Math.random() < 0.55) strike();
      if (Math.random() < (m === "storm" ? 0.5 : 0.25)) gust(2600 + Math.random() * 2000);
      t = window.setTimeout(tick, 3500 + Math.random() * 5000);
    };
    t = window.setTimeout(tick, 2500);
    return () => {
      alive = false;
      window.clearTimeout(t);
    };
  }, [param, strike, gust]);

  // Particles: rain streaks + wind-blown dust and leaves.
  useEffect(() => {
    const canvas = canvasRef.current;
    const self = rootRef.current;
    const root = self?.parentElement; // root is display:contents; size from the screen
    if (!canvas || !self || !root) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    let w = (canvas.width = root.clientWidth);
    let h = (canvas.height = root.clientHeight);
    const drops: Drop[] = [];
    const motes: Mote[] = [];
    const newDrop = (): Drop => ({
      x: Math.random() * (w + 200) - 100,
      y: Math.random() * -h,
      v: 900 + Math.random() * 500,
      len: 14 + Math.random() * 16,
    });
    const newMote = (): Mote => ({
      x: -20 - Math.random() * 200,
      y: h * (0.35 + Math.random() * 0.6),
      v: 380 + Math.random() * 420,
      r: 1 + Math.random() * 3,
      spin: Math.random() * Math.PI,
      a: 0.35 + Math.random() * 0.4,
      leaf: Math.random() < 0.35,
    });
    // Character light: copies of each character frame laid exactly over it
    // inside its own slot (so they sit under the grade and get its colour).
    // The idle animation swaps the frame's src, so the copies follow it.
    const lights = new Map<HTMLImageElement, HTMLImageElement[]>();
    const syncCharLight = () => {
      const want = PRESETS[modeRef.current].charLight;
      const seen = new Set<HTMLImageElement>();
      root.querySelectorAll<HTMLImageElement>("img.battle-spawn-character").forEach((img) => {
        const slot = img.parentElement;
        if (!slot) return;
        seen.add(img);
        let copies = lights.get(img) ?? [];
        while (copies.length < want.length) {
          const c = document.createElement("img");
          c.alt = "";
          c.setAttribute("aria-hidden", "true");
          c.dataset.atmosLight = "";
          c.decoding = "sync";
          Object.assign(c.style, {
            position: "absolute",
            pointerEvents: "none",
            mixBlendMode: "screen",
            transition: "opacity 0.6s ease",
            opacity: "0",
          });
          slot.appendChild(c);
          copies.push(c);
        }
        while (copies.length > want.length) copies.pop()?.remove();
        lights.set(img, copies);
        const src = img.currentSrc || img.src;
        copies.forEach((c, i) => {
          if (c.src !== src) c.src = src;
          const geo = [img.offsetLeft, img.offsetTop, img.offsetWidth, img.offsetHeight];
          const key = geo.join(",");
          if (c.dataset.geo !== key) {
            c.dataset.geo = key;
            Object.assign(c.style, {
              left: `${geo[0]}px`,
              top: `${geo[1]}px`,
              width: `${geo[2]}px`,
              height: `${geo[3]}px`,
              objectFit: getComputedStyle(img).objectFit,
            });
          }
          if (c.style.filter !== want[i].filter) c.style.filter = want[i].filter;
          const op = String(charLightOnRef.current ? want[i].opacity : 0);
          if (c.style.opacity !== op) c.style.opacity = op;
        });
      });
      for (const [img, copies] of lights) {
        if (!seen.has(img) || !img.isConnected) {
          copies.forEach((c) => c.remove());
          lights.delete(img);
        }
      }
    };
    let last = performance.now();
    let raf = 0;
    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (canvas.width !== root.clientWidth || canvas.height !== root.clientHeight) {
        w = canvas.width = root.clientWidth;
        h = canvas.height = root.clientHeight;
      }
      // The background layer carries the screen's camera transform (zoom
      // and lean); follow it so the grade covers exactly what it shows.
      const bg = root.querySelector<HTMLElement>(".battle-background-layer");
      if (bg) {
        // BattleCameraCuts zooms with the separate `translate` and `scale`
        // properties, which apply before `transform` about the same origin;
        // fold them in so the grade follows the cut too.
        const cs = getComputedStyle(bg);
        const parts: string[] = [];
        if (cs.translate && cs.translate !== "none") parts.push(`translate(${cs.translate.split(" ").join(", ")})`);
        if (cs.scale && cs.scale !== "none") parts.push(`scale(${cs.scale.split(" ").join(", ")})`);
        if (cs.transform && cs.transform !== "none") parts.push(cs.transform);
        const cam = parts.length ? parts.join(" ") : "none";
        if (self.style.getPropertyValue("--atmos-cam") !== cam) {
          self.style.setProperty("--atmos-cam", cam);
          self.style.setProperty("--atmos-cam-origin", cs.transformOrigin);
        }
      }
      syncCharLight();
      const wind = windRef.current;
      wind.now += (wind.target - wind.now) * Math.min(1, dt * 1.6);
      ctx.clearRect(0, 0, w, h);

      // Rain
      const want = rainRef.current;
      while (drops.length < want) drops.push(newDrop());
      if (drops.length > want) drops.length = want;
      const slant = 0.18 + wind.now * 0.45;
      ctx.strokeStyle = "rgba(205,220,255,0.38)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (const d of drops) {
        d.y += d.v * dt;
        d.x += d.v * slant * dt;
        if (d.y > h || d.x > w + 100) Object.assign(d, newDrop(), { y: -20 });
        ctx.moveTo(d.x, d.y);
        ctx.lineTo(d.x - d.len * slant, d.y - d.len);
      }
      ctx.stroke();

      // Wind: dust, streaks and leaves only while a gust is blowing
      const wantMotes = Math.round(wind.now * 70);
      while (motes.length < wantMotes) motes.push(newMote());
      for (let i = motes.length - 1; i >= 0; i -= 1) {
        const m = motes[i];
        m.x += m.v * (0.4 + wind.now) * dt;
        m.y += Math.sin(now / 300 + m.spin) * 18 * dt;
        m.spin += dt * 6;
        if (m.x > w + 30) {
          if (motes.length > wantMotes) motes.splice(i, 1);
          else Object.assign(m, newMote());
          continue;
        }
        ctx.globalAlpha = m.a * Math.min(1, wind.now * 2);
        if (m.leaf) {
          ctx.save();
          ctx.translate(m.x, m.y);
          ctx.rotate(m.spin);
          ctx.fillStyle = modeRef.current === "dusk" ? "#c9783a" : "#6f9a3c";
          ctx.beginPath();
          ctx.ellipse(0, 0, m.r * 2.2, m.r, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        } else {
          ctx.strokeStyle = "rgba(255,250,235,0.55)";
          ctx.beginPath();
          ctx.moveTo(m.x, m.y);
          ctx.lineTo(m.x - 26 - m.r * 10, m.y);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      for (const copies of lights.values()) copies.forEach((c) => c.remove());
      lights.clear();
    };
  }, []);

  const p = PRESETS[mode];
  const btn = (label: string, on: boolean, fn: () => void) => (
    <button type="button" data-on={on} onClick={fn}>
      {label}
    </button>
  );

  return (
    <div ref={rootRef} className={styles.root} data-atmos={mode} aria-hidden="false">
      <div
        className={`${styles.layer} ${styles.grade}`}
        style={{ backdropFilter: p.grade, WebkitBackdropFilter: p.grade }}
      />
      <div className={`${styles.layer} ${styles.clouds}`} style={{ opacity: p.clouds }} />
      <div
        className={`${styles.layer} ${styles.tint}`}
        style={{ background: p.tint, opacity: p.tintOpacity }}
      />
      <div
        className={`${styles.layer} ${styles.glow}`}
        style={{ background: p.glow, opacity: p.glowOpacity }}
      />
      <div className={`${styles.layer} ${styles.vignette}`} style={{ opacity: p.vignette }} />
      <canvas ref={canvasRef} className={styles.canvas} />
      <div ref={flashRef} className={`${styles.layer} ${styles.flash}`} />
      <svg ref={boltRef} className={styles.bolt} key={bolt?.key}>
        {bolt?.paths.map((d, i) => (
          <path
            key={i}
            d={d}
            fill="none"
            stroke="#f4f8ff"
            strokeWidth={i === 0 ? 3 : 1.6}
            strokeLinejoin="round"
          />
        ))}
      </svg>
      {/* Owner 2026-12-12: no stage name in play, only on the test page. */}
      {param && labelKey > 0 && (
        <div
          key={labelKey}
          className={styles.label}
          style={{ ["--label-glow" as string]: p.labelGlow }}
        >
          {p.label}
        </div>
      )}
      {param && <div className={styles.panel}>
        {btn("朝", !auto && mode === "morning", () => { setAuto(false); changeMode("morning"); })}
        {btn("昼", !auto && mode === "day", () => { setAuto(false); changeMode("day"); })}
        {btn("夕方", !auto && mode === "dusk", () => { setAuto(false); changeMode("dusk"); })}
        {btn("夜", !auto && mode === "night", () => { setAuto(false); changeMode("night"); })}
        {btn("嵐", !auto && mode === "storm", () => { setAuto(false); changeMode("storm"); })}
        {btn("自動", auto, () => setAuto((a) => !a))}
        {btn("⚡雷", false, strike)}
        {btn("🍃風", false, () => gust())}
        {btn("キャラ光", charLightOn, () => setCharLightOn((v) => !v))}
      </div>}
    </div>
  );
}
