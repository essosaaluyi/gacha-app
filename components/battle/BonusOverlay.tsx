"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import {
  AUTO_OPENING_DEFEAT_BEAT_MS,
  autoBonusOpeningAgeMs,
  enterBonusFreeze,
  enterBonusOpeningMax,
  finishActiveBonusRevealVideo,
  finishActiveChestBeat,
  finishBonusOpeningPresentation,
  getBonusOpeningVideo,
  getBonusPresentationState,
  startQueuedBonusOpening,
  subscribeBonusPresentation,
} from "@/lib/battle-pixi/state/bonusPresentationStore";
import { getBarChanceState, subscribeBarChance } from "@/lib/battle-pixi/state/barChanceStore";
import { clearSlotJudge, getSlotJudge, subscribeSlotJudge } from "./slotfx/slotJudgeStore";
import { playSfx } from "@/lib/audio/sfxStore";
import { patchConfig } from "@/lib/game-config/patchConfig";
import BattleDigitStrip from "./BattleDigitStrip";
import BonusChestAttack from "./BonusChestAttack";
import {
  beginSuperBonusBlackout,
  beginSuperMaxBlackout,
  finishSuperBonusBlackout,
  restoreSuperMaxBlackoutOnDraw,
} from "@/lib/battle-pixi/state/cabinetSignalStore";
import { cabinetSignalConfig } from "@/lib/game-config/cabinetSignalConfig";

type SafeCompletionVideoProps = {
  src: string;
  completionKey: string;
  onComplete: () => void;
  onPlaying?: () => void;
};

function SafeCompletionVideo({
  src,
  completionKey,
  onComplete,
  onPlaying,
}: SafeCompletionVideoProps) {
  const completedRef = useRef(false);
  const cancelledRef = useRef(false);
  const onCompleteRef = useRef(onComplete);
  const fallbackRef = useRef<number | null>(null);

  const complete = useCallback(() => {
    if (cancelledRef.current || completedRef.current) return;
    completedRef.current = true;
    if (fallbackRef.current) window.clearTimeout(fallbackRef.current);
    fallbackRef.current = null;
    onCompleteRef.current();
  }, []);

  useEffect(() => { onCompleteRef.current = onComplete; }, [onComplete]);

  useEffect(() => {
    completedRef.current = false;
    cancelledRef.current = false;
    fallbackRef.current = window.setTimeout(complete, 15_000);
    return () => {
      cancelledRef.current = true;
      if (fallbackRef.current) window.clearTimeout(fallbackRef.current);
      fallbackRef.current = null;
    };
  }, [completionKey, complete]);

  return (
    <video
      key={completionKey}
      src={src}
      autoPlay
      muted
      playsInline
      preload="auto"
      onEnded={complete}
      onError={complete}
      onPlaying={onPlaying}
      onLoadedMetadata={(event) => {
        if (cancelledRef.current || completedRef.current) return;
        const durationMs = event.currentTarget.duration * 1000;
        if (!Number.isFinite(durationMs) || durationMs <= 0) return;
        if (fallbackRef.current) window.clearTimeout(fallbackRef.current);
        fallbackRef.current = window.setTimeout(
          complete,
          Math.min(30_000, Math.max(2_000, durationMs + 1_200))
        );
      }}
      style={{ width: "100%", height: "100%", objectFit: "cover", transform: "scale(1.035)" }}
    >
      Your browser does not support battle videos.
    </video>
  );
}

export default function BonusOverlay() {
  const [state, setState] = useState(getBonusPresentationState());
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const isPreview = pathname === "/battle-sim" && searchParams.get("preview") === "bonus";
  const bonusPoints = isPreview ? 12345 : state.bonusResultPoints;

  useEffect(() => subscribeBonusPresentation(() => setState(getBonusPresentationState())), []);

  // AUTO cannot press DRAW over a held opening, so with AUTO on the opening
  // hands back to the battle when its clip ends, as it always did.
  const autoRef = useRef(false);
  const openingEndedRef = useRef(false);

  const finishOpening = useCallback(() => {
    openingEndedRef.current = false;
    finishSuperBonusBlackout();
    restoreSuperMaxBlackoutOnDraw();
    finishBonusOpeningPresentation();
  }, []);
  /** The opening is revealed far enough for a DRAW to start the first game. */
  const openingRevealed = () => {
    const current = getBonusPresentationState();
    return current.bonusOpeningType !== "superMax" || current.bonusOpeningStage === "max";
  };
  const completeOpeningStage = useCallback(() => {
    const current = getBonusPresentationState();
    if (!current.bonusOpeningVisible) return;
    if (current.bonusOpeningType === "superMax" && current.bonusOpeningStage === "main") {
      beginSuperMaxBlackout();
      enterBonusFreeze();
    } else if (current.bonusOpeningType === "superMax" && current.bonusOpeningStage === "freeze") {
      enterBonusOpeningMax();
    } else if (autoRef.current) {
      finishOpening();
    } else {
      // The last clip has played out. It stays on screen, on its final frame,
      // until DRAW starts the first game: the bonus never drops back to the
      // battle table between its opening and its first draw.
      openingEndedRef.current = true;
      finishSuperBonusBlackout();
    }
  }, [finishOpening]);

  useEffect(() => {
    const onAuto = (event: Event) => {
      autoRef.current = event instanceof CustomEvent && Boolean(event.detail);
      if (autoRef.current && openingEndedRef.current) finishOpening();
    };
    window.addEventListener("battle:set-auto", onAuto);
    return () => window.removeEventListener("battle:set-auto", onAuto);
  }, [finishOpening]);

  // An opening won off the Fatal result starts the moment that result has
  // finished showing: nothing of the judge or a BAR CHANCE is still up, and the
  // defeat beat has had its time. The judge's freeze movie hands over directly
  // (SlotJudge), so this is the path for when there was no judge to show.
  useEffect(() => {
    let timer = 0;
    let warmed = "";
    const check = () => {
      window.clearTimeout(timer);
      if (!getBonusPresentationState().autoOpeningQueued) return;
      // Load the opening while the result is still showing, so the handover
      // does not wait on the network.
      const src = getBonusOpeningVideo();
      if (warmed !== src) {
        warmed = src;
        const warm = document.createElement("video");
        warm.preload = "auto";
        warm.muted = true;
        warm.src = src;
      }
      if (getSlotJudge().phase !== "idle") return;
      const barPhase = getBarChanceState().phase;
      if (barPhase === "active" || barPhase === "distortion" || barPhase === "freeze") return;
      const wait = AUTO_OPENING_DEFEAT_BEAT_MS - autoBonusOpeningAgeMs();
      if (wait > 0) timer = window.setTimeout(check, wait);
      else startQueuedBonusOpening();
    };
    const detach = [
      subscribeBonusPresentation(check),
      subscribeSlotJudge(check),
      subscribeBarChance(check),
    ];
    check();
    return () => {
      window.clearTimeout(timer);
      detach.forEach((off) => off());
    };
  }, []);

  // The judge's freeze stays up under the opening until the opening is
  // actually moving, so nothing of the battle shows through the handover.
  const releaseJudge = useCallback(() => {
    if (getSlotJudge().phase === "success") clearSlotJudge();
  }, []);
  const finishReveal = useCallback(() => finishActiveBonusRevealVideo(), []);

  // Same identity the reveal <video> remounts on, so the cue fires once per
  // reveal — including repeats of the same clip, which bump revealKey.
  const revealCue = state.activeRevealVideo
    ? `${state.activeRevealVideo}-${state.revealKey}`
    : null;

  useEffect(() => {
    if (!revealCue) return;
    playSfx("chestOpenPoint");
  }, [revealCue]);

  // Freeze scheduler.
  //
  // A super max opens on a regular/super clip and the freeze cuts into it at
  // any random point after `minMs`. The upper bound is not configured: it is
  // whatever the clip actually playing allows (its duration minus the tail
  // guard), so the freeze uses the full length of a long opening and still
  // always fires on a short one.
  useEffect(() => {
    if (!state.bonusOpeningVisible) return;
    if (state.bonusOpeningType !== "superMax") return;
    if (state.bonusOpeningStage !== "main") return;

    const { minMs, tailGuardMs } = patchConfig.bonusType.freeze;

    let timer = 0;
    let cancelled = false;
    let scheduled = false;

    // Duration is only known once the clip reports it, so the roll waits for
    // metadata rather than guessing a length.
    const probe = document.createElement("video");
    probe.preload = "metadata";
    probe.src = getBonusOpeningVideo();

    const schedule = (durationMs: number | null) => {
      if (cancelled || scheduled) return;
      scheduled = true;

      // Unknown duration: fire at the floor rather than risk a cut that never
      // lands, since a missed freeze would strand a super max on its cover.
      const latest =
        durationMs === null ? minMs : Math.max(minMs, durationMs - tailGuardMs);

      timer = window.setTimeout(() => {
        beginSuperMaxBlackout();
        enterBonusFreeze();
      }, minMs + Math.random() * (latest - minMs));
    };

    probe.onloadedmetadata = () => {
      const ms = probe.duration * 1000;
      schedule(Number.isFinite(ms) && ms > 0 ? ms : null);
    };
    probe.onerror = () => schedule(null);
    const metadataTimer = window.setTimeout(() => schedule(null), 1000);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      window.clearTimeout(metadataTimer);
      probe.onloadedmetadata = null;
      probe.onerror = null;
    };
  }, [
    state.bonusOpeningVisible,
    state.bonusOpeningType,
    state.bonusOpeningStage,
  ]);

  // Super Bonus has one 50% blackout roll per opening. When selected, it may
  // begin at any point in the opening clip and remains dark until that clip
  // completes. Super MAX is handled by the freeze scheduler above.
  useEffect(() => {
    if (!state.bonusOpeningVisible) return;
    if (state.bonusOpeningType !== "super") return;
    if (state.bonusOpeningStage !== "main") return;
    if (Math.random() >= cabinetSignalConfig.superBonusBlackout.chance) return;

    let timer = 0;
    let cancelled = false;
    const probe = document.createElement("video");
    probe.preload = "metadata";
    probe.src = getBonusOpeningVideo();

    const schedule = (durationMs: number) => {
      if (cancelled) return;
      timer = window.setTimeout(
        beginSuperBonusBlackout,
        Math.random() * Math.max(0, durationMs - 250)
      );
    };

    probe.onloadedmetadata = () => {
      const durationMs = probe.duration * 1000;
      schedule(Number.isFinite(durationMs) && durationMs > 0 ? durationMs : 4000);
    };
    probe.onerror = () => schedule(4000);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      probe.onloadedmetadata = null;
      probe.onerror = null;
    };
  }, [
    state.bonusOpeningVisible,
    state.bonusOpeningType,
    state.bonusOpeningStage,
  ]);

  useEffect(() => {
    const skipBonusVideo = () => {
      if (state.activeChestBeat) {
        finishActiveChestBeat();
      } else if (state.activeRevealVideo) {
        finishReveal();
      } else if (state.bonusOpeningVisible) {
        // A super max still to reveal steps on to its freeze / max clip.
        if (!openingRevealed()) {
          completeOpeningStage();
          return;
        }
        // Otherwise this press is the bonus's first draw: the opening ends
        // here and the same press deals the first game.
        finishOpening();
        window.dispatchEvent(new Event("battle:request-draw"));
      }
    };

    window.addEventListener("battle:skip-bonus-video", skipBonusVideo);
    return () => window.removeEventListener("battle:skip-bonus-video", skipBonusVideo);
  }, [completeOpeningStage, finishOpening, finishReveal, state.activeChestBeat, state.activeRevealVideo, state.bonusOpeningVisible]);

  if (!state.bonusOverlayVisible && !isPreview) return null;

  return (
    <div
      className="bonus-presentation-layer"
      style={{
        position: "absolute",
        inset: 0,
        zIndex: 9998,
        pointerEvents: state.bonusResultVisible && !isPreview ? "auto" : "none",
        overflow: "hidden",
        display: "flex",
        justifyContent: "center",
        alignItems: "center",
      }}
    >
      {state.bonusOpeningVisible && (
        <SafeCompletionVideo
          key={`bonus-opening-${state.bonusOpeningStage}`}
          src={getBonusOpeningVideo()}
          // Remounts the <video> at each stage, which is what makes the freeze
          // cut in over the running opening rather than queue behind it.
          completionKey={`bonus-opening-${state.bonusOpeningStage}`}
          onComplete={completeOpeningStage}
          onPlaying={releaseJudge}
        />
      )}

      {state.bonusGameText && (
        <div className="bonus-game-banner">{state.bonusGameText}</div>
      )}

      {state.activeChestBeat && (
        <BonusChestAttack key={state.activeChestBeat.key} beat={state.activeChestBeat} />
      )}

      {state.activeRevealVideo && (
        <SafeCompletionVideo
          key={`${state.activeRevealVideo}-${state.revealKey}`}
          src={state.activeRevealVideo}
          completionKey={`${state.activeRevealVideo}-${state.revealKey}`}
          onComplete={finishReveal}
        />
      )}

      {(state.bonusResultVisible || isPreview) && (
        <div className="bonus-result-overlay" role="status" aria-live="polite">
          <div className="bonus-result-plaque">
            <img className="bonus-result-plaque-frame" src="/images/battle-ui/production/v1/transparent/bonus-total-plaque-frame-v1.png" alt="" />
            <div className="bonus-result-plaque-content">
              <p className="bonus-result-heading">Total Bonus Points</p>
              <div className="bonus-result-total" aria-label={`${bonusPoints} bonus points`}>
                <BattleDigitStrip value={bonusPoints} style="jackpot-relic" />
                <small>P</small>
              </div>
              {/* The total is already shown large above; repeating it here
                  just duplicated the same number on one screen. */}
              <div className="bonus-result-confirmation">
                <span>Collection ready</span>
                {!isPreview && (
                  <button
                    type="button"
                    className="bonus-result-continue"
                    onClick={() => window.dispatchEvent(new Event("battle:confirm-bonus-result"))}
                  >
                    Continue
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
