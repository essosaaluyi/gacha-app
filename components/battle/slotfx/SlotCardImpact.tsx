"use client";

import { useCallback, useEffect, useState } from "react";
import type { CSSProperties } from "react";
import { createPortal } from "react-dom";
import { getBarChanceState } from "@/lib/battle-pixi/state/barChanceStore";
import { keepClearOfTableCards } from "@/components/battle/tableCards";
import { tableShakeOffset } from "@/components/battle/tableShake";
import { addBolt, drawSpread, noStrokes, planSpread, type Box, type Knot, type Point, type Spread, type SpreadSize, type Strokes } from "./lightningSpread";
import { useCabinetPlace } from "./SlotCabinetLights";
import { SLOT_FX, landingTier } from "./slotFxStore";
import css from "./SlotCardImpact.module.css";

// PROVISIONAL — see slotFxStore.ts.
//
// What a card does to its slot as it is set down, taken from what a slot
// machine does when a telling symbol stops: the frame of the slot blinks fast,
// and thin electricity crawls round the card in small quick jumps.
//
// The rare ones go further. A Chance on the target, or the second or third
// Chance of a hand, turns the card's colours inside out for an instant and
// sends its electricity out over the table round it. An
// Attack on the target whose roll was won does the same, most of the time,
// in red and black.
//
// It is drawn on the card's own outline as the table shows it (the stage sends
// the four corners of the landed card), so it lies on the table with the card
// rather than standing in front of it. The light and the bolts stop at the edge
// of every card on the table (tableCards.ts): a card is always in front. Only
// the instant of inverted colour is drawn on the card, being the card itself.
// Decoration only: it reads the landing the stage already announces and
// changes nothing.

/** The Pixi stage the table cards are drawn on. */
const STAGE_W = 1200;
const STAGE_H = 500;
/** The table's felt on that stage; a spread runs past it. */
const TABLE: Box = { left: 60, top: 110, right: 1140, bottom: 350 };
/** The electricity is redrawn this often: it must jump, not flow smoothly. */
const JUMP_MS = 46;

type Spec = { colour: string; arcs: number; ms: number; slow?: boolean };

/** How the slot's frame answers each card, loudest first. A card not here (Empty) shows nothing. */
const IMPACT: Record<string, Spec> = {
  AttackHit: { colour: "#ff4a2a", arcs: 7, ms: 950 },
  Chance: { colour: "#9a4dff", arcs: 8, ms: 1000 }, // owner 2026-11-29: purple, with the black and white bolts
  Bar: { colour: "#ffd24a", arcs: 5, ms: 820 },
  Attack: { colour: "#ff4a2a", arcs: 3, ms: 620 },
  Defense: { colour: "#4fb8ff", arcs: 0, ms: 420 },
  Coin: { colour: "#ffc23a", arcs: 0, ms: 1000, slow: true },
  Reply: { colour: "#b77bff", arcs: 0, ms: 1000, slow: true },
};

/** A colour of a spread. A dark one is drawn over the table rather than added to its light. */
type Ink = { glow: string; core: string; dark?: boolean };
type SpreadName = "chance" | "blood";
// the rim a little brighter than the table glass, or a black bolt vanishes on it
const BLACK_BOLT: Ink = { glow: "#5a1896", core: "#000000", dark: true };
const WHITE_BOLT: Ink = { glow: "#b8a4ff", core: "#ffffff" };
const PURPLE_BOLT: Ink = { glow: "#8f2bff", core: "#dcc6ff" };
const SPREADS: Record<SpreadName, { inks: Ink[]; bolts: number; flip: boolean }> = {
  // Owner 2026-11-29: black, white and purple electricity, mostly black — black bolts with a dark violet rim,
  // a few white ones, a touch of purple (was pink and violet)
  chance: { inks: [BLACK_BOLT, WHITE_BOLT, BLACK_BOLT, PURPLE_BOLT, BLACK_BOLT], bolts: 6, flip: true },
  blood: { inks: [{ glow: "#ff1a0a", core: "#fff2ec" }, { glow: "#e0100a", core: "#070002", dark: true }], bolts: 5, flip: false },
};
/**
 * A Chance on the target throws a much bigger spread (owner 2026-11-29: the electricity larger, spreading
 * further): three full strikes, out to and past the table's edge, thicker, nearly twice the bolts.
 */
const CHANCE_ON_TARGET: { bolts: number; size: SpreadSize } = {
  // owner 2026-11-29 (again): fat and rounded looked bad; thin and spiky
  // owner 2026-11-30: it lagged; two strikes of nine bolts, not three of thirteen
  bolts: 9, size: { strikes: 2, again: 0.8, reach: [0.95, 1.3], width: 0.6, gapMs: 420, spiky: true },
};
/** Any other Chance spread (the second or third Chance of a hand): the same thin, spiky bolts, nearer the card. */
const CHANCE_SPREAD: SpreadSize = { strikes: 2, again: 0.35, reach: [0.5, 0.8], width: 0.6, gapMs: 300, spiky: true };
/** How often an Attack on its target whose roll was won shows the red and black. */
const BLOOD_ODDS = 0.7;

type Struck = {
  name: SpreadName; plan: Spread; born: number;
  /** This frame's bolts, one drawing per colour. */
  strokes: Strokes[];
};
/** shade: black electricity crawling with the coloured (owner 2026-11-30: an Attack on its target, red and black). */
type Impact = { key: number; symbol: string; corners: Point[]; arcs: Strokes; shade?: Strokes; spread: Struck | null };
/** The cards whose crawling electricity is part black, and the black's rim. */
const SHADED: Record<string, string> = { AttackHit: "#4a0404" };
type Landed = { symbol?: string; onTarget?: boolean; quad?: number[]; chanceCount?: number; attackWon?: boolean; settledCount?: number };
/**
 * Owner 2026-11-29: these light their slot's frame only once all three cards of the hand show the same one (three
 * Replies, three Coins, three Defenses), on all three frames together. Alone they decide nothing, and a frame
 * lighting at every one of them made the table busy. An Attack still lights its frame on its own: it is rolled.
 */
const MATCH_ONLY = new Set(["Coin", "Reply", "Defense"]);

const between = (low: number, high: number) => low + Math.random() * (high - low);

// ---- Sparks (owner 2026-11-29: the electricity should hit something: sparks flying where it strikes) ----------
// Where each bolt of a spread runs out, and off the card's corners as it strikes, a burst of sparks flies on
// the way the bolt was going (a few kick back the other way), falls, and skips once off the table. Drawn on a
// canvas of their own over the bolts, in the cabinet stage's pixels, frame by frame rather than in the bolts'
// coarse jumps.
type Spark = { x: number; y: number; vx: number; vy: number; floor: number; age: number; life: number; colour: string; w: number; bounced: boolean };
const SPARK_COLOURS: Record<"chance" | "blood", string[]> = {
  chance: ["#ffffff", "#ffffff", "#e9dfff", "#b98cff"],
  blood: ["#fff3e0", "#ffb26b", "#ff5a2a"],
};
const SPARK_GRAVITY = 1800; // cabinet px / s²
/** At most this many sparks in the air (owner 2026-11-30: the Chance lagged). */
const SPARK_MAX = 160;
const sparks: Spark[] = [];
let sparkCanvas: HTMLCanvasElement | null = null;
let sparkFrame = 0;
let sparkLast = 0;

function sparkTick(now: number) {
  const dt = Math.min(0.05, (now - sparkLast) / 1000);
  sparkLast = now;
  const g = sparkCanvas?.getContext("2d");
  if (!sparkCanvas || !g) { sparks.length = 0; sparkFrame = 0; return; }
  g.clearRect(0, 0, sparkCanvas.width, sparkCanvas.height);
  g.globalCompositeOperation = "lighter";
  g.lineCap = "round";
  const drag = Math.exp(-dt * 2.6);
  for (let index = sparks.length - 1; index >= 0; index -= 1) {
    const spark = sparks[index];
    spark.age += dt * 1000;
    if (spark.age >= spark.life) { sparks.splice(index, 1); continue; }
    spark.vx *= drag;
    spark.vy = spark.vy * drag + SPARK_GRAVITY * dt;
    spark.x += spark.vx * dt;
    spark.y += spark.vy * dt;
    // it skips once off the table, then dies on the second touch
    if (spark.y > spark.floor && spark.vy > 0) {
      if (spark.bounced) { spark.life = Math.min(spark.life, spark.age + 60); spark.vy = 0; spark.y = spark.floor; }
      else { spark.bounced = true; spark.y = spark.floor; spark.vy *= -between(0.25, 0.45); spark.vx *= 0.55; }
    }
    const fade = 1 - (spark.age / spark.life) ** 2;
    const tail = 0.022;
    // a wide faint stroke under a thin bright one, for the glow (a canvas shadow blur cost too much)
    g.strokeStyle = spark.colour;
    g.beginPath();
    g.moveTo(spark.x, spark.y);
    g.lineTo(spark.x - spark.vx * tail, spark.y - spark.vy * tail);
    g.globalAlpha = fade * 0.25;
    g.lineWidth = spark.w * 3.2;
    g.stroke();
    g.globalAlpha = fade;
    g.lineWidth = spark.w * (0.4 + 0.6 * fade);
    g.stroke();
  }
  g.globalAlpha = 1;
  sparkFrame = sparks.length ? requestAnimationFrame(sparkTick) : 0;
  if (!sparks.length) g.clearRect(0, 0, sparkCanvas.width, sparkCanvas.height);
}

/** A burst of count sparks at a point, flying on along heading (radians, screen), a few kicking back. */
function throwSparks(at: Point, heading: number, count: number, colours: string[], power = 1) {
  if (!sparkCanvas || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
  for (let index = 0; index < count && sparks.length < SPARK_MAX; index += 1) {
    const back = Math.random() < 0.25;
    const angle = (back ? heading + Math.PI : heading) + between(-1.25, 1.25);
    const speed = between(280, 880) * power * (back ? 0.6 : 1);
    sparks.push({
      x: at.x, y: at.y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - between(80, 260) * power,
      floor: at.y + between(18, 70), age: 0, life: between(320, 760), bounced: false,
      colour: colours[Math.floor(Math.random() * colours.length)], w: between(1.2, 2.6),
    });
  }
  if (!sparkFrame) { sparkLast = performance.now(); sparkFrame = requestAnimationFrame(sparkTick); }
}

/** The outline pushed out from the card's middle, so the light stands on the slot's frame. */
function grown(corners: Point[], by: number): Point[] {
  const cx = corners.reduce((sum, p) => sum + p.x, 0) / corners.length;
  const cy = corners.reduce((sum, p) => sum + p.y, 0) / corners.length;
  return corners.map((p) => ({ x: cx + (p.x - cx) * by, y: cy + (p.y - cy) * by }));
}

/** A point a given way round the outline, with the direction that leads away from the card. */
function onOutline(corners: Point[], lengths: number[], total: number, at: number) {
  let left = (((at % 1) + 1) % 1) * total;
  let edge = 0;
  while (left > lengths[edge] && edge < corners.length - 1) { left -= lengths[edge]; edge += 1; }
  const a = corners[edge];
  const b = corners[(edge + 1) % corners.length];
  const t = lengths[edge] === 0 ? 0 : left / lengths[edge];
  const dx = (b.x - a.x) / (lengths[edge] || 1);
  const dy = (b.y - a.y) / (lengths[edge] || 1);
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, nx: dy, ny: -dx };
}

/** One showing of the electricity on the card: short jagged runs along the outline, some with a spur. */
function crackle(corners: Point[], count: number): Strokes {
  const strokes = noStrokes();
  const lengths = corners.map((p, index) => {
    const next = corners[(index + 1) % corners.length];
    return Math.hypot(next.x - p.x, next.y - p.y);
  });
  const total = lengths.reduce((sum, value) => sum + value, 0);
  if (total === 0) return strokes;
  // The outline may run either way round; find which side of it is outside.
  const cx = corners.reduce((sum, p) => sum + p.x, 0) / corners.length;
  const cy = corners.reduce((sum, p) => sum + p.y, 0) / corners.length;
  const probe = onOutline(corners, lengths, total, 0.01);
  const out = (probe.x - cx) * probe.nx + (probe.y - cy) * probe.ny >= 0 ? 1 : -1;
  // Sized to the card, so it stays in proportion wherever the table is drawn.
  const unit = total / 100;
  const width = unit * 0.42;

  for (let arc = 0; arc < count; arc += 1) {
    const start = Math.random();
    const run = between(0.07, 0.2);
    const steps = Math.max(4, Math.round((run * total) / (unit * 2.2)));
    const line: Knot[] = [];
    for (let step = 0; step <= steps; step += 1) {
      const p = onOutline(corners, lengths, total, start + (run * step) / steps);
      const off = out * between(-unit * 0.6, unit * 2.4);
      line.push({ x: p.x + p.nx * off, y: p.y + p.ny * off, w: between(0.45, 1.4) });
    }
    addBolt(strokes, line, width, { hairs: Math.random() < 0.5 ? 1 : 0 });
    // Now and then a spur snaps outward from the run, thinning as it goes.
    if (Math.random() < 0.45) {
      const p = onOutline(corners, lengths, total, start + run * Math.random());
      const spur: Knot[] = [{ x: p.x, y: p.y, w: 1 }];
      for (let step = 1; step <= 3; step += 1) {
        const last = spur[step - 1];
        spur.push({
          x: last.x + out * p.nx * between(unit * 1.2, unit * 3) + between(-unit * 1.6, unit * 1.6),
          y: last.y + out * p.ny * between(unit * 1.2, unit * 3) + between(-unit * 1.6, unit * 1.6),
          w: 1 - step * 0.22,
        });
      }
      addBolt(strokes, spur, width * 0.75, { rooted: true });
    }
  }
  return strokes;
}

/** Arcs on the card itself: more while a spread is leaving it. */
const arcCount = (spec: Spec, spread: Struck | null) => (spec.arcs > 0 ? spec.arcs + (spread ? 4 : 0) : 0);

/** One frame of an impact: fresh crackle on the card, and the spread as it stands now. */
function frameOf(impact: Impact, now: number): Impact {
  const spec = IMPACT[impact.symbol];
  const count = spec ? arcCount(spec, impact.spread) : 0;
  const shaded = impact.symbol in SHADED;
  const arcs = spec && spec.arcs > 0 ? crackle(grown(impact.corners, 1.05), shaded ? Math.ceil(count / 2) : count) : impact.arcs;
  const shade = shaded && count > 0 ? crackle(grown(impact.corners, 1.07), Math.ceil(count / 2)) : undefined;
  if (!impact.spread) return { ...impact, arcs, shade };
  const { strokes } = drawSpread(impact.spread.plan, now - impact.spread.born, SPREADS[impact.spread.name].inks.length);
  return { ...impact, arcs, shade, spread: { ...impact.spread, strokes } };
}

/** A drawing of electricity, over the table: its band of colour, the paler band, the white core, the filaments. */
function Bolts({ strokes, ink, core }: { strokes?: Strokes; ink: string; core: string }) {
  if (!strokes?.core) return null;
  return (
    <g style={{ "--ink": ink, "--core": core } as CSSProperties}>
      <path d={strokes.edge} className={css.edge} />
      {strokes.hair && <path d={strokes.hair} className={css.hairEdge} />}
      <path d={strokes.inner} className={css.inner} />
      <path d={strokes.core} className={css.core} />
      {strokes.hair && <path d={strokes.hair} className={css.hairCore} />}
    </g>
  );
}

export default function SlotCardImpact() {
  const { place, anchor } = useCabinetPlace();
  const [impacts, setImpacts] = useState<Impact[]>([]);

  useEffect(() => {
    if (!place || !SLOT_FX.enabled || !SLOT_FX.cardImpact) return;
    let key = 0;
    const timers = new Set<number>();
    // the hand's landings so far, for MATCH_ONLY
    let hand: { card: string; quad?: number[] }[] = [];
    const onLanded = (event: Event) => {
      const { symbol: card = "Empty", onTarget = false, quad, chanceCount = 0, attackWon = false, settledCount = 0 } = (event as CustomEvent<Landed>).detail ?? {};
      if (settledCount <= 1) hand = [];
      hand.push({ card, quad });
      if (MATCH_ONLY.has(card)) {
        if (settledCount === 3 && hand.length === 3 && hand.every((h) => h.card === card)) {
          hand.forEach((h) => strike(h.card, false, h.quad, 0, false));
        }
        return;
      }
      strike(card, onTarget, quad, chanceCount, attackWon);
    };
    const strike = (card: string, onTarget: boolean, quad: number[] | undefined, chanceCount: number, attackWon: boolean) => {
      if (landingTier(card, onTarget, getBarChanceState().phase === "active") === "none") return;
      // An Attack that lands on its target is worth more than one that misses.
      const symbol = card === "Attack" && onTarget ? "AttackHit" : card;
      const spec = IMPACT[symbol];
      const mount = document.querySelector<HTMLElement>(".bcab-pixi-mount");
      if (!spec || !quad || quad.length < 8 || !mount) return;
      // From the table's own pixels to the cabinet's, by way of the page. A
      // table caught mid-jolt is measured where it stands at rest: these
      // layers ride the same jolt (data-table-fx), so it would count twice.
      const table = mount.getBoundingClientRect();
      const cabinet = place.stage.getBoundingClientRect();
      if (cabinet.width === 0) return;
      const scale = place.stage.offsetWidth / cabinet.width;
      const jolt = tableShakeOffset();
      const toCabinet = (x: number, y: number) => ({
        x: (table.left + (x / STAGE_W) * table.width - cabinet.left) * scale - jolt.x,
        y: (table.top + (y / STAGE_H) * table.height - cabinet.top) * scale - jolt.y,
      });
      const corners = [0, 2, 4, 6].map((index) => toCabinet(quad[index], quad[index + 1]));

      const name: SpreadName | null =
        card === "Chance" && (onTarget || chanceCount >= 2) ? "chance"
          : symbol === "AttackHit" && attackWon && Math.random() < BLOOD_ODDS ? "blood"
            : null;
      let spread: Struck | null = null;
      if (name) {
        const topLeft = toCabinet(TABLE.left, TABLE.top);
        const bottomRight = toCabinet(TABLE.right, TABLE.bottom);
        const box = { left: topLeft.x, top: topLeft.y, right: bottomRight.x, bottom: bottomRight.y };
        const look = SPREADS[name];
        // No wash of light over the felt (owner, 2026-11-17: it clouded the
        // table): the bolts and the narrow light round them only.
        spread = {
          name,
          plan: name === "chance" && onTarget
            ? planSpread(corners, box, look.inks.length, CHANCE_ON_TARGET.bolts, CHANCE_ON_TARGET.size)
            : planSpread(corners, box, look.inks.length, look.bolts, name === "chance" ? CHANCE_SPREAD : undefined),
          born: performance.now(),
          strokes: [],
        };
      }

      if (spread) {
        // sparks where each bolt and fork runs out, and off the card's corners as it strikes
        const colours = SPARK_COLOURS[spread.name];
        const k = spread.name === "chance" && onTarget ? 1 : 0.6;
        const later = (ms: number, fn: () => void) => {
          const timer = window.setTimeout(() => { timers.delete(timer); fn(); }, ms);
          timers.add(timer);
        };
        const cx = corners.reduce((sum, p) => sum + p.x, 0) / corners.length;
        const cy = corners.reduce((sum, p) => sum + p.y, 0) / corners.length;
        corners.forEach((c) => throwSparks(c, Math.atan2(c.y - cy, c.x - cx), Math.round(6 * k), colours, 0.8));
        for (const bolt of spread.plan.bolts) {
          const from = bolt.line[0], end = bolt.line[bolt.line.length - 1];
          later(bolt.delay + bolt.grow * 0.9, () => throwSparks(end, Math.atan2(end.y - from.y, end.x - from.x), Math.round(10 * k), colours));
          for (const fork of bolt.forks) {
            const fs = fork.line[0], fe = fork.line[fork.line.length - 1];
            later(bolt.delay + bolt.grow * Math.min(1, fork.at + (1 - fork.at) * 0.7),
              () => throwSparks(fe, Math.atan2(fe.y - fs.y, fe.x - fs.x), Math.round(4 * k), colours, 0.7));
          }
        }
      }

      key += 1;
      const impact = frameOf({ key, symbol, corners, arcs: noStrokes(), spread }, performance.now());
      setImpacts((list) => [...list, impact]);
      const timer = window.setTimeout(() => {
        timers.delete(timer);
        setImpacts((list) => list.filter((item) => item.key !== impact.key));
      }, Math.max(spec.ms, spread ? spread.plan.ms : 0));
      timers.add(timer);
    };
    window.addEventListener("battle:vfx-card-landed", onLanded);
    return () => {
      window.removeEventListener("battle:vfx-card-landed", onLanded);
      timers.forEach((timer) => window.clearTimeout(timer));
    };
  }, [place]);

  const sparkRef = useCallback((canvas: HTMLCanvasElement | null) => {
    sparkCanvas = canvas;
    return keepClearOfTableCards(canvas);
  }, []);

  // While anything is showing, the electricity is thrown afresh every few frames.
  const live = impacts.length > 0;
  useEffect(() => {
    if (!live) return;
    const timer = window.setInterval(() => {
      const now = performance.now();
      setImpacts((list) => list.map((impact) => frameOf(impact, now)));
    }, JUMP_MS);
    return () => window.clearInterval(timer);
  }, [live]);

  if (!SLOT_FX.enabled || !SLOT_FX.cardImpact) return null;

  const viewBox = place ? `0 0 ${place.stage.offsetWidth} ${place.stage.offsetHeight}` : "";
  const points = (list: Point[]) => list.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");

  return (
    <>
      <span ref={anchor} hidden />
      {place && createPortal(
        <>
          {/* Under the light: the card's colours turned inside out for an instant. */}
          <svg className={css.invert} viewBox={viewBox} aria-hidden="true" data-table-fx="">
            {impacts.map((impact) => impact.spread && SPREADS[impact.spread.name].flip && (
              <polygon key={impact.key} points={points(impact.corners)} className={css.flip} />
            ))}
          </svg>
          {/* The light: added to the table, round the cards but never over one. */}
          <svg ref={keepClearOfTableCards} className={css.layer} viewBox={viewBox} aria-hidden="true" data-table-fx="">
            {impacts.map((impact) => {
              const spec = IMPACT[impact.symbol];
              if (!spec) return null;
              const spread = impact.spread;
              const inks = spread ? SPREADS[spread.name].inks : [];
              return (
                <g key={impact.key} className={css.impact} style={{ "--fx": spec.colour } as CSSProperties} data-slow={spec.slow === true}>
                  {spread && (
                    <g className={css.spread}>
                      {inks.map((ink, index) => spread.strokes[index]?.halo && (
                        <path key={index} d={spread.strokes[index].halo} className={css.halo} style={{ "--ink": ink.glow } as CSSProperties} />
                      ))}
                    </g>
                  )}
                  <g className={css.blink}>
                    <polygon points={points(grown(impact.corners, 1.07))} className={css.frameGlow} />
                    <polygon points={points(grown(impact.corners, 1.07))} className={css.frameCore} />
                  </g>
                  {impact.arcs.halo && <path d={impact.arcs.halo} className={css.halo} style={{ "--ink": spec.colour } as CSSProperties} />}
                </g>
              );
            })}
          </svg>
          {/* Over the light, laid on rather than added, so the colour stays deep: the bolts themselves. */}
          <svg ref={keepClearOfTableCards} className={css.bolts} viewBox={viewBox} aria-hidden="true" data-table-fx="">
            {impacts.map((impact) => {
              const spec = IMPACT[impact.symbol];
              if (!spec) return null;
              const spread = impact.spread;
              return (
                <g key={impact.key}>
                  {spread && SPREADS[spread.name].inks.map((ink, index) => (
                    <Bolts key={index} strokes={spread.strokes[index]} ink={ink.glow} core={ink.core} />
                  ))}
                  <Bolts strokes={impact.arcs} ink={spec.colour} core="#ffffff" />
                  {impact.shade && <Bolts strokes={impact.shade} ink={SHADED[impact.symbol]} core="#000000" />}
                </g>
              );
            })}
          </svg>
          {/* Over everything: the sparks. */}
          <canvas ref={sparkRef} className={css.sparks} width={place.stage.offsetWidth} height={place.stage.offsetHeight}
            aria-hidden="true" data-table-fx="" />
        </>,
        place.stage,
      )}
    </>
  );
}
