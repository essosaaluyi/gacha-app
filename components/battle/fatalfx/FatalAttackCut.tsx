"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { getSfxMuted } from "@/lib/audio/sfxStore";
import {
  getFatalAttackCutSources,
  getFatalAttackCutState,
  hideFatalAttackCut,
  hideFatalAttackCutIfCurrent,
  playFatalAttackCut,
  subscribeFatalAttackCut,
} from "@/lib/battle-pixi/state/fatalAttackCutStore";
import { isFatalModeActive, subscribeFatalMode } from "@/lib/battle-pixi/state/fatalModeStore";
import { isFatalModeWindowOpen, subscribeFatalModeWindow } from "@/lib/battle-pixi/state/fatalModeWindowStore";
import { getPlayerFatalModeOpeningState, subscribePlayerFatalModeOpening } from "@/lib/battle-pixi/state/playerFatalModeOpeningStore";
import FatalMovieFrame from "./FatalMovieFrame";
import { DEFAULT_FREEZE } from "./fatalFxSettings";

const PREVIEW_SOURCES: Record<string, string> = {
  "1": "/videos/battle-assets/fatal-attack/r1a1.v2.mp4",
  "2": "/videos/battle-assets/fatal-attack/r1a2.v3.mp4",
  "3": "/videos/battle-assets/fatal-attack/e1beforehit.v1.mp4",
};

const previewParam = () =>
  process.env.NODE_ENV === "production" ? null : new URLSearchParams(window.location.search).get("fatalAttackCut");

/** Backup check for a first frame, should requestVideoFrameCallback stay silent. */
const FIRST_FRAME_POLL_MS = 250;

type Layer = { key: number; src: string };

/**
 * Full-screen attack movie for the player's Fatal Mode draws.
 *
 * The cabinet stays playable underneath: the next draw cuts to the next scene.
 * If the movie runs out first it holds on its last frame, with soft-focus
 * edges, concentration lines and a small breathing zoom, until that draw.
 *
 * Cut to cut, the outgoing movie stays on screen (paused, silent) until the
 * incoming one has painted its first frame. A fresh <video> is empty until it
 * decodes, so swapping straight to it flashed the frame's black backing.
 */
export default function FatalAttackCut() {
  const cut = useSyncExternalStore(subscribeFatalAttackCut, getFatalAttackCutState, getFatalAttackCutState);
  const fatalActive = useSyncExternalStore(subscribeFatalMode, isFatalModeActive, () => false);
  const windowOpen = useSyncExternalStore(subscribeFatalModeWindow, isFatalModeWindowOpen, () => false);
  const opening = useSyncExternalStore(subscribePlayerFatalModeOpening, getPlayerFatalModeOpeningState, getPlayerFatalModeOpeningState);
  const [layers, setLayers] = useState<Layer[]>([]);
  const [readyKey, setReadyKey] = useState(0);
  const [frozenKey, setFrozenKey] = useState(0);

  // Buffer the movies as soon as Fatal Mode begins, so the first frame is
  // ready by the time a draw asks for it.
  useEffect(() => {
    if (!fatalActive) return;
    const warmers = getFatalAttackCutSources().map((src) => {
      const video = document.createElement("video");
      video.preload = "auto";
      video.muted = true;
      video.src = src;
      video.load();
      return video;
    });
    return () => warmers.forEach((video) => { video.removeAttribute("src"); video.load(); });
  }, [fatalActive]);

  // Dev-only preview: /battle?fatalAttackCut=1 (or 2) plays the movie once.
  useEffect(() => {
    const src = PREVIEW_SOURCES[previewParam() ?? ""];
    if (!src) return;
    const timer = window.setTimeout(() => playFatalAttackCut(src), 2500);
    return () => window.clearTimeout(timer);
  }, []);

  // Fatal Mode over and its last result shown: nothing of it stays on screen.
  useEffect(() => {
    if (!windowOpen && !previewParam()) hideFatalAttackCut();
  }, [windowOpen]);

  // Decode cut 1 behind the shutter. Its playback clock and sound wait for
  // the title to finish, so it can appear immediately at the cut.
  const { active, key: cutKey, src: cutSrc, delayMs } = cut;
  const waitingForOpening = opening.active && opening.matchup !== null;
  useEffect(() => {
    if (!active || !cutSrc) return;
    const timer = window.setTimeout(
      () => setLayers((previous) => [...previous.filter((layer) => layer.key < cutKey).slice(-1), { key: cutKey, src: cutSrc }]),
      delayMs,
    );
    return () => window.clearTimeout(timer);
  }, [active, cutKey, cutSrc, delayMs]);

  // Only this run's cuts may show. Until the newest has a frame of its own,
  // the one before it holds the screen underneath.
  const live = active ? layers.filter((layer) => layer.key >= cut.runStart && layer.key <= cutKey) : [];
  const newest = live.length > 0 ? live[live.length - 1] : null;
  const newestReady = newest !== null && readyKey >= newest.key;
  const shown = newest && newestReady ? [newest] : live.slice(-2);

  if (shown.length === 0) return null;

  return (
    <>
      {shown.map((layer) => (
        <CutLayer
          key={layer.key}
          layer={layer}
          playing={layer.key === cutKey && !waitingForOpening}
          ready={!waitingForOpening && (layer !== newest || newestReady)}
          frozen={frozenKey === layer.key}
          onReady={() => setReadyKey((key) => Math.max(key, layer.key))}
          onEnded={() => setFrozenKey(layer.key)}
        />
      ))}
    </>
  );
}

/**
 * One cut's movie. It plays while it is the newest cut; once a newer one takes
 * over it is paused at once (the draw cuts the sound) but stays painted until
 * the newer one reports its first frame.
 */
function CutLayer({ layer, playing, ready, frozen, onReady, onEnded }: {
  layer: Layer;
  playing: boolean;
  ready: boolean;
  frozen: boolean;
  onReady: () => void;
  onEnded: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const onReadyRef = useRef(onReady);
  useEffect(() => { onReadyRef.current = onReady; });

  // A video taken off the page keeps playing its sound, so leaving the page
  // has to stop it by hand. The cleanup strips the source; a StrictMode re-run
  // (setup, cleanup, setup on the same element) puts it back.
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (video.getAttribute("src") !== layer.src) {
      video.setAttribute("src", layer.src);
      video.load();
    }
    return () => {
      video.pause();
      video.removeAttribute("src");
      video.load();
    };
  }, [layer.src]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (!playing) {
      video.pause();
      const markDecoded = () => onReadyRef.current();
      if (video.readyState >= video.HAVE_CURRENT_DATA) markDecoded();
      else video.addEventListener("loadeddata", markDecoded, { once: true });
      return () => video.removeEventListener("loadeddata", markDecoded);
    }
    let cancelled = false;
    const markReady = () => { if (!cancelled) onReadyRef.current(); };
    video.muted = getSfxMuted();
    if (video.currentTime !== 0) video.currentTime = 0;
    // The first frame actually presented, not merely "play() resolved".
    if (typeof video.requestVideoFrameCallback === "function") video.requestVideoFrameCallback(markReady);
    else video.addEventListener("playing", markReady, { once: true });
    // Autoplay can still be refused with sound; fall back to a silent run
    // rather than leaving a frozen first frame over the battle. A rejection
    // that arrives after this cut was replaced belongs to no one.
    video.play().catch(() => {
      if (cancelled) return;
      video.muted = true;
      video.play().catch(() => { if (!cancelled) hideFatalAttackCutIfCurrent(layer.key); });
    });
    // Should the frame callback never come, a decoded frame is enough. Never
    // reveal an element that has nothing to show: that is the black flash.
    const poll = window.setInterval(() => { if (video.readyState >= 2) markReady(); }, FIRST_FRAME_POLL_MS);
    return () => { cancelled = true; window.clearInterval(poll); video.pause(); };
  }, [playing, layer.key]);

  return (
    <FatalMovieFrame
      src={layer.src}
      settings={DEFAULT_FREEZE}
      frozen={frozen}
      ready={ready}
      videoRef={videoRef}
      onEnded={onEnded}
      onError={() => hideFatalAttackCutIfCurrent(layer.key)}
    />
  );
}
