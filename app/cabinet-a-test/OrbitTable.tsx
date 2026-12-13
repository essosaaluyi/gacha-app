"use client";

import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import {
  idleOrbitFrame, observeOrbitTable, ORBIT_DEAL_MS, ORBIT_FLIP_MS, ORBIT_LOWER_MS,
  ORBIT_RETRACT_MS, orbitCenters, orbitFeedEnd, orbitReel, pickOrbitLane, type OrbitFrame,
} from "@/lib/battle-pixi/presentation/orbitTable";
import { backup, createReels, glaze, illuminate, projectOrbitPoint, sat, type OrbitPose, type Reels } from "./OrbitTableReels";
import mount from "./orbit-draw.json";
import poses from "./OrbitTablePoses.json";

const dir = "/images/cabinet-a/orbit-table-v1/";
const faces = ["attack", "defense", "coin", "reply", "bar", "chance", "empty"];
const cuts = [112, 414, 729, 1040];
const smooth = (x: number) => sat(x) ** 2 * (3 - 2 * sat(x));

// Sample the motion at the game's presentation time. Skipped frames, pausing
// and reloading cannot change a stop or choose a different outcome.
function sample(state: OrbitFrame, hover: number, reduced: boolean): OrbitPose {
  const ms = state.elapsed;
  const lift = orbitFeedEnd(2);
  const last = poses.length - 1;
  const parked = state.reelStarts !== null;
  const exit = state.returning;
  // Reverse the same carrier, lift and feed strips, in that order. Keep
  // the deck lowered through any remaining game wait and the next spin.
  const lower = (exit?.elapsed ?? 0) - ORBIT_FLIP_MS;
  const retract = (lower - ORBIT_LOWER_MS) / ORBIT_RETRACT_MS;
  const pose = exit ? (reduced ? (lower < 0 ? last : 0) : last - Math.round((last - 13) * sat(lower / ORBIT_LOWER_MS))) :
    ms >= ORBIT_DEAL_MS ? last : reduced ? 0 : ms >= lift ? 14 + Math.floor((ms - lift) * 18 / (ORBIT_DEAL_MS - lift)) :
      parked ? 13 : Math.round(13 * sat(ms / 340));
  const lanes = state.cards.map((card, i) => {
    const initial = state.reelStarts?.[i] ?? i;
    if (exit) {
      const frame = lower >= 0 ? 0 : reduced ? 78 : 78 - Math.floor(12 * exit.elapsed / ORBIT_FLIP_MS);
      return {
        phase: initial, goal: initial, locked: true, queued: false,
        feed: reduced ? (lower < 0 ? 12 : 0) : Math.round(12 * (1 - smooth(retract))),
        frame, face: faces.indexOf(exit.faces[i].toLowerCase()), flash: 0, stream: 0, glow: 0,
      };
    }
    const { speed, stop, brake, start, goal } = orbitReel(i, initial);
    const elapsed = ms - stop;
    const phase = ms < 0 || reduced ? initial : ms < brake ? initial + speed * ms :
      goal - (goal - start) * (1 - sat((ms - brake) / 365)) ** 2;
    const frame = !card ? 0 : reduced ? 78 : 66 + Math.floor(12 * card.time / ORBIT_FLIP_MS);
    return {
      phase, goal: parked && ms < 270 ? initial : reduced || ms < brake ? null : goal,
      locked: elapsed >= 0 || (parked && ms < 0), queued: state.queued.has(i),
      feed: reduced ? (ms >= orbitFeedEnd(i) ? 12 : 0) : Math.round(12 * smooth((elapsed - 105) / 320)),
      frame, face: card ? faces.indexOf(card.symbol.toLowerCase()) : -1,
      flash: reduced ? 0 : card ? (frame === 78 ? 0 : sat(1 - Math.abs(card.time - 290) / 150)) :
        elapsed < 0 ? 0 : sat(1 - elapsed / 390),
      stream: reduced ? 0 : sat(elapsed / 200),
      glow: card ? 0 : smooth(elapsed / 180),
    };
  });
  return { pose, lanes, hover, returning: !!exit, flash: state.flash,
    spinning: ms >= 0 && ms < lift, tension: sat(ms / 400) };
}

type Images = Map<string, HTMLImageElement>;

// Slow or failed atlas decode. Project narrow strips of the real artwork
// around the same Y spindle as the baked carrier, including its changing
// edge height. The face UVs turn with the spindle at the half-way point.
function projectCard(ctx: CanvasRenderingContext2D, images: Images, pose: number, index: number,
  frame: number, face: number, feed: number) {
  const showing = frame >= 72;
  const key = showing ? (faces[face] ?? "empty") : "back";
  const image = images.get(key + "-reel");
  const center = orbitCenters[index];
  const project = (x: number, y: number, z = 0) => projectOrbitPoint(poses[pose].matrix, center + x, y, z);
  const angle = Math.PI * (smooth((frame - 66) / 12) - Number(showing));
  const sine = Math.sin(angle), cosine = Math.cos(angle);
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(...project(-.624, .91));
  ctx.lineTo(...project(.624, .91));
  ctx.lineTo(...project(.624, -.91));
  ctx.lineTo(...project(-.624, -.91));
  ctx.closePath();
  ctx.fillStyle = "#070a10";
  ctx.fill();
  if (image && cosine > .01) {
    const bottom = Math.min(.816, 1.854 * (1 - feed / 12) - .816);
    const edge = (u: number) => {
      const local = (u - .5) * 1.088;
      const x = local * cosine + .052 * sine, z = .052 * cosine - local * sine - .0152;
      return { top: project(x, .816, z), bottom: project(x, bottom, z) };
    };
    let left = edge(0);
    const strips = 96;
    for (let col = 1; col <= strips && bottom < .816; col++) {
      const right = edge(col / strips);
      const [x, y] = left.top;
      ctx.save();
      ctx.transform(right.top[0] - x, right.top[1] - y, left.bottom[0] - x, left.bottom[1] - y, x, y);
      const h = image.height * (.816 - bottom) / 1.632;
      ctx.drawImage(image, (col - 1) * image.width / strips, image.height - h, image.width / strips, h, 0, 0, 1.5, 1);
      ctx.restore();
      left = right;
    }
  } else if (!image) {
    ctx.fillStyle = "white";
    ctx.textAlign = "center";
    ctx.font = "bold 26px sans-serif";
    ctx.fillText(showing ? key.toUpperCase() : "?", ...project(0, 0));
  } else {
    ctx.beginPath();
    ctx.moveTo(...project(0, .86));
    ctx.lineTo(...project(0, -.86));
    ctx.lineWidth = 10;
    ctx.strokeStyle = index === 1 ? "#d8b579" : "#96a7ba";
    ctx.stroke();
  }
  ctx.restore();
}

// The full tilt shares one frame across the deck. Feed and flip use disjoint
// strips from the baked artwork, so turns can overlap in any order.
function drawTable(ctx: CanvasRenderingContext2D, images: Images, state: OrbitPose) {
  const { pose, lanes } = state;
  const sheet = pose === 0 ? "rest" : pose < 14 ? "base" : "lift";
  const frame = sheet === "rest" ? 0 : sheet === "base" ? pose - 1 : pose - 14;
  const full = images.get(sheet);
  if (full) ctx.drawImage(full, frame % 3 * 1152, Math.floor(frame / 3) * 372, 1152, 372, 0, 0, 1152, 372);
  else if (images.has("rest")) ctx.drawImage(images.get("rest")!, 0, 0);
  else ctx.clearRect(0, 0, 1152, 372);

  lanes.forEach(({ feed, frame, face }, index) => {
    const slice = (key: string, tile: number, cols: number) => {
      const image = images.get(key);
      if (!image) return false;
      const x = cuts[index], width = cuts[index + 1] - x;
      ctx.drawImage(image, tile % cols * 928 + x - 112, Math.floor(tile / cols) * 352, width, 352, x, 0, width, 352);
      return true;
    };
    if (frame >= 72 && face >= 0 && slice(faces[face], frame - 72, 2)) return;
    if (frame > 0 && frame < 72 && slice("turn", frame - 66, 2)) return;
    if (!frame && pose >= 14 && full) return;
    if (!frame && pose === 13 && feed && slice("feed", feed - 1, 3)) return;
    if (!feed) return;

    projectCard(ctx, images, pose, index, frame, face, feed);
  });
}

export default function OrbitTable({ stage }: { stage: HTMLElement }) {
  const deck = stage.querySelector(".bcab-deck");
  const base = useRef<HTMLCanvasElement>(null);
  const glass = useRef<HTMLCanvasElement>(null);
  const light = useRef<HTMLCanvasElement>(null);
  const meter = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const table = base.current?.getContext("2d"), glazing = glass.current?.getContext("2d");
    const leds = light.current?.getContext("2d"), dial = meter.current?.getContext("2d");
    if (!table || !glazing || !leds || !dial) return;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let state = idleOrbitFrame();
    let disposed = false, raf = 0, hover = -1, dirty = true;
    let reels: Reels | undefined;
    const images: Images = new Map();
    const schedule = () => {
      if (!raf && !disposed) raf = requestAnimationFrame(paint);
    };
    const invalidate = () => { dirty = true; schedule(); };
    const paint = (now: number) => {
      raf = 0;
      const pose = sample(state, hover, reduced);
      if (dirty) {
        drawTable(table, images, pose);
        if (reels) glaze(glazing, pose, reels);
        dirty = false;
      }
      illuminate(leds, dial, pose, reduced ? 0 : now / 1000);
      if (!reduced && state.elapsed >= ORBIT_DEAL_MS && state.cards.includes(null)) schedule();
    };
    const load = async (key: string) => {
      const image = new Image();
      image.src = dir + key + ".webp";
      try {
        await image.decode();
        if (!disposed) { images.set(key, image); invalidate(); }
        return image;
      } catch { return null; }
    };
    void load("rest");
    const symbols = [...faces.slice(0, 6), "back"].map(key => load(key + "-reel"));
    void load("empty-reel");
    void Promise.all(symbols).then(loaded => {
      if (disposed || !loaded.every((im): im is HTMLImageElement => im !== null)) return;
      try { reels = createReels(loaded, invalidate); }
      catch { reels = backup(loaded); }
      invalidate();
    });
    void (async () => {
      for (const key of ["base", "feed", "lift", "turn", ...faces]) {
        if (disposed) return;
        await load(key);
      }
    })();
    const stop = observeOrbitTable(next => { state = next; invalidate(); });

    // Preserve the cabinet's target-hit flash and the two Chance blackouts.
    let impact: Animation | undefined;
    const landed = (event: Event) => {
      if (reduced || !(event instanceof CustomEvent) || !event.detail?.onTarget) return;
      const symbol = event.detail.symbol;
      if (symbol !== "Attack" && symbol !== "Chance") return;
      const frames = [
        { filter: "none" },
        { filter: "grayscale(1) invert(1) contrast(2.2)" },
        { filter: "grayscale(1) contrast(2.4) brightness(1.1)" },
        { filter: "grayscale(1) contrast(1.6)" },
        { filter: "none" },
      ];
      if (symbol === "Chance") {
        frames.push({ filter: "brightness(.55)" }, { filter: "none" }, { filter: "brightness(.5)" }, { filter: "none" });
      }
      impact?.cancel();
      impact = stage.animate(frames.map(frame => ({ ...frame, easing: "step-end" })), symbol === "Chance" ? 540 : 260);
    };
    const laneAt = (event: MouseEvent) => {
      if (!(event.target instanceof HTMLCanvasElement) || !stage.contains(event.target) ||
        !event.target.closest(".bcab-pixi-mount")) return -1;
      const rect = stage.getBoundingClientRect();
      const x = (event.clientX - rect.left) * 1920 / rect.width;
      const y = (event.clientY - rect.top) * 1080 / rect.height;
      if (y < 742 || y > 1062) return -1;
      return [488, 818, 1148].findIndex(left => x >= left && x <= left + 273);
    };
    const click = (event: MouseEvent) => {
      const index = laneAt(event);
      if (index >= 0) pickOrbitLane(index);
    };
    const move = (event: PointerEvent) => {
      const next = laneAt(event);
      if (hover !== next) { hover = next; schedule(); }
    };
    const keydown = (event: KeyboardEvent) => {
      if (event.repeat || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey ||
        !/^[123]$/.test(event.key) || document.querySelector('[role="dialog"],dialog[open]') ||
        (event.target instanceof HTMLElement && event.target.closest('input,textarea,select,[contenteditable]'))) return;
      pickOrbitLane(Number(event.key) - 1);
    };
    window.addEventListener("battle:vfx-card-landed", landed);
    window.addEventListener("click", click);
    window.addEventListener("pointermove", move);
    window.addEventListener("keydown", keydown);
    return () => {
      disposed = true;
      stop();
      cancelAnimationFrame(raf);
      impact?.cancel();
      window.removeEventListener("battle:vfx-card-landed", landed);
      window.removeEventListener("click", click);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("keydown", keydown);
      reels?.dispose();
    };
  }, [stage, deck]);

  if (!deck) return null;
  const layer = { position: "absolute" as const, inset: 0, width: 1152, height: 372 };
  return (
    <>
      {createPortal(
        <div aria-hidden="true" style={{ position: "absolute", left: 384, bottom: 0, width: 1152, height: 372, zIndex: 2, pointerEvents: "none" }}>
          <canvas ref={base} width={1152} height={372} style={{ ...layer,
            maskImage: "linear-gradient(to right,transparent 2%,black 5%,black 95%,transparent 98%)" }} />
          <canvas ref={glass} width={1728} height={558} style={layer} />
          <canvas ref={light} width={1152} height={372} style={layer} />
        </div>, deck)}
      <canvas ref={meter} width={256} height={256} style={{ position: "absolute", left: mount.center[0] - 128, top: mount.center[1] - 128, zIndex: 1 }} />
    </>
  );
}
