"use client";

import { useEffect } from "react";
import { CABINET_PRESENT_REVEAL_MS } from "@/lib/battle-pixi/presentation/cabinetManualReveal";
import { patchConfig } from "@/lib/game-config/patchConfig";
import layout from "./cabinet-a-layout.json";

/**
 * Cabinet A test play: light on the glass table, live. The still no longer paints any LED lines on the table
 * (owner 2026-11-28: remove the green / amber / violet / neon-blue lines; cab_a_web_still.py leds=none); this
 * draws light only along the parts of the glass the camera sees (cab_a_web_layout.py, ray cast through the glass).
 *
 * - the finished hand's combination (battle:cabinet3d-card type "flash", in place of the 2D burst): the 2D
 *   game's circuit burst, rebuilt on the glass: hairline right-angle traces leave each socket and run only over
 *   visible glass, never over a socket or off the table (owner: it used to run off the table)
 * Nothing runs along the old LED routes any more (owner 2026-11-28: they read as lines cut into the table), so
 * the per-card lane fire and the steady lane glow are gone; the route data stays in the layout JSON unused.
 * - the hand's target slot: its lamp glows from the set until the cards leave
 * - the next DRAW (type "exit"): all of it goes out
 * The idle charges that used to run on the table are off here: the owner wants them around the cabinet instead
 * (where exactly is still to be decided).
 * Draws on an offscreen canvas (window.__cabinetTableLights); CardDeal3D lays it on the table under the 3D
 * cards, inside the game's own stage, so the game's effects keep their place over and under it. Each frame
 * that shows anything announces "cabinet-a:table-dirty".
 */
const BOX = { x: 420, y: 730, w: 1100, h: 350 };
const TAIL_PX = 120;
/** The 2D burst's colours (reelTracePaths.ts TRACE_COLORS). */
const BURST_COLOURS = ["#4fe8ff", "#4fe8ff", "#6fb4ff", "#6fb4ff", "#7dffe0", "#ff5fd8", "#ffb84a", "#9dff5f"];

type Table = { H: number[][]; sockets: number[][]; grid: { x0: number; y0: number; step: number; rows: string[] } };
type Burst = { xs: number[]; ys: number[]; cum: number[]; len: number; colour: string; width: number; delay: number; duration: number };

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const randInt = (a: number, b: number) => Math.floor(rand(a, b + 1));

/** Table (x, y) to box px through the exported plane mapping. */
const toBox = (t: Table, x: number, y: number) => {
  const [a, b, c] = t.H;
  const w = c[0] * x + c[1] * y + c[2];
  return [(a[0] * x + a[1] * y + a[2]) / w - BOX.x, (b[0] * x + b[1] * y + b[2]) / w - BOX.y];
};

/**
 * One burst: per socket, `perCard` traces that start on glass beside it and walk the 5 cm grid in straight runs
 * with right-angle turns, only over cells the camera sees and never through a socket or back over themselves;
 * plus a few straight rails along the longest clear runs. Same counts, turns and timing as the 2D burst.
 */
function buildBurst(t: Table): Burst[] {
  const cfg = patchConfig.reelMechanics.flash.trace;
  const { x0, y0, step, rows } = t.grid;
  const nx = rows[0].length, ny = rows.length;
  const cx = (i: number) => x0 + (i + 0.5) * step, cy = (j: number) => y0 + (j + 0.5) * step;
  const inRect = (i: number, j: number, r: number[]) => cx(i) > r[0] && cx(i) < r[2] && cy(j) > r[1] && cy(j) < r[3];
  const inSocket = (i: number, j: number) => t.sockets.some((r) => inRect(i, j, r));
  const onScreen = (i: number, j: number) => toBox(t, cx(i), cy(j))[1] + BOX.y < 1076;
  const free = (i: number, j: number) =>
    i >= 0 && j >= 0 && i < nx && j < ny && rows[j][i] === "1" && !inSocket(i, j) && onScreen(i, j);
  const key = (i: number, j: number) => i * 1000 + j;
  const make = (cells: number[][], width: number, delay: number, duration: number): Burst | null => {
    if (cells.length < 3) return null;
    const pts = cells.map(([i, j]) => toBox(t, cx(i), cy(j)));
    const keep = [pts[0]];                                   // the corners only
    for (let k = 1; k < pts.length - 1; k++) {
      const a = cells[k - 1], b = cells[k], c = cells[k + 1];
      if (b[0] - a[0] !== c[0] - b[0] || b[1] - a[1] !== c[1] - b[1]) keep.push(pts[k]);
    }
    keep.push(pts[pts.length - 1]);
    const xs = keep.map((p) => p[0]), ys = keep.map((p) => p[1]);
    const cum = [0];
    for (let k = 1; k < xs.length; k++) cum.push(cum[k - 1] + Math.hypot(xs[k] - xs[k - 1], ys[k] - ys[k - 1]));
    const colour = BURST_COLOURS[randInt(0, BURST_COLOURS.length - 1)];
    return { xs, ys, cum, len: cum[cum.length - 1], colour, width, delay, duration };
  };
  const out: Burst[] = [];
  for (const r of t.sockets) {
    // glass cells touching this socket, each with the way out of it
    const seeds: number[][] = [];
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        if (!free(i, j)) continue;
        if (inRect(i - 1, j, r)) seeds.push([i, j, 1, 0]);
        if (inRect(i + 1, j, r)) seeds.push([i, j, -1, 0]);
        if (inRect(i, j - 1, r)) seeds.push([i, j, 0, 1]);
        if (inRect(i, j + 1, r)) seeds.push([i, j, 0, -1]);
      }
    }
    for (let n = 0; n < cfg.perCard && seeds.length; n++) {
      let [i, j, di, dj] = seeds[randInt(0, seeds.length - 1)];
      const seen = new Set([key(i, j)]);
      const cells = [[i, j]];
      const turns = randInt(cfg.segments[0], cfg.segments[1]);
      for (let seg = 0; seg < turns; seg++) {
        const run = randInt(2, 9);
        for (let moved = 0; moved < run && free(i + di, j + dj) && !seen.has(key(i + di, j + dj)); moved++) {
          i += di; j += dj;
          seen.add(key(i, j));
          cells.push([i, j]);
        }
        // turn a right angle, whichever way is open
        const options = (di ? [[0, 1], [0, -1]] : [[1, 0], [-1, 0]])
          .filter(([a, b]) => free(i + a, j + b) && !seen.has(key(i + a, j + b)));
        if (!options.length) break;
        [di, dj] = options[randInt(0, options.length - 1)];
      }
      const line = make(cells, rand(cfg.widthPx[0], cfg.widthPx[1]) * 1.3, // owner 2026-11-29: thinner
        Math.random() * 0.3, rand(0.4, 0.6));
      if (line) out.push(line);
    }
  }
  // rails: straight runs along the longest clear rows and columns
  for (let n = 0; n < cfg.rails; n++) {
    const across = n % 2 === 0;
    const count = across ? nx : ny;
    let best: number[][] = [];
    for (let tries = 0; tries < 12; tries++) {
      const k = across ? randInt(0, ny - 1) : randInt(0, nx - 1);
      let cur: number[][] = [];
      for (let m = 0; m <= count; m++) {
        const [i, j] = across ? [m, k] : [k, m];
        if (m < count && free(i, j)) cur.push([i, j]);
        else { if (cur.length > best.length) best = cur; cur = []; }
      }
    }
    if (Math.random() < 0.5) best.reverse();
    const line = make(best, cfg.widthPx[0] * 1.3, Math.random() * 0.45, rand(0.22, 0.34));
    if (line) out.push(line);
  }
  return out;
}

type Run = { xs: number[]; ys: number[]; cum: number[]; len: number };
type Trace = { colour: string; socket: number; runs: Run[] };
type Pulse = { trace: number; start: number; speed: number; strength: number };

const prepare = (pts: number[][]): Run => {
  const xs = pts.map((p) => p[0] - BOX.x), ys = pts.map((p) => p[1] - BOX.y);
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(xs[i] - xs[i - 1], ys[i] - ys[i - 1]));
  return { xs, ys, cum, len: cum[cum.length - 1] };
};

/** Stroke the part of a run between arc lengths a and b. */
function span(g: CanvasRenderingContext2D, r: Run, a: number, b: number) {
  a = Math.max(0, a); b = Math.min(r.len, b);
  if (b <= a) return;
  const at = (d: number) => {
    let i = 1;
    while (i < r.cum.length - 1 && r.cum[i] < d) i++;
    const t = (d - r.cum[i - 1]) / Math.max(1e-6, r.cum[i] - r.cum[i - 1]);
    return [r.xs[i - 1] + (r.xs[i] - r.xs[i - 1]) * t, r.ys[i - 1] + (r.ys[i] - r.ys[i - 1]) * t];
  };
  g.beginPath();
  const p0 = at(a);
  g.moveTo(p0[0], p0[1]);
  for (let i = 1; i < r.cum.length; i++) if (r.cum[i] > a && r.cum[i] < b) g.lineTo(r.xs[i], r.ys[i]);
  const p1 = at(b);
  g.lineTo(p1[0], p1[1]);
  g.stroke();
}

export default function TableLights({ stage }: { stage: HTMLElement }) {
  useEffect(() => {
    const canvas = document.createElement("canvas");
    const g = canvas.getContext("2d")!;
    let lit = false;
    const traces: Trace[] = (layout.traces as { colour: string; socket: number; runs: number[][][] }[]).map((t) => ({
      colour: t.colour, socket: t.socket, runs: t.runs.map(prepare),
    }));
    const targets = layout.targets as number[][][];
    const glow = [0, 0, 0];            // steady level per socket, eased toward goal
    const glowGoal = [0, 0, 0];
    let target = -1;
    let targetOn = 0;
    let pulses: Pulse[] = [];
    let burst: { lines: Burst[]; start: number; hold: number; k: number } | null = null;
    const table = layout.table as Table;
    let raf = 0;
    let scale = 1;

    const size = () => {
      scale = Math.min(2, (window.devicePixelRatio || 1) * (stage.getBoundingClientRect().width / 1920));
      canvas.width = Math.round(BOX.w * scale);
      canvas.height = Math.round(BOX.h * scale);
    };
    const fire = (trace: number, strength: number, delay = 0, speed = 0.9) =>
      pulses.push({ trace, start: performance.now() + delay, speed, strength });

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      g.setTransform(scale, 0, 0, scale, 0, 0);
      g.clearRect(0, 0, BOX.w, BOX.h);
      g.globalCompositeOperation = "lighter";
      g.lineCap = "round";
      g.lineJoin = "round";
      for (let s = 0; s < 3; s++) glow[s] += (glowGoal[s] - glow[s]) * 0.08;
      targetOn += ((target >= 0 ? 1 : 0) - targetOn) * 0.1;

      // the circuit burst: a coloured glow, a white-hot hairline, a square charge at the head (as the 2D burst)
      if (burst) {
        const cfg = patchConfig.reelMechanics.flash.trace;
        const progress = Math.min(1, (now - burst.start) / burst.hold);
        for (const b of burst.lines) {
          const local = (progress - b.delay) / b.duration;
          if (local <= 0) continue;
          // owner 2026-11-29: longer, finer trails than the 2D table
          const tailF = cfg.tailFraction * 2.2;
          const head = Math.min(1 + tailF, local), tail = Math.max(0, head - tailF);
          const from = tail * b.len, to = Math.min(1, head) * b.len;
          const alpha = (local <= 1 ? 1 : Math.max(0, 1 - (local - 1) * 1.6)) * burst.k;
          g.strokeStyle = b.colour;
          g.globalAlpha = alpha * cfg.glowAlpha; g.lineWidth = b.width * cfg.glowWidth * 0.55; span(g, b, from, to);
          g.globalAlpha = alpha * 0.6; g.lineWidth = b.width * 1.6; span(g, b, from, to);
          g.strokeStyle = "#ffffff"; g.globalAlpha = alpha; g.lineWidth = b.width; span(g, b, from, to);
          if (local <= 1) {
            let k = 1;
            while (k < b.cum.length - 1 && b.cum[k] < to) k++;
            const f = (to - b.cum[k - 1]) / Math.max(1e-6, b.cum[k] - b.cum[k - 1]);
            const hx = b.xs[k - 1] + (b.xs[k] - b.xs[k - 1]) * f, hy = b.ys[k - 1] + (b.ys[k] - b.ys[k - 1]) * f;
            const half = b.width * 1.4;
            g.fillStyle = b.colour; g.globalAlpha = alpha * 0.35;
            g.fillRect(hx - half * 2.4, hy - half * 2.4, half * 4.8, half * 4.8);
            g.fillStyle = "#ffffff"; g.globalAlpha = alpha;
            g.fillRect(hx - half, hy - half, half * 2, half * 2);
          }
        }
        if (progress >= 1) burst = null;
      }

      // the steady glow of a socket whose card is down
      traces.forEach((t) => {
        const level = glow[t.socket];
        if (level < 0.01) return;
        g.strokeStyle = t.colour;
        for (const r of t.runs) {
          g.globalAlpha = 0.22 * level; g.lineWidth = 7; span(g, r, 0, r.len);
          g.globalAlpha = 0.55 * level; g.lineWidth = 2.2; span(g, r, 0, r.len);
        }
      });

      // running charges: a coloured tail, a white-hot head
      pulses = pulses.filter((p) => {
        const t = traces[p.trace];
        const d = (now - p.start) * p.speed;
        if (d < 0) return true;
        const total = t.runs.reduce((a, r) => a + r.len, 0);
        if (d - TAIL_PX > total) return false;
        let offset = 0;
        for (const r of t.runs) {
          const head = d - offset;
          if (head > 0 && head - TAIL_PX < r.len) {
            const steps = 6;
            for (let k = 0; k < steps; k++) {
              const a = head - TAIL_PX * (k + 1) / steps, b = head - TAIL_PX * k / steps;
              const fade = 1 - k / steps;
              g.strokeStyle = t.colour;
              g.globalAlpha = 0.35 * p.strength * fade; g.lineWidth = 4; span(g, r, a, b);
              g.globalAlpha = 0.9 * p.strength * fade; g.lineWidth = 1.1; span(g, r, a, b);
            }
            if (head < r.len) {
              g.strokeStyle = "#ffffff";
              g.globalAlpha = p.strength; g.lineWidth = 2; span(g, r, head - 14, head);
            }
          }
          offset += r.len;
        }
        return true;
      });

      // the target lamp: a soft amber glow on its diffuser
      if (targetOn > 0.01 && target >= 0) {
        const q = targets[target];
        const breathe = 0.75 + 0.25 * Math.sin(now / 260);
        g.globalAlpha = targetOn * breathe;
        g.fillStyle = "#ffb648";
        g.shadowColor = "#ffae35";
        g.shadowBlur = 18 * scale;
        g.beginPath();
        q.forEach(([x, y], k) => (k ? g.lineTo(x - BOX.x, y - BOX.y) : g.moveTo(x - BOX.x, y - BOX.y)));
        g.closePath();
        g.fill();
        g.shadowBlur = 0;
        g.globalAlpha = targetOn * 0.9;
        g.fillStyle = "#fff1d0";
        const cx = q.reduce((a, p) => a + p[0], 0) / 4 - BOX.x, cy = q.reduce((a, p) => a + p[1], 0) / 4 - BOX.y;
        g.fillRect(cx - 18, cy - 1, 36, 2);
      }
      g.globalAlpha = 1;
      // tell the compositor while there is light to show, and once more when it has gone
      const showing = Boolean(burst) || targetOn > 0.01 || pulses.length > 0 || glow.some((v) => v > 0.01);
      if (showing || lit) window.dispatchEvent(new Event("cabinet-a:table-dirty"));
      lit = showing;
    };

    const onPile = (e: Event) => {
      const d = (e as CustomEvent).detail ?? {};
      if ((d.phase === "setting" || d.phase === "set") && Number.isInteger(d.targetSlot)) target = d.targetSlot;
    };
    const placed = new Set<number>();
    const onCard = (e: Event) => {
      const d = (e as CustomEvent).detail ?? {};
      if (d.type === "reveal" && d.time >= CABINET_PRESENT_REVEAL_MS && !placed.has(d.index)) {
        placed.add(d.index);
        // (owner 2026-11-28, second look: no light along the old LED routes at all; they read as lines cut
        // into the table. The placed card's own frame light is the game's.)
      } else if (d.type === "flash") {
        const k = Math.max(0.4, Math.min(1.4, d.intensity ?? 1));
        const hold = d.holdMs ?? patchConfig.reelMechanics.flash.holdMs;
        burst = { lines: buildBurst(table), start: performance.now(), hold, k: Math.min(1, k) };
      } else if (d.type === "exit") {
        placed.clear();
        glowGoal.fill(0);
        target = -1;
        burst = null;
      }
    };

    size();
    const onScale = () => size();
    window.addEventListener("cabinet-a:scale", onScale);
    window.addEventListener("battle:cabinet-pile", onPile);
    window.addEventListener("battle:cabinet3d-card", onCard);
    raf = requestAnimationFrame(frame);
    (window as unknown as { __cabinetTableLights?: unknown }).__cabinetTableLights = { canvas, box: BOX };
    (window as unknown as { __tableLights?: unknown }).__tableLights = { fire, glowGoal, flash: (k = 1) => onCard(new CustomEvent("x", { detail: { type: "flash", intensity: k } })), setTarget: (i: number) => { target = i; } };
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("cabinet-a:scale", onScale);
      window.removeEventListener("battle:cabinet-pile", onPile);
      window.removeEventListener("battle:cabinet3d-card", onCard);
      delete (window as unknown as { __cabinetTableLights?: unknown }).__cabinetTableLights;
    };
  }, [stage]);

  return null;
}
