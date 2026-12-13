"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import GameInterruptCutIn, { preloadMamiInterruptCutIn } from "@/components/battle/GameInterruptCutIn";
import EnemyFatalTease from "@/components/battle/EnemyFatalTease";
import FatalCutIn from "@/components/battle/fatalfx/FatalCutIn";
import { DEFAULT_FATAL_FX, TIER_LABEL } from "@/components/battle/fatalfx/fatalFxSettings";
import { auditionSfx } from "@/lib/audio/sfxStore";
import { getEnemyCharacterName, getPlayerCharacterName } from "@/lib/battle-pixi/config/characterNames";
import { battleEnemies } from "@/lib/battle-pixi/config/enemyConfig";
import { getInterruptCutInDuration, isMamiInterruptCutIn } from "@/lib/battle-pixi/presentation/cutInRules";
import { FATAL_CUT_IN_TIERS, type FatalCutInTier } from "@/lib/battle-pixi/presentation/fatalCutInPlan";
import { currentPlayerCardImage } from "@/lib/cards/cardAssets";
import { cards } from "@/lib/game-config/generated";
import styles from "./workstation.module.css";

const modes = [
  { id: "interrupt", label: "割り込み" },
  { id: "fatal", label: "フェイタル中の子役" },
  { id: "enemy", label: "敵フェイタル予兆" },
] as const;
type Mode = (typeof modes)[number]["id"];
type EnemyStep = 1 | 2 | 3 | "warning";
type Run = { id: number; enemyStep: EnemyStep };

const players = cards.map((card) => ({
  ...getPlayerCharacterName(card),
  shortCode: card.name,
  image: currentPlayerCardImage(card.image),
}));
const enemies = Object.values(battleEnemies).map((enemy) => ({
  ...getEnemyCharacterName(enemy),
  shortCode: "E" + enemy.id,
  image: enemy.image,
}));

export default function RosterCutInPreview() {
  const [mode, setMode] = useState<Mode>("interrupt");
  const [playerCode, setPlayerCode] = useState(players[0].code);
  const [enemyCode, setEnemyCode] = useState(enemies[0].code);
  const [tier, setTier] = useState<FatalCutInTier>("white");
  const [sound, setSound] = useState(true);
  const [soundError, setSoundError] = useState(false);
  const [assetStatus, setAssetStatus] = useState<{ key: string; ready: boolean } | null>(null);
  const [run, setRun] = useState<Run | null>(null);
  const nextId = useRef(0);
  const audio = useRef<AbortController | null>(null);

  const enemyMode = mode === "enemy";
  const roster = enemyMode ? enemies : players;
  const selection = enemyMode ? enemyCode : playerCode;
  const fighter = roster.find(({ code }) => code === selection) ?? roster[0];
  const { image } = fighter;
  const hasFinalInterrupt = mode === "interrupt" && isMamiInterruptCutIn(image);
  const interruptDuration = getInterruptCutInDuration(image);
  const assetKey = hasFinalInterrupt ? image + "#mami-v1" : image;
  const imageReady = assetStatus?.key === assetKey && assetStatus.ready;
  const imageError = assetStatus?.key === assetKey && !assetStatus.ready;
  const runId = run?.id;

  useEffect(() => () => audio.current?.abort(), []);

  useEffect(() => {
    let cancelled = false;
    const cardImage = new window.Image();
    cardImage.src = image;
    const resources = [cardImage.decode()];
    if (hasFinalInterrupt) resources.push(preloadMamiInterruptCutIn().then(() => undefined));
    void Promise.all(resources).then(
      () => { if (!cancelled) setAssetStatus({ key: assetKey, ready: true }); },
      () => { if (!cancelled) setAssetStatus({ key: assetKey, ready: false }); },
    );
    return () => { cancelled = true; };
  }, [assetKey, hasFinalInterrupt, image]);

  const finish = useCallback(() => {
    setRun((current) => current?.id === runId ? null : current);
  }, [runId]);

  useEffect(() => {
    if (runId === undefined || mode === "fatal") return;
    if (mode === "interrupt") {
      const timer = window.setTimeout(finish, interruptDuration);
      return () => window.clearTimeout(timer);
    }

    // The game advances on card stops. Space those stops for standalone playback.
    const sequence = [[560, 2], [1120, 3], [1680, "warning"]] as const;
    const timers = sequence.map(([delay, enemyStep]) =>
      window.setTimeout(() => {
        setRun((current) => current?.id === runId ? { id: runId, enemyStep } : current);
      }, delay)
    );
    timers.push(window.setTimeout(finish, 1680 + 650));
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, [finish, interruptDuration, mode, runId]);

  function selectFighter(code: string) {
    if (code === selection) return;
    stop();
    if (enemyMode) setEnemyCode(code);
    else setPlayerCode(code);
  }

  function stop() {
    audio.current?.abort();
    setSoundError(false);
    setRun(null);
  }

  function start() {
    if (!imageReady) return;
    audio.current?.abort();
    setSoundError(false);
    setRun({ id: ++nextId.current, enemyStep: 1 });
    if (sound && !enemyMode) {
      const controller = new AbortController();
      audio.current = controller;
      void auditionSfx("cutIn", 1, controller.signal).catch(() => {
        if (!controller.signal.aborted) setSoundError(true);
      });
    }
  }

  return (
    <section className={styles.preview} aria-label="キャラクター別の現行演出">
      <div className={styles.modes} role="group" aria-label="演出を選択">
        {modes.map(({ id, label }) => (
          <button key={id} type="button" aria-pressed={mode === id} onClick={() => {
            if (mode === id) return;
            setMode(id);
            stop();
          }}>
            {label}
          </button>
        ))}
      </div>

      <div className={styles.layout}>
        <section className={styles.viewer} aria-label="再生画面">
          <div className={styles.stage} data-playing={Boolean(run)}>
            {run && mode === "interrupt" && (
              <GameInterruptCutIn
                key={run.id}
                asset={image}
                label={fighter.label}
                durationMs={interruptDuration}
              />
            )}
            {run && mode === "fatal" && (
              <FatalCutIn
                settings={{ ...DEFAULT_FATAL_FX.cutIn, imageSrc: image }}
                tier={tier}
                playKey={run.id}
                onDone={finish}
              />
            )}
            {run && enemyMode && (
              <EnemyFatalTease
                key={run.id}
                active
                stage={run.enemyStep === "warning" ? "warning" : "anticipation"}
                stops={run.enemyStep === "warning" ? 3 : run.enemyStep}
                enemyImage={image}
                enemyName={fighter.label}
              />
            )}
          </div>

          <div className={styles.transport}>
            <button type="button" className={styles.play} onClick={start} disabled={!imageReady}>
              {run ? "最初から再生" : "再生"}
            </button>
            <button type="button" onClick={stop} disabled={!run}>停止</button>
            {!enemyMode && (
              <label className={styles.check}>
                <input type="checkbox" checked={sound} onChange={(event) => {
                  setSound(event.target.checked);
                  if (!event.target.checked) {
                    audio.current?.abort();
                    setSoundError(false);
                  }
                }} />
                効果音
              </label>
            )}
            <span role="status" className={styles.status}>
              {imageError && "演出素材を読み込めませんでした"}
              {!imageError && !imageReady && "演出素材を読み込み中"}
              {imageReady && (soundError ? "効果音を再生できませんでした" : run ? "再生中" : "")}
            </span>
          </div>
        </section>

        <aside className={styles.selector} aria-label="キャラクター選択">
          <div className={styles.fighter}>
            <Image src={image} alt="" width={72} height={108} unoptimized />
            <div>
              <span>{fighter.code}</span>
              <h2>{fighter.displayName || fighter.code}</h2>
              {hasFinalInterrupt && <span>正式版 v1</span>}
            </div>
          </div>

          <div className={styles.roster} role="group" aria-label={enemyMode ? "敵キャラクター" : "味方キャラクター"}>
            {roster.map((entry) => (
              <button
                key={entry.code}
                type="button"
                aria-label={entry.label}
                aria-pressed={entry.code === selection}
                onClick={() => selectFighter(entry.code)}
              >
                {entry.shortCode}
              </button>
            ))}
          </div>

          {mode === "fatal" && (
            <label className={styles.field}>
              カットインの色
              <select value={tier} onChange={(event) => {
                const nextTier = FATAL_CUT_IN_TIERS.find((value) => value === event.target.value);
                if (nextTier) {
                  setTier(nextTier);
                  stop();
                }
              }}>
                {FATAL_CUT_IN_TIERS.map((value) => <option key={value} value={value}>{TIER_LABEL[value]}</option>)}
              </select>
            </label>
          )}
        </aside>
      </div>
    </section>
  );
}
