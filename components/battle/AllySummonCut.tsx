"use client";

// PROVISIONAL — the ally's summon cut (owner 2026-12-15). See allySummonStore.
// Codex's Turn-02-R1 cut (Card 1, the spear) rendered at 2:1: pan in, the card face down,
// it opens, the spear comes out of it tip first and stops in the air, its blade toward the
// viewer (the enemy side). Then the white title "ANCIENT SPEAR!!" slams in letter by letter from
// beyond the camera into the bottom of the screen (a jolt on every hit), then catches fire. No dim.
// The CSS timeline starts when the video actually plays, so a slow load never desyncs it.
//
// Aura (owner 2026-12-15): once the spear is out it wears a white aura (SpearAura, Three.js) that
// rises white -> blue -> green -> red on the table flips, per the store's plan, shaking at each
// rise. The video is an intro (7 s, ends hovering) and a seamless 5 s hover loop, so the cut can
// stay up through the flips for as long as the game needs.
//
// Throw (owner 2026-12-15): half a second after the third flip the spear is thrown off the top right
// (one of 20 pre-rendered throws, each starting on its own phase of the hover loop, so the cut is
// seamless), the aura trailing it. Then the enemy side (Codex's Turn-01-Elias wall, mirrored like
// the defense cut): the spear hits the summoned wall. Win: the wall shatters and the DESTINY
// BATTLE badge pops out of the gap and sways. Lose: the spear is knocked back and the screen
// half-dims. The store is told (resolveAllySummon) once the result is up.

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AURA_LEVELS,
  auraLevelAfter,
  closeAllySummon,
  flipAllySummonAura,
  resolveAllySummon,
  getAllySummonState,
  subscribeAllySummon,
} from "@/lib/battle-pixi/state/allySummonStore";
import SpearAura, { type AuraFrame } from "./SpearAura";
import styles from "./AllySummonCut.module.css";

// Versioned files (public/ is cached immutably): never overwrite, bump the name.
// v5 (outputs/ally-summon-spear-v1/render_spear_v2.py with HOVER_P=5 LOCK_CAM=121 FRAME_END=240,
// the face-down fix): intro = frames 1-140, loop = frames 141-240 (the hover's period, the camera
// held still; its last second crossfades into its start).
const INTRO = "/videos/battle-assets/ally-summon-spear-intro.v5.mp4";
const LOOP = "/videos/battle-assets/ally-summon-spear-loop.v5.mp4";
const FPS = 20;
const LOOP_FIRST = 141;
const LOOP_FRAMES = 100;
// Throw v1 (outputs/ally-summon-spear-v1/throw_spear.py): 20 clips of 13 frames back to back,
// clip k starting on hover-loop frame 141 + 5k (a keyframe at every clip).
const THROW = "/videos/battle-assets/ally-summon-spear-throw.v1.mp4";
const THROW_CLIPS = 20;
const THROW_CLIP_S = 0.65;
const THROW_STEP_S = 0.25;
// The throw follows the third flip (and its aura rise) by this much (owner: half a second),
// on the next clip boundary at least THROW_LEAD_S ahead (time to seek).
const THROW_AFTER_S = 0.5;
const THROW_LEAD_S = 0.2;
// The spear has left the picture: cut to the wall.
const THROW_CUT_S = 0.47;
// The aura trails the spear and is gone as it leaves (throw clip frames).
const THROW_AURA_OUT: [number, number] = [5, 8];
// Wall hit v1 (outputs/ally-summon-spear-v1/hit/wall_hit.py): the impact at 0.3 s.
const HIT = {
  win: "/videos/battle-assets/ally-summon-spear-wall-break.v3.mp4",
  lose: "/videos/battle-assets/ally-summon-spear-wall-bounce.v3.mp4",
} as const;
// The result shows (badge / dim) this long into the hit shot; the dev demo closes at HIT_END_S.
// v3 (wall_judge.py): the defense cut v9 angle; the spear sticks at 0.3 s (black-and-white impact
// frames), 3 s of break-or-bounce tease, result at 3.35 s
const HIT_RESULT_S = { win: 3.45, lose: 3.5 } as const;
const HIT_END_S = { win: 7.2, lose: 6.0 } as const;
// The hit point in the hit video (px of 1776x888, hit.json): the badge comes out there.
const HIT_AT = { x: 504 / 1776, y: 268 / 888 };
const ART = "/images/battle-assets/ally-summon";
// From the bonus title's Blender file (v2: a cog coin behind, the letters bursting out, badge2.py).
const BADGE = `${ART}/destiny-battle-badge.v2.webp`;
const POSTER = `${ART}/ally-summon-spear-poster.v1.webp`;
// Layers from tools/slotfx/build-title-fire-anim.cjs (name=ancient-spear, plateH=360, no ODDS),
// on one 2120x560 canvas: a looping blue electric fire sprite sheet (4x4) and the white letters
// with their outline. The title is bent into a sentai-logo trapezoid (owner 2026-12-15: white,
// ends short and the middle tall; render-slot-title-f.cjs SLOTFX_TAPER=0.025 SLOTFX_ARCH=0.6).
const FIRE = `${ART}/ancient-spear-anim-fire-white.v1.webp`;
const LETTERS = `${ART}/ancient-spear-anim-title-white.v1.webp`;

// The aura comes up as the spear settles (frames 106-116) and a colour rise waits for it.
const AURA_IN: [number, number] = [106, 116];
const AURA_READY_S = 5.9;
// Spacing of rises that queue up (flips that came before the aura was ready).
const RISE_GAP_S = 0.35;
const RISE_SHAKE_S = 0.9;
// The camera shake of a rise (the whole picture; owner 2026-12-15).
const CAMERA_SHAKE_S = 0.45;
// Aura colours by level (AURA_LEVELS order: white, blue, green, red), linear RGB.
const AURA_RGB: [number, number, number][] = [
  [0.9, 0.95, 1],
  [0.02, 0.28, 1],
  [0.04, 0.85, 0.2],
  [1, 0.05, 0.03],
];
// Dev preview (store `demo`): the three table flips are simulated at these clock times (s), and
// the cut closes at DEMO_END_S unless held. In the game the flips come from the table.
const DEMO_FLIPS_S = [8.2, 9.6, 11.0];
// A cut the game forgot to close still goes.
const SAFETY_CLOSE_S = 40;

// One piece per glyph of "ANCIENT SPEAR!!": the clip polygon's x at the canvas top (two
// edges) and bottom (two edges), then the glyph's centre, all in % of the canvas. The cuts are
// vertical lines in the title's own plane (after the trapezoid warp) seen through its low camera,
// midway between letters (outputs/ally-summon-spear-v1/title/letter-cuts.cjs, same warp env).
const GLYPHS: [number, number, number, number, number, number][] = [
  [0, 25.55, 12.8, 0, 14.19, 64.14],
  [25.55, 29.94, 20.06, 12.8, 20.76, 61.71],
  [29.94, 34.61, 27.19, 20.06, 27.13, 59.37],
  [34.61, 36.24, 29.59, 27.19, 31.25, 59.37],
  [36.24, 40.98, 36.6, 29.59, 35.33, 59.37],
  [40.98, 45.8, 43.72, 36.6, 41.47, 59.37],
  [45.8, 51.81, 52.6, 43.72, 47.79, 59.37],
  [51.81, 57.54, 61.06, 52.6, 56.59, 59.37],
  [57.54, 62.27, 68.05, 61.06, 62.67, 59.37],
  [62.27, 67.01, 75.06, 68.05, 68.74, 59.37],
  [67.01, 71.74, 82.45, 75.06, 75.01, 60.03],
  [71.74, 76.1, 89.86, 82.45, 81.57, 62.46],
  [76.1, 77.52, 92.47, 89.86, 86.01, 64.1],
  [77.52, 100, 100, 92.47, 88.32, 64.95],
];

type Rise = { at: number; from: number; to: number };
type Phase = "hover" | "throw" | "hit" | "result";
type Sequence = { lastFlipAt?: number; throwAt?: number; clip: number; hitAt?: number; phase: Phase };
const LOOP_S = LOOP_FRAMES / FPS;
const newSequence = (): Sequence => ({ clip: 0, phase: "hover" });

const smooth = (x: number) => {
  const t = Math.min(Math.max(x, 0), 1);
  return t * t * (3 - 2 * t);
};

/** Dev recording: a fixed clock (s) instead of real time. */
function clockOverride(): number | undefined {
  return (window as unknown as { __allySummonClock?: number }).__allySummonClock;
}

export default function AllySummonCut() {
  const [cut, setCut] = useState(getAllySummonState());
  const [playing, setPlaying] = useState(false);
  const [looping, setLooping] = useState(false);
  const [phase, setPhase] = useState<Phase>("hover");
  // clock time the result (badge / dim) came up: its CSS animations start there (data-born, for the recorder)
  const [resultAt, setResultAt] = useState(0);
  const introRef = useRef<HTMLVideoElement>(null);
  const loopRef = useRef<HTMLVideoElement>(null);
  const throwRef = useRef<HTMLVideoElement>(null);
  const hitRef = useRef<HTMLVideoElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const seqRef = useRef<Sequence>(newSequence());
  const stageRef = useRef<HTMLDivElement>(null);
  const startRef = useRef(0);
  const risesRef = useRef<Rise[]>([]);
  const levelRef = useRef(0);
  const cutRef = useRef(cut);

  useEffect(() => subscribeAllySummon(() => setCut({ ...getAllySummonState() })), []);
  useEffect(() => {
    cutRef.current = cut;
  }, [cut]);

  const clock = useCallback(
    () => clockOverride() ?? (startRef.current ? (performance.now() - startRef.current) / 1000 : 0),
    []
  );

  useEffect(() => {
    const video = introRef.current;
    setPlaying(false);
    setLooping(false);
    setPhase("hover");
    seqRef.current = newSequence();
    startRef.current = 0;
    risesRef.current = [];
    levelRef.current = 0;
    if (!video) return;
    if (!cut.showing) {
      video.pause();
      return;
    }
    video.currentTime = 0;
    void video.play().catch(() => {
      // Autoplay refused: run the title over the poster anyway.
      startRef.current = performance.now();
      setPlaying(true);
    });
  }, [cut.showing, cut.token]);

  // A table flip: queue the aura's rise (if the plan raises it on this flip).
  useEffect(() => {
    if (!cut.showing) return;
    const level = auraLevelAfter(cut.plan, cut.flips);
    if (level <= levelRef.current) return;
    const rises = risesRef.current;
    const previous = rises.length ? rises[rises.length - 1].at + RISE_GAP_S : 0;
    rises.push({ at: Math.max(clock(), AURA_READY_S, previous), from: levelRef.current, to: level });
    levelRef.current = level;
  }, [cut.showing, cut.flips, cut.plan, clock]);

  // The third flip: the throw follows it (and its aura rise, if one is queued).
  useEffect(() => {
    if (!cut.showing || cut.flips < 3 || seqRef.current.lastFlipAt !== undefined) return;
    const rises = risesRef.current;
    seqRef.current.lastFlipAt = Math.max(clock(), rises.length ? rises[rises.length - 1].at : 0);
  }, [cut.showing, cut.flips, clock]);

  // Per frame: switch to the hover loop when the intro ends; dev flips and close; safety close.
  useEffect(() => {
    if (!cut.showing || !playing) return;
    let raf = 0;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const intro = introRef.current;
      const loop = loopRef.current;
      if (intro && loop && !looping && intro.duration && intro.currentTime >= intro.duration - 0.06) {
        setLooping(true);
        if (clockOverride() === undefined) void loop.play().catch(() => {});
      }
      const state = cutRef.current;
      const t = clock();
      // camera shake on an aura rise
      const stage = stageRef.current;
      if (stage) {
        let amp = 0;
        for (const rise of risesRef.current) {
          const age = t - rise.at;
          if (age >= 0 && age < CAMERA_SHAKE_S)
            amp = Math.pow(1 - age / CAMERA_SHAKE_S, 2) * (rise.to - rise.from >= 2 ? 1.4 : 1);
        }
        stage.style.transform = amp
          ? `translate(${((Math.sin(t * 71) * 0.6 + Math.sin(t * 43) * 0.4) * amp).toFixed(3)}cqw, ${(Math.cos(t * 59) * 0.8 * amp).toFixed(3)}cqh) scale(${(1 + 0.025 * amp).toFixed(4)})`
          : "";
      }
      const seq = seqRef.current;
      const live = clockOverride() === undefined;
      const show = (video: HTMLVideoElement | null, on: boolean) => {
        if (video) video.style.visibility = on ? "visible" : "hidden";
      };
      // pick the throw: the next hover phase at least THROW_LEAD_S ahead, once the wait is over
      if (seq.phase === "hover" && seq.throwAt === undefined && seq.lastFlipAt !== undefined && looping && loop) {
        if (t >= seq.lastFlipAt + THROW_AFTER_S - THROW_LEAD_S) {
          const lt = loop.currentTime;
          const next = Math.ceil((lt + THROW_LEAD_S) / THROW_STEP_S);
          seq.clip = next % THROW_CLIPS;
          seq.throwAt = t + (next * THROW_STEP_S - lt);
          if (throwRef.current) throwRef.current.currentTime = seq.clip * THROW_CLIP_S + 0.001;
        }
      }
      // live, the hover video itself says when its phase comes round (it runs a little apart from
      // the clock); the clock is the fallback (and the recorder's time)
      const loopAt =
        live && loop && seq.throwAt !== undefined && t >= seq.throwAt - 0.3
          ? (loop.currentTime - seq.clip * THROW_STEP_S + LOOP_S) % LOOP_S < 0.15
          : false;
      if (seq.phase === "hover" && seq.throwAt !== undefined && (t >= seq.throwAt || loopAt)) {
        seq.throwAt = Math.min(seq.throwAt, t);
        seq.phase = "throw";
        setPhase("throw");
        show(throwRef.current, true);
        show(loop, false);
        show(intro, false);
        if (live) {
          loop?.pause();
          void throwRef.current?.play().catch(() => {});
        }
      }
      if (seq.phase === "throw" && seq.throwAt !== undefined && t >= seq.throwAt + THROW_CUT_S) {
        seq.phase = "hit";
        seq.hitAt = seq.throwAt + THROW_CUT_S;
        setPhase("hit");
        show(hitRef.current, true);
        show(throwRef.current, false);
        if (live) {
          throwRef.current?.pause();
          void hitRef.current?.play().catch(() => {});
        }
      }
      if (seq.phase === "hit" && seq.hitAt !== undefined && t >= seq.hitAt + HIT_RESULT_S[state.outcome]) {
        seq.phase = "result";
        setResultAt(seq.hitAt + HIT_RESULT_S[state.outcome]);
        setPhase("result");
        resolveAllySummon(state.token);
      }
      // for the frame-stepped recorder: when each shot starts (clock s) and which throw clip
      const root = rootRef.current;
      if (root) {
        if (seq.throwAt !== undefined) root.dataset.throwAt = seq.throwAt.toFixed(4);
        root.dataset.throwClip = String(seq.clip);
        if (seq.hitAt !== undefined) root.dataset.hitAt = seq.hitAt.toFixed(4);
      }
      if (state.demo) {
        if (state.flips < 3 && t >= DEMO_FLIPS_S[state.flips]) flipAllySummonAura();
        if (!state.hold && seq.hitAt !== undefined && t >= seq.hitAt + HIT_END_S[state.outcome])
          closeAllySummon(state.token);
      } else if (!state.hold && t >= SAFETY_CLOSE_S) {
        closeAllySummon(state.token);
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [cut.showing, playing, looping, clock]);

  const auraDriver = useCallback((): AuraFrame | null => {
    const intro = introRef.current;
    const loop = loopRef.current;
    if (!intro || !startRef.current) return null;
    const seq = seqRef.current;
    if (seq.phase === "hit" || seq.phase === "result") return null;
    let frame = 1 + intro.currentTime * FPS;
    if (looping && loop) frame = LOOP_FIRST + ((loop.currentTime * FPS) % LOOP_FRAMES);
    let alpha = smooth((frame - AURA_IN[0]) / (AURA_IN[1] - AURA_IN[0]));
    let throwClip: number | undefined;
    const thrown = throwRef.current;
    if (seq.phase === "throw" && thrown) {
      throwClip = seq.clip;
      frame = Math.min(Math.max((thrown.currentTime - seq.clip * THROW_CLIP_S) * FPS, 0), 12);
      alpha = 1 - smooth((frame - THROW_AURA_OUT[0]) / (THROW_AURA_OUT[1] - THROW_AURA_OUT[0]));
    }
    const t = clock();
    let color = AURA_RGB[0];
    let shake = 0;
    let burst = 0;
    for (const rise of risesRef.current) {
      if (t < rise.at) break;
      const age = t - rise.at;
      const k = smooth(age / 0.25);
      const a = AURA_RGB[rise.from];
      const b = AURA_RGB[rise.to];
      color = [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
      const jump = rise.to - rise.from >= 2 ? 1.35 : 1;
      shake = age < RISE_SHAKE_S ? Math.pow(1 - age / RISE_SHAKE_S, 1.5) * jump : 0;
      burst = Math.exp(-age * 5) * jump;
    }
    return { frame, throwClip, time: t, alpha, color, shake, burst: Math.min(burst, 1) };
  }, [looping, clock]);

  return (
    <div
      ref={rootRef}
      className={styles.cut}
      data-showing={cut.showing}
      data-phase={phase}
      data-outcome={cut.outcome}
      data-playing={playing}
      data-closing={cut.closing}
      data-aura={AURA_LEVELS[auraLevelAfter(cut.plan, cut.flips)]}
      aria-hidden={!cut.showing}
    >
      <div ref={stageRef} className={styles.stage}>
        {cut.showing && (
          <>
            <video
              key={`loop-${cut.token}`}
              ref={loopRef}
              data-part="loop"
              className={styles.video}
              src={LOOP}
              muted
              playsInline
              loop
              preload="auto"
            />
            <video
              key={`intro-${cut.token}`}
              ref={introRef}
              data-part="intro"
              className={styles.video}
              data-hidden={looping}
              src={INTRO}
              poster={POSTER}
              muted
              playsInline
              preload="auto"
              autoPlay
              onPlaying={() => {
                if (!startRef.current) startRef.current = performance.now();
                setPlaying(true);
              }}
            />
            <video
              key={`throw-${cut.token}`}
              ref={throwRef}
              data-part="throw"
              className={`${styles.video} ${styles.later}`}
              src={THROW}
              muted
              playsInline
              preload="auto"
            />
            <video
              key={`hit-${cut.token}`}
              ref={hitRef}
              data-part="hit"
              className={`${styles.video} ${styles.later}`}
              src={HIT[cut.outcome]}
              muted
              playsInline
              preload="auto"
            />
            <SpearAura key={`aura-${cut.token}`} className={styles.aura} driver={auraDriver} />
            {phase === "result" && cut.outcome === "lose" && (
              <div key={`dim-${cut.token}`} className={styles.dim} data-born={resultAt} />
            )}
            {phase === "result" && cut.outcome === "win" && (
              <div key={`badge-${cut.token}`} className={styles.hitFrame}>
                <div
                  className={styles.badge}
                  data-born={resultAt}
                  style={{ left: `${HIT_AT.x * 100}%`, top: `${HIT_AT.y * 100}%` }}
                >
                  <span className={styles.badgeGlow} />
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={BADGE} alt="DESTINY BATTLE" draggable={false} />
                </div>
              </div>
            )}
          </>
        )}
        {cut.showing && playing && (
          <div key={cut.token} className={styles.layers}>
            <div className={styles.title} role="img" aria-label="ANCIENT SPEAR!!">
              <div className={styles.fireLoop} style={{ backgroundImage: `url(${FIRE})` }} />
              <div className={styles.ignite} />
              {GLYPHS.map(([t0, t1, b1, b0], i) => (
                <div
                  key={i}
                  className={styles.glyph}
                  style={{ "--i": i, clipPath: `polygon(${t0}% 0%, ${t1}% 0%, ${b1}% 100%, ${b0}% 100%)` } as React.CSSProperties}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={LETTERS} alt="" draggable={false} />
                </div>
              ))}
              {/* a pop of light where each letter lands (outside the clipped pieces) */}
              {GLYPHS.map(([, , , , x, y], i) => (
                <span
                  key={i}
                  className={styles.land}
                  style={{ "--i": i, left: `${x}%`, top: `${y}%` } as React.CSSProperties}
                />
              ))}
              <div className={styles.shine} style={{ "--src": `url(${LETTERS})` } as React.CSSProperties} />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
