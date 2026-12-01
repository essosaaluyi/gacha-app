"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import type { CSSProperties } from "react";
import { getEvents, subscribeGameEvents } from "@/lib/events/gameEventStore";
import { getBarChanceState } from "@/lib/battle-pixi/state/barChanceStore";
import {
  getEnemyDefeatPresentationKey,
  subscribeEnemyDefeatPresentation,
} from "@/lib/battle-pixi/state/enemyDefeatPresentationStore";
import SlotBackdrop, { TONE_BACKDROP, warmSlotBackdrops } from "./SlotBackdrop";
import CabinetSpotlightArms from "./CabinetSpotlightArms";
import SlotCabinetLights from "./SlotCabinetLights";
import SlotCardImpact from "./SlotCardImpact";
import SlotGlyphs, { slotGlyphSheets } from "./SlotGlyphs";
import SlotJudge from "./SlotJudge";
import SlotSeals from "./SlotSeals";
import { clearSlotJudge, pullSlotJudge, resolveSlotJudge, startSlotJudge } from "./slotJudgeStore";
import styles from "./SlotFx.module.css";
import {
  SLOT_FX,
  clearSlotTelop,
  getSlotTelop,
  landingTier,
  showSlotAward,
  showSlotStop,
  showSlotTelop,
  subscribeSlotFx,
  type SlotStop,
  type SlotTelop,
  type SlotTone,
} from "./slotFxStore";
import { drawLampColourFor, revealDrawLamp, tintDrawLamp } from "./drawLampStore";

// PROVISIONAL — see slotFxStore.ts. This component draws the layer and, when
// `live` is set, listens to what the battle already announces.

/** Sparks that rise behind a big telop. Fixed, so every showing looks the same. */
const SPARKS = Array.from({ length: 16 }, (_, index) => ({
  left: `${4 + ((index * 37) % 93)}%`,
  delay: `${(index * 173) % 900}ms`,
  ms: `${900 + ((index * 131) % 700)}ms`,
  drift: `${((index * 53) % 17) - 8}cqw`,
  size: `${0.5 + ((index * 29) % 5) * 0.14}cqh`,
}));

/** Star glints on the lettering: where on the words, and when. */
const GLINTS = [
  { left: "6%", top: "8%", delay: "330ms", size: "12cqh" },
  { left: "58%", top: "-8%", delay: "560ms", size: "8cqh" },
  { left: "97%", top: "48%", delay: "800ms", size: "10cqh" },
  { left: "30%", top: "96%", delay: "1040ms", size: "7cqh" },
];

const STOP_TONES: Record<string, SlotStop["tone"]> = {
  Attack: "fire",
  Chance: "rainbow",
  Coin: "gold",
  Bar: "gold",
  Defense: "ice",
  Reply: "violet",
};

type CardLanded = { symbol?: string; onTarget?: boolean; settledCount?: number };

/** Wires the layer to the running battle. Presentation only. */
function useBattleSignals(live: boolean) {
  useEffect(() => {
    if (!live || !SLOT_FX.enabled) return;

    // Card stops. The stage already announces each landing. Only the landings
    // that tell reach the screen and the cabinet (landingTier); the slot's own
    // frame (SlotCardImpact) answers every other one.
    let order = 0;
    let idle = 0;
    const onLanded = (event: Event) => {
      const { symbol = "Empty", onTarget = false, settledCount = 0 } = (event as CustomEvent<CardLanded>).detail ?? {};
      order = order >= 3 ? 1 : order + 1;
      const tier = landingTier(symbol, onTarget, getBarChanceState().phase === "active");
      const lampColour = drawLampColourFor(symbol, onTarget);
      if (lampColour) tintDrawLamp(lampColour);
      // All three face up: the spotlights take the hand's own colour.
      if (settledCount >= 3) revealDrawLamp();
      if (tier === "telling" || tier === "climax") {
        showSlotStop({ order, tone: STOP_TONES[symbol] ?? "plain", strong: tier === "climax" });
      }
      // A Chance says so with its frame and the wave; only a hit gets words.
      if (SLOT_FX.telops && symbol === "Attack" && onTarget) showSlotTelop({ main: "ATTACK!", tone: "fire", size: "small", durationMs: 1200 });
      // A hand left unfinished must not make the next hand start at stop 2.
      window.clearTimeout(idle);
      idle = window.setTimeout(() => { order = 0; }, 8000);
    };
    window.addEventListener("battle:vfx-card-landed", onLanded);

    // Points paid. The wallet logs every payment as it is made.
    let seen = getEvents().length;
    const unsubscribeEvents = subscribeGameEvents(() => {
      const events = getEvents();
      // The log is a ring buffer: if it was trimmed, only look at the newest.
      const from = events.length >= seen ? seen : Math.max(0, events.length - 1);
      seen = events.length;
      let paid = 0;
      for (const event of events.slice(from)) {
        if (event.kind === "pointsDelta" && event.detail.reason === "battle_reward" && (event.pointsDelta ?? 0) > 0) {
          paid += event.pointsDelta ?? 0;
        }
      }
      if (paid > 0) showSlotAward(paid);
    });

    let defeatKey = getEnemyDefeatPresentationKey();
    const unsubscribeDefeat = subscribeEnemyDefeatPresentation(() => {
      const next = getEnemyDefeatPresentationKey();
      if (next === defeatKey) return;
      defeatKey = next;
      if (SLOT_FX.telops) showSlotTelop({ main: "ENEMY DOWN!", tone: "rainbow", durationMs: 1700 });
    });

    return () => {
      window.removeEventListener("battle:vfx-card-landed", onLanded);
      window.clearTimeout(idle);
      unsubscribeEvents();
      unsubscribeDefeat();
    };
  }, [live]);
}

/** Numbers run up to their value rather than appearing whole. */
function useCountUp(telop: SlotTelop | null) {
  const [value, setValue] = useState<number | null>(null);
  useEffect(() => {
    if (!telop || telop.countTo === undefined) { setValue(null); return; }
    const target = telop.countTo;
    const startedAt = performance.now();
    const runMs = Math.min(700, 260 + target * 4);
    let frame = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - startedAt) / runMs);
      setValue(Math.max(1, Math.round(target * (1 - (1 - t) ** 3))));
      if (t < 1) frame = window.requestAnimationFrame(tick);
    };
    setValue(1);
    frame = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frame);
  }, [telop]);
  return value;
}

export default function SlotFxLayer({ live = true }: { live?: boolean }) {
  const telop = useSyncExternalStore(subscribeSlotFx, getSlotTelop, () => null);
  const counted = useCountUp(telop);
  useBattleSignals(live);

  useEffect(() => {
    if (!telop) return;
    const timer = window.setTimeout(() => clearSlotTelop(telop.key), telop.durationMs);
    return () => window.clearTimeout(timer);
  }, [telop]);

  // Fetch the lettering sheets and the telop backgrounds ahead of the first
  // telop that needs them.
  useEffect(() => {
    if (!SLOT_FX.enabled) return;
    const timer = window.setTimeout(() => {
      for (const src of slotGlyphSheets()) new Image().src = src;
      warmSlotBackdrops(["redBurst", "goldBurst", "rainbowRays", "violetLines"]);
    }, 1200);
    return () => window.clearTimeout(timer);
  }, []);

  // Dev console: __slotFx.award(120), __slotFx.telop("ATTACK!", "fire"), __slotFx.stop("Attack", true),
  // __slotFx.judge.start() / .pull() / .result(true) / .clear()
  useEffect(() => {
    if (process.env.NODE_ENV === "production") return;
    (window as Window & { __slotFx?: unknown }).__slotFx = {
      award: showSlotAward,
      telop: (main: string, tone: SlotTone = "fire", size: SlotTelop["size"] = "big") => showSlotTelop({ main, tone, size }),
      stop: (symbol = "Attack", onTarget = true) => {
        const tier = landingTier(symbol, onTarget, getBarChanceState().phase === "active");
        if (tier === "telling" || tier === "climax") showSlotStop({ order: 3, tone: STOP_TONES[symbol] ?? "plain", strong: tier === "climax" });
      },
      judge: { start: startSlotJudge, pull: pullSlotJudge, result: resolveSlotJudge, clear: () => clearSlotJudge() },
    };
  }, []);

  if (!SLOT_FX.enabled) return null;

  const main = telop && counted !== null ? `+${counted}` : telop?.main ?? "";

  return (
    <div className={styles.layer} aria-hidden="true">
      {/* A landing does not flash the screen (owner, 2026-11-17); the cabinet's frame answers it. */}
      {telop && (
        <div
          key={`telop-${telop.key}`}
          className={styles.telop}
          data-tone={telop.tone}
          data-size={telop.size}
          data-kind={telop.countTo === undefined ? "word" : "number"}
          data-long={telop.countTo === undefined ? telop.main.length > 7 : telop.main.length > 4}
          style={{ "--telop-ms": `${telop.durationMs}ms` } as CSSProperties}
        >
          {telop.size === "big" && <div className={styles.veil} />}
          {telop.size === "big" && <SlotBackdrop kind={TONE_BACKDROP[telop.tone]} className={styles.backdrop} />}
          {telop.size === "big" && <div className={styles.flash} />}
          {telop.size === "big" && SPARKS.map((spark, index) => (
            <i
              key={index}
              className={styles.spark}
              style={{ left: spark.left, width: spark.size, height: spark.size, "--spark-delay": spark.delay, "--spark-ms": spark.ms, "--spark-drift": spark.drift } as CSSProperties}
            />
          ))}
          <div className={styles.ring} />
          <div className={styles.sway}>
            {telop.size === "small" && <div className={styles.band} />}
            <div className={`${styles.rule} ${styles.ruleTop}`} />
            <div className={`${styles.rule} ${styles.ruleBottom}`} />
            <div className={styles.words}>
              <div className={styles.column}>
                {telop.lead && <SlotGlyphs text={telop.lead} tone="gold" className={styles.lead} shine={false} />}
                <SlotGlyphs text={main} tone={telop.tone} className={styles.main} shine={counted === null || counted === telop.countTo} />
              </div>
              {telop.tail && <SlotGlyphs text={telop.tail} tone="gold" className={styles.tail} shine={false} />}
              {GLINTS.slice(0, telop.size === "big" ? 4 : 2).map((glint, index) => (
                <i key={index} className={styles.glint} style={{ left: glint.left, top: glint.top, width: glint.size, animationDelay: glint.delay }} />
              ))}
            </div>
          </div>
        </div>
      )}
      <SlotJudge live={live} />
      {live && <SlotSeals />}
      {/* Draws on the cabinet round the screen, not in this layer. */}
      <SlotCabinetLights />
      <CabinetSpotlightArms />
      {live && <SlotCardImpact />}
    </div>
  );
}
