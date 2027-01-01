"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { PointerEvent } from "react";
import { playSfx, type SfxName } from "@/lib/audio/sfxStore";
import { getPlayerCharacterName } from "@/lib/battle-pixi/config/characterNames";
import { bestCardLast, type OpeningPlan } from "@/lib/gacha/openingPlan";
import PackReveal3D from "./PackReveal3D";
import type { RevealCard } from "./pack-reveal/types";
import type { OpeningCue, OpeningPhase, SealScene } from "./seal-opening/scene";
import styles from "./SealOpening.module.css";

export type SealOpeningProps = {
  /** In pull order. The best card is shown last; the order itself is not changed. */
  cards: readonly RevealCard[];
  plan: OpeningPlan;
  /** The pack is back and about to open. */
  onOpened: () => void;
  /** Every card has been seen, or the player went to the list. */
  onComplete: () => void;
};

// The gates run on the original film's sound. The cards themselves turn over silently.
const CUES: Record<OpeningCue, SfxName> = {
  land: "attackOnTarget",
  tear: "discard",
};
/** The same freeze film as before, with its own sound. */
const FREEZE_VIDEO = "/videos/freeze.mp4";
const LOAD_LIMIT_MS = 15000;
const within = (value: number, limit: number) => Math.max(-limit, Math.min(limit, value));

export default function SealOpening({ cards, plan, onOpened, onComplete }: SealOpeningProps) {
  const shown = useMemo(() => bestCardLast(cards), [cards]);
  const host = useRef<HTMLDivElement>(null);
  const scene = useRef<SealScene | null>(null);
  const callbacks = useRef({ onOpened, onComplete });
  const opened = useRef(false);
  const complete = useRef(false);
  const pointer = useRef<{ id: number; x: number; y: number; moved: boolean } | null>(null);
  const [phase, setPhase] = useState<OpeningPhase | "loading">("loading");
  const [index, setIndex] = useState(0);
  const sound = useRef<HTMLAudioElement>(null);
  const freeze = useRef<HTMLVideoElement>(null);
  const [freezing, setFreezing] = useState(false);
  const [failed, setFailed] = useState(false);
  // A parent re-render must not restart an opening that is under way.
  const initial = useRef({ shown, plan });

  useEffect(() => { callbacks.current = { onOpened, onComplete }; }, [onOpened, onComplete]);

  const open = () => {
    if (opened.current) return;
    opened.current = true;
    callbacks.current.onOpened();
  };

  const thaw = () => {
    setFreezing(false);
    scene.current?.thaw();
  };
  const skip = () => {
    sound.current?.pause();
    freeze.current?.pause();
    setFreezing(false);
    scene.current?.skip();
  };

  useEffect(() => {
    const abort = new AbortController();
    const fail = () => {
      if (abort.signal.aborted) return;
      window.clearTimeout(timeout);
      abort.abort();
      scene.current = null;
      // The plain pack scene has its own fallback for devices without WebGL.
      setFailed(true);
      open();
    };
    const timeout = window.setTimeout(fail, LOAD_LIMIT_MS);
    void import("./seal-opening/scene").then(async ({ createSealScene }) => {
      if (abort.signal.aborted || !host.current) return;
      const built = await createSealScene(host.current, {
        cards: initial.current.shown,
        plan: initial.current.plan,
        reduced: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
        signal: abort.signal,
        onPhase: (next, current) => {
          setPhase(next);
          setIndex(current);
          if (next !== "gates") open();
        },
        onCue: (cue) => playSfx(CUES[cue], { force: true }),
        soundTime: (play) => {
          const track = sound.current;
          if (!track || track.paused || track.ended || track.seeking || track.readyState < 3) return null;
          // It started late: jump to where the picture already is.
          if (play - track.currentTime > 0.2) { track.currentTime = play; return null; }
          return track.currentTime;
        },
        onFreeze: () => {
          sound.current?.pause();
          setFreezing(true);
          const video = freeze.current;
          // A film that cannot play must never hold the pull back.
          if (!video) thaw();
          else void video.play().catch(() => { video.muted = true; return video.play(); }).catch(thaw);
        },
        onFail: fail,
      });
      window.clearTimeout(timeout);
      if (abort.signal.aborted) { built.dispose(); return; }
      scene.current = built;
      // Without permission to play, the opening simply runs silent.
      if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) void sound.current?.play().catch(() => {});
    }).catch(fail);
    return () => {
      window.clearTimeout(timeout);
      abort.abort();
      scene.current = null;
    };
  }, []);

  const finish = () => {
    if (complete.current) return;
    complete.current = true;
    open();
    callbacks.current.onComplete();
  };
  const ready = phase === "ready";
  const last = index + 1 >= shown.length;
  const advance = () => {
    if (!ready) return;
    if (last) { finish(); return; }
    scene.current?.advance();
  };

  const down = (event: PointerEvent<HTMLDivElement>) => {
    if (!ready || event.isPrimary === false || event.button > 0) return;
    pointer.current = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const move = (event: PointerEvent<HTMLDivElement>) => {
    if (!ready) return;
    const held = pointer.current;
    if (!held) {
      // A mouse tilts the card just by passing over it.
      if (event.pointerType !== "mouse" || event.buttons) return;
      const box = event.currentTarget.getBoundingClientRect();
      scene.current?.tilt(
        within(((event.clientX - box.left) / Math.max(1, box.width) - 0.5) * 1.2, 0.4),
        within(((event.clientY - box.top) / Math.max(1, box.height) - 0.5) * 0.8, 0.3),
      );
      return;
    }
    if (held.id !== event.pointerId) return;
    const dx = event.clientX - held.x;
    const dy = event.clientY - held.y;
    if (Math.hypot(dx, dy) > 8) held.moved = true;
    scene.current?.tilt(within(dx / 85, 1.2), within(dy / 85, 1));
  };
  const up = (event: PointerEvent<HTMLDivElement>, cancelled = false) => {
    const held = pointer.current;
    if (!held || held.id !== event.pointerId) return;
    pointer.current = null;
    scene.current?.tilt(0, 0);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    if (!cancelled && !held.moved) advance();
  };

  if (failed) return <PackReveal3D cards={shown} onComplete={finish} packImage="/images/pack-isolated-legends-v1-r01.png" />;

  const card = shown[index];
  const inHand = ready || phase === "sliding";
  return (
    <section className={styles.root} data-phase={phase} data-index={index} aria-label="カードパック開封">
      <div
        className={styles.stage}
        data-ready={ready}
        role="button"
        tabIndex={0}
        aria-disabled={!ready}
        aria-label={ready ? `${card ? getPlayerCharacterName(card).label : "カード"}。タップまたはEnterで次のカード。ドラッグで傾ける。` : "パックを開封中"}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={(event) => up(event)}
        onPointerCancel={(event) => up(event, true)}
        onPointerLeave={() => { if (!pointer.current) scene.current?.tilt(0, 0); }}
        onDragStart={(event) => event.preventDefault()}
        onKeyDown={(event) => {
          if (event.key !== "Enter" && event.key !== " ") return;
          event.preventDefault();
          if (!event.repeat) advance();
        }}
      >
        <div ref={host} className={styles.canvas} aria-hidden="true" />
      </div>
      <audio ref={sound} src={plan.film.sound} preload="auto" />
      {plan.freezeAt !== null && (
        <video ref={freeze} className={styles.freeze} data-on={freezing} src={FREEZE_VIDEO} preload="auto" playsInline onEnded={thaw} onError={() => { if (freezing) thaw(); }} />
      )}
      {phase === "loading" && <p className={styles.loading} role="status">LOADING</p>}
      {inHand ? (
        <>
          <span className={`${styles.count} ${styles.arrive}`}>{index + 1} / {shown.length}</span>
          <footer className={`${styles.foot} ${styles.arrive}`}>
            <div className={styles.name} aria-live="polite" aria-atomic="true">
              {ready && card && <><b><em data-rarity={card.rarity}>{card.rarity}</em>{getPlayerCharacterName(card).label}</b><span>タップで次へ · ドラッグでカードを傾ける</span></>}
            </div>
            <div className={styles.controls}>
              <button type="button" onClick={advance} disabled={!ready}>{last ? "最後のカードを見終える" : "次のカード"}</button>
              <button type="button" className={styles.quiet} onClick={finish}>一覧へスキップ</button>
            </div>
          </footer>
        </>
      ) : phase !== "loading" && (
        <button type="button" className={styles.skip} onClick={skip}>スキップ</button>
      )}
    </section>
  );
}
