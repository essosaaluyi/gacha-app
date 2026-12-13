"use client";

import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import {
  observeOrbitTable, ORBIT_DEAL_MS, ORBIT_FLIP_MS, orbitFeedEnd, pickOrbitLane, type OrbitFrame,
} from "@/lib/battle-pixi/presentation/orbitTable";
import { backup, createReels, glaze, illuminate, sat, type OrbitPose, type Reels } from "./OrbitTableReels";
import { orbitBays } from "./slotOverride";
import mount from "./orbit-draw.json";
import poses from "./OrbitTablePoses.json";

const dir = "/images/cabinet-a/orbit-table-v1/";
const faces = ["attack", "defense", "coin", "reply", "bar", "chance"];
const cuts = [112, 414, 729, 1040];
const smooth = (x: number) => sat(x) ** 2 * (3 - 2 * sat(x));

// Sample the motion at the game's presentation time. Skipped frames, pausing
// and reloading cannot change a stop or choose a different outcome.
function sample(state: OrbitFrame, hover: number, reduced: boolean): OrbitPose {
  const ms = state.elapsed;
  const lift = orbitFeedEnd(2);
  const pose = ms < 0 ? 0 : ms >= ORBIT_DEAL_MS ? poses.length - 1 :
    reduced ? 0 : ms < lift ? Math.min(13, Math.floor(ms * 13 / 340)) :
      14 + Math.floor((ms - lift) * 18 / (ORBIT_DEAL_MS - lift));
  const lanes = state.cards.map((card, i) => {
    const speed = 0.0065 + i * 0.00048;
    const stop = orbitFeedEnd(i) - 425;
    const brake = stop - 365;
    const start = i + speed * brake;
    const goal = Math.ceil(start + 1);
    const elapsed = ms - stop;
    const phase = ms < 0 || reduced ? i : ms < brake ? i + speed * ms :
      goal - (goal - start) * (1 - sat((ms - brake) / 365)) ** 2;
    const frame = !card ? 0 : reduced ? 78 : 66 + Math.floor(12 * card.time / ORBIT_FLIP_MS);
    return {
      phase, goal: reduced || ms < brake ? null : goal,
      locked: elapsed >= 0, queued: state.queued.has(i),
      feed: reduced ? (ms >= orbitFeedEnd(i) ? 12 : 0) : Math.round(12 * smooth((elapsed - 105) / 320)),
      frame, face: card ? faces.indexOf(card.symbol.toLowerCase()) : -1,
      flash: reduced ? 0 : card ? (frame === 78 ? 0 : sat(1 - Math.abs(card.time - 290) / 150)) :
        elapsed < 0 ? 0 : sat(1 - elapsed / 390),
      stream: reduced ? 0 : sat(elapsed / 200),
      glow: card ? 0 : smooth(elapsed / 180),
    };
  });
  return { pose, lanes, hover, spinning: ms >= 0 && ms < lift, tension: sat(ms / 400) };
}

type Images = Map<string, HTMLImageElement>;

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

    // Empty (BAR miss) has no baked sequence. Project its real artwork into
    // the carrier. The same path keeps a slow-loading sheet playable.
    const showing = frame >= 72;
    const key = showing ? (faces[face] ?? "empty") : "back";
    const image = images.get(key + "-reel");
    const q = orbitBays[index];
    const width = Math.max(0.035, Math.abs(Math.cos((frame - 66) * Math.PI / 12)));
    const top = q[1] - 708, height = q[5] - q[1];
    ctx.save();
    ctx.fillStyle = "#10151b";
    ctx.fillRect(Math.min(q[0], q[6]) - 384, top, Math.max(q[2], q[4]) - Math.min(q[0], q[6]), height);
    if (image) {
      for (let y = 0; y < height; y += 2) {
        const t = y / height, left = q[0] + t * (q[6] - q[0]) - 384;
        const w = q[2] + t * (q[4] - q[2]) - 384 - left;
        ctx.drawImage(image, 0, t * image.height, image.width, image.height * 2 / height,
          left + w * (1 - width) / 2, top + y, w * width, 2);
      }
    } else {
      ctx.fillStyle = "white";
      ctx.textAlign = "center";
      ctx.font = "bold 26px sans-serif";
      ctx.fillText(showing ? key.toUpperCase() : "?", (q[0] + q[4]) / 2 - 384, top + height / 2);
    }
    ctx.restore();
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
    let state: OrbitFrame = { elapsed: -1, queued: new Set(), cards: [null, null, null] };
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
    const symbols = [...faces, "back"].map(key => load(key + "-reel"));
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
