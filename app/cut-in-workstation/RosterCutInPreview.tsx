"use client";

import Image from "next/image";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import GameInterruptCutIn, { preloadCutIn } from "@/components/battle/GameInterruptCutIn";
import EnemyFatalTease from "@/components/battle/EnemyFatalTease";
import { auditionSfx } from "@/lib/audio/sfxStore";
import { getEnemyCharacterName, getPlayerCharacterName } from "@/lib/battle-pixi/config/characterNames";
import { battleEnemies } from "@/lib/battle-pixi/config/enemyConfig";
import { CUT_IN_DURATION_MS, CUT_IN_FRAME_COUNT } from "@/lib/battle-pixi/presentation/cutInRules";
import { getEnemyCutInPortrait } from "@/lib/battle-pixi/presentation/premiumCutInPortraits";
import { FATAL_CUT_IN_TIERS } from "@/lib/battle-pixi/presentation/fatalCutInPlan";
import {
  CUT_IN_COLOR_LABEL, parseInterruptColor, readInterruptColorValue, saveInterruptColor,
  subscribeInterruptColors, type CutInColor,
} from "@/lib/battle-pixi/presentation/cutInColor";
import {
  commitCutInPlacement, emptyCutInPlacementSnapshot, getDefaultCutInPlacement, parseCutInPlacement,
  readCutInPlacement, sameCutInPlacement, subscribeToCutInPlacement, type CutInPortraitPlacement,
} from "@/lib/battle-pixi/presentation/cutInPortraitPlacement";
import { currentPlayerCardImage } from "@/lib/cards/cardAssets";
import { cards } from "@/lib/game-config/generated";
import CutInPlacementPanel from "./CutInPlacementPanel";
import styles from "./workstation.module.css";

const getServerColor = () => "";
const PREVIEW_FRAME = 35;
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
  const [enemyMode, setEnemyMode] = useState(false);
  const [playerCode, setPlayerCode] = useState(players[0].code);
  const [enemyCode, setEnemyCode] = useState(enemies[0].code);
  const [draft, setDraft] = useState<CutInColor | null>(null);
  const [placementDrafts, setPlacementDrafts] = useState<Partial<Record<string, CutInPortraitPlacement>>>({});
  const [placementMessage, setPlacementMessage] = useState("");
  const [still, setStill] = useState<number | null>(PREVIEW_FRAME);
  const [saveMessage, setSaveMessage] = useState("");
  const [sound, setSound] = useState(true);
  const [soundError, setSoundError] = useState(false);
  const [assetStatus, setAssetStatus] = useState<{ key: string; ready: boolean } | null>(null);
  const [run, setRun] = useState<Run | null>(null);
  const nextId = useRef(0);
  const audio = useRef<AbortController | null>(null);

  const roster = enemyMode ? enemies : players;
  const selection = enemyMode ? enemyCode : playerCode;
  const fighter = roster.find(({ code }) => code === selection) ?? roster[0];
  const { image } = fighter;
  const savedValue = useSyncExternalStore(subscribeInterruptColors, () => readInterruptColorValue(image), getServerColor);
  const savedColor = parseInterruptColor(savedValue);
  const { tier, hue } = draft ?? savedColor;
  const savedPlacement = useSyncExternalStore(
    subscribeToCutInPlacement, () => readCutInPlacement(image), emptyCutInPlacementSnapshot,
  );
  const defaultPlacement = getDefaultCutInPlacement(image);
  const committedPlacement = useMemo(() => parseCutInPlacement(image, savedPlacement), [image, savedPlacement]);
  const placement = placementDrafts[image] ?? committedPlacement;
  const placementDirty = !sameCutInPlacement(placement, committedPlacement);
  const imageReady = assetStatus?.key === image && assetStatus.ready;
  const imageError = assetStatus?.key === image && !assetStatus.ready;
  const runId = run?.id;
  const enemyStep = run?.enemyStep ?? 3;

  useEffect(() => () => audio.current?.abort(), []);

  useEffect(() => {
    let cancelled = false;
    let prepared: Promise<unknown>;
    if (enemyMode) {
      const cardImage = new window.Image();
      cardImage.src = getEnemyCutInPortrait(image);
      prepared = cardImage.decode();
    } else {
      prepared = preloadCutIn(image);
    }
    void prepared.then(
      () => { if (!cancelled) setAssetStatus({ key: image, ready: true }); },
      () => { if (!cancelled) setAssetStatus({ key: image, ready: false }); },
    );
    return () => { cancelled = true; };
  }, [enemyMode, image]);

  const finish = useCallback(() => {
    setRun((current) => current?.id === runId ? null : current);
  }, [runId]);

  useEffect(() => {
    if (runId === undefined) return;
    if (!enemyMode) {
      const timer = window.setTimeout(finish, CUT_IN_DURATION_MS);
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
  }, [enemyMode, finish, runId]);

  function selectFighter(code: string) {
    if (code === selection) return;
    stop();
    setDraft(null);
    setSaveMessage("");
    setPlacementMessage("");
    if (enemyMode) setEnemyCode(code);
    else setPlayerCode(code);
    setStill(still ?? PREVIEW_FRAME);
  }

  function stop() {
    audio.current?.abort();
    setSoundError(false);
    setRun(null);
    setStill(null);
  }

  function start() {
    if (!imageReady) return;
    audio.current?.abort();
    setSoundError(false);
    setStill(null);
    setRun({ id: ++nextId.current, enemyStep: 1 });
    if (sound && !enemyMode) {
      const controller = new AbortController();
      audio.current = controller;
      void auditionSfx("cutIn", 1, controller.signal).catch(() => {
        if (!controller.signal.aborted) setSoundError(true);
      });
    }
  }

  function editColor(color: CutInColor) {
    audio.current?.abort();
    setRun(null);
    setSoundError(false);
    setSaveMessage("");
    setDraft(color);
    setStill(still ?? PREVIEW_FRAME);
  }

  function editPlacement(next: CutInPortraitPlacement) {
    stop();
    setPlacementDrafts((current) => ({ ...current, [image]: next }));
    setPlacementMessage("");
    setStill(still ?? PREVIEW_FRAME);
  }

  function savePlacement() {
    if (!placementDirty) return;
    if (!commitCutInPlacement(image, placement)) {
      setPlacementMessage("配置を保存できませんでした");
      return;
    }
    setPlacementDrafts((current) => {
      const next = { ...current };
      delete next[image];
      return next;
    });
    setPlacementMessage(fighter.shortCode + " の配置をコミットしました");
  }

  function updateSavedColor(color: CutInColor | null) {
    if (!saveInterruptColor(image, color)) {
      setSaveMessage("色を保存できませんでした");
      return;
    }
    setDraft(null);
    setSaveMessage(color ? "このブラウザーのボーナス割り込みに適用しました" : "既定色に戻しました");
  }

  return (
    <section className={styles.preview} aria-label="キャラクター別の現行演出">
      <div className={styles.layout}>
        <section className={styles.viewer} aria-label="再生画面">
          <div className={styles.stage}>
            {!enemyMode && imageReady && (run || still !== null) && (
              <GameInterruptCutIn
                key={run?.id ?? "still"}
                asset={image}
                label={fighter.label}
                color={{ tier, hue }}
                frame={still ?? undefined}
                placement={placement}
              />
            )}
            {enemyMode && imageReady && (run || still !== null) && (
              <EnemyFatalTease
                key={run?.id ?? "still"}
                active
                stage={enemyStep === "warning" ? "warning" : "anticipation"}
                stops={enemyStep === "warning" ? 3 : enemyStep}
                enemyImage={image}
                enemyName={fighter.label}
                placement={placement}
              />
            )}
          </div>

          <div className={styles.transport}>
            <button type="button" className={styles.play} onClick={start} disabled={!imageReady}>
              {run ? "最初から再生" : "再生"}
            </button>
            <button type="button" onClick={stop} disabled={!run && still === null}>停止</button>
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
          {!enemyMode && (
            <label className={styles.scrub}>
              <span>確認フレーム <output>{still === null ? "—" : still + 1}</output></span>
              <input
                type="range" aria-label="確認フレーム"
                min={0} max={CUT_IN_FRAME_COUNT - 1} value={still ?? 0} disabled={!imageReady}
                onChange={(event) => {
                  stop();
                  setStill(Number(event.target.value));
                }}
              />
            </label>
          )}
          <CutInPlacementPanel
            key={image}
            placement={placement}
            dirty={placementDirty}
            canReset={!sameCutInPlacement(placement, defaultPlacement)}
            message={placementMessage}
            onChange={(field, value) => editPlacement({ ...placement, [field]: value })}
            onReset={() => editPlacement(defaultPlacement)}
            onCommit={savePlacement}
          />
          {!enemyMode && (
            <fieldset className={styles.colors}>
              <legend>帯と発光の色</legend>
              <label className={styles.field}>
                プリセット
                <select value={tier} onChange={(event) => {
                  const selected = FATAL_CUT_IN_TIERS.find((value) => value === event.target.value);
                  if (selected) editColor({ tier: selected, hue: 0 });
                }}>
                  {FATAL_CUT_IN_TIERS.map((value) => <option key={value} value={value}>{CUT_IN_COLOR_LABEL[value]}</option>)}
                </select>
              </label>
              <label className={styles.hue}>
                <span>色相 <output>{hue}°</output></span>
                <input
                  type="range" aria-label="色相" min={-180} max={180} value={hue} disabled={tier === "white"}
                  onChange={(event) => editColor({ tier, hue: Number(event.target.value) })}
                />
              </label>
              <div className={styles.colorActions}>
                <button type="button" onClick={() => updateSavedColor({ tier, hue })}>割り込み色を保存</button>
                <button type="button" disabled={!savedValue && !draft} onClick={() => updateSavedColor(null)}>既定色に戻す</button>
              </div>
              <p>フェイタル中はゲームで決まる期待度の色を使います。</p>
              <span role="status" className={styles.status}>{saveMessage}</span>
            </fieldset>
          )}
        </section>

        <aside className={styles.selector} aria-label="キャラクター選択">
          <label className={styles.kind}>
            演出
            <select value={enemyMode ? "enemy" : "player"} onChange={(event) => {
              stop();
              setDraft(null);
              setSaveMessage("");
              setPlacementMessage("");
              setEnemyMode(event.target.value === "enemy");
              setStill(PREVIEW_FRAME);
            }}>
              <option value="player">カットイン（割り込み・フェイタル子役）</option>
              <option value="enemy">敵フェイタル予兆</option>
            </select>
          </label>
          <div className={styles.fighter}>
            <Image src={image} alt="" width={72} height={108} unoptimized />
            <div>
              <span>{fighter.code}</span>
              <h2>{fighter.displayName || fighter.code}</h2>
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

        </aside>
      </div>
    </section>
  );
}
