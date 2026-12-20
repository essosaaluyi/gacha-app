"use client";

// PROVISIONAL — the enemy's defense challenge cut. Replaces the electricity
// struggle on the payoff game.
// v4 (owner 2026-12-15): the summon is Codex's 3D cut (SummonStudio13,
// Turn-01-Elias, MONOLITH WALL) re-rendered with the camera pulled back and the
// wall landing in front of the enemy. Over its last frame the screen dims and
// a big, heavy "BREAK THE / MONOLITH WALL!!!" lands with the BREAK CHANCE row
// of card icons under it.
//   intro   video -> dim -> title -> meter. The deal waits for it.
//   held    stays up (video frozen on its last frame) while the hand flips.
//   result  third flip: closes the cut at once (v7: the cut ends on the title).
// Timing lives in the CSS module; the phase lengths in defenseChallengeStore.

import { useEffect, useRef, useState } from "react";
import {
  DEFENSE_CHALLENGE_INTRO_MS,
  getDefenseChallengeState,
  hideDefenseChallenge,
  holdDefenseChallenge,
  subscribeDefenseChallenge,
} from "@/lib/battle-pixi/state/defenseChallengeStore";
import styles from "./DefenseChallengeCut.module.css";
import TitleTwinkle from "./TitleTwinkle";

// Star glints on BREAK THE / WALL BARRIER (owner 2026-12-18: the baked glitter stood still), % of
// the 2120x860 title canvas, at letter corners on both lines.
const TWINKLE: [number, number][] = [
  [22, 28], [38, 42], [52, 27], [66, 30], [75, 41],
  [12, 47], [26, 62], [40, 46], [55, 61], [70, 47], [86, 60],
];

const ART = "/images/battle-assets/defense-challenge";
// v3 (owner 2026-12-15): Codex's card reveal kept as is; the open card stays where it stands
// and the 3x wall grows out of it, lands front-left of the enemy turned diagonally left, the
// camera stops at that framing, one short small quake. No halo/glint/ring FX; frame 121 patched.
// v4 video: as v3 (same landing frame) plus a light burst when the wall comes out of the card —
// the card face and the wall flash white, warm floor glow, white flash light, the card sparks.
// Per wall (owner 2026-12-17): the stone Monolith Wall, or the glass PRISM VEIL (Codex's card 3,
// same cut: front_wall6.py WALL=glass).
const VIDEO = {
  stone: "/videos/battle-assets/defense-summon-monolith-wall.v9.mp4",
  glass: "/videos/battle-assets/defense-summon-prism-veil.v1.mp4",
  // 2026-12-18: Codex's STAR AEGIS shield (card 1), a little smaller and hovering (WALLK 2.6, WALLZ -0.16)
  shield: "/videos/battle-assets/defense-summon-star-aegis.v1.mp4",
} as const;
const POSTER = {
  stone: `${ART}/summon-monolith-poster.v9.webp`,
  glass: `${ART}/summon-prism-veil-poster.v1.webp`,
  shield: `${ART}/summon-star-aegis-poster.v1.webp`,
} as const;
// v6 (owner 2026-12-15): the title burns. Layers from tools/slotfx/build-title-fire-anim.cjs,
// all on one 2120x860 canvas so they stack: a looping fire sprite sheet (4x4 frames; white =
// blue electric fire, red = fire), the letters with their gold/magenta outline, and the ODDS
// row unlit / all lit (each lit card is revealed by clipping, one after another).
// PROVISIONAL colour rule (owner not yet decided): red from level 4, else white.
const fireTitle = (level: number) => {
  const theme = level >= 4 ? "red" : "white";
  const art = (part: string) => `${ART}/wall-barrier-anim-${part}-${theme}.v1.webp`;
  return { theme, fire: art("fire"), title: art("title"), oddsOff: art("odds-off"), oddsOn: art("odds-on") };
};
// The five card slots on that canvas, as % of its width: slot i spans CARD_EDGES[i]..[i+1].
const CARD_EDGES = [62.5, 67.74, 72.83, 77.92, 83.07, 88.49];
const CARDS = CARD_EDGES.slice(0, 5).map((left, i) => ({
  clip: `inset(67.4% ${(100 - CARD_EDGES[i + 1]).toFixed(2)}% 13.4% ${left}%)`,
  x: `${((left + CARD_EDGES[i + 1]) / 2).toFixed(2)}%`,
}));
const SPARKS = Array.from({ length: 18 }, (_, i) => ({
  angle: (i * 360) / 18 + (i % 3) * 7,
  dist: 26 + ((i * 37) % 22),
  delay: (i % 4) * 0.03,
}));

export default function DefenseChallengeCut() {
  const [cut, setCut] = useState(getDefenseChallengeState());
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => subscribeDefenseChallenge(() => setCut({ ...getDefenseChallengeState() })), []);

  // The video element stays mounted (preloaded) so the lever starts it at once.
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (cut.showing && cut.phase === "intro") {
      video.currentTime = 0;
      void video.play().catch(() => {
        // Autoplay refused: the first frame stays; the title still plays.
      });
    } else if (!cut.showing) {
      // Park on the first frame so the next lever never flashes the old wall.
      video.pause();
      video.currentTime = 0;
    }
  }, [cut.showing, cut.phase, cut.token]);

  useEffect(() => {
    if (!cut.showing) return;
    if (cut.phase === "intro") {
      const timer = window.setTimeout(() => holdDefenseChallenge(cut.token), DEFENSE_CHALLENGE_INTRO_MS);
      return () => window.clearTimeout(timer);
    }
    // v7 (owner 2026-12-15): the cut ends on the title — nothing plays after it (no wall
    // break, no BREAK!!/BLOCKED... text). The third flip just closes it; the ally's attack
    // card cut is meant to follow on the next lever.
    if (cut.phase === "result") hideDefenseChallenge(cut.token);
  }, [cut.showing, cut.phase, cut.token]);

  return (
    <div
      className={styles.cut}
      data-showing={cut.showing}
      data-phase={cut.phase}
      data-success={cut.success}
      aria-hidden={!cut.showing}
      aria-label="Break the Monolith Wall"
    >
      <div className={styles.stage}>
        <video
          ref={videoRef}
          className={styles.video}
          src={VIDEO[cut.wall]}
          poster={POSTER[cut.wall]}
          muted
          playsInline
          preload="auto"
        />
        {cut.showing && (
          <div key={cut.token} className={styles.layers}>
            <div className={styles.dim} />

            <div className={styles.titleExit}>
              <FireTitle level={cut.level} />
              <div className={styles.sparks} aria-hidden="true">
                {SPARKS.map((s, i) => (
                  <span
                    key={i}
                    style={{ "--a": `${s.angle}deg`, "--d": `${s.dist}cqw`, "--sd": `${s.delay}s` } as React.CSSProperties}
                  />
                ))}
              </div>
            </div>

            <div className={styles.flash} />
          </div>
        )}
      </div>
    </div>
  );
}

/** The burning title: letters slam, the fire catches and keeps looping, then the ODDS row
 *  slides in and its cards light one at a time (level 5 holds a beat before the last one). */
function FireTitle({ level }: { level: number }) {
  const lv = Math.max(1, Math.min(5, Math.round(level)));
  const art = fireTitle(lv);
  return (
    <div
      className={styles.fireTitle}
      data-theme={art.theme}
      role="img"
      aria-label={`BREAK THE WALL BARRIER — ODDS ${lv}`}
    >
      <div className={styles.fireLoop} style={{ backgroundImage: `url(${art.fire})` }} />
      <div className={styles.ignite} />
      <div className={styles.letters}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={art.title} alt="" draggable={false} />
        <div className={styles.shine} style={{ "--src": `url(${art.title})` } as React.CSSProperties} />
        <TitleTwinkle spots={TWINKLE} delay="calc(var(--t) + 0.9s)" tint="var(--hot)" />
      </div>
      <div className={styles.odds}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={art.oddsOff} alt="" draggable={false} />
        {CARDS.slice(0, lv).map((card, i) => (
          <div
            key={i}
            className={i === 4 ? styles.cardFinal : styles.card}
            style={{ "--i": i, "--x": card.x } as React.CSSProperties}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={art.oddsOn} alt="" draggable={false} style={{ clipPath: card.clip }} />
            <span />
          </div>
        ))}
      </div>
    </div>
  );
}
