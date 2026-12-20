"use client";

import CroppedCardImage from "@/components/gacha/CroppedCardImage";

import CabinetTwoStepCards, { type TwoStepCardsHandle } from "@/components/battle/cabinet/CabinetTwoStepCards";
import type { CabinetEject3DGeometry } from "@/components/battle/cabinet/CabinetEjectCards3D";
import CabinetPlayerDock from "@/components/battle/cabinet/CabinetPlayerDock";
import EnemyFatalTease from "@/components/battle/EnemyFatalTease";
import FatalAttackPlaceholder from "@/components/battle/FatalAttackPlaceholder";
import FatalModeBand from "@/components/battle/fatalfx/FatalModeBand";
import FatalAttackCut from "@/components/battle/fatalfx/FatalAttackCut";
import BattlePanorama from "@/components/battle/BattlePanorama";
import SlotFxLayer from "@/components/battle/slotfx/SlotFxLayer";
import { getFatalPresentation, subscribeFatalPresentation, isFatalPresentationResolving } from "@/lib/battle-pixi/state/fatalPresentationStore";
import { parseFatalPreview } from "@/lib/battle-pixi/core/enemyFatalRoll";
import { getEnemyCharacterName, getPlayerCharacterName } from "@/lib/battle-pixi/config/characterNames";
import { PLAYER_CARD_BACK_IMAGE, playerCardFrontImage } from "@/lib/cards/cardAssets";
import BattleBackground from "@/components/battle/BattleBackground";
import BattleGameCounter from "@/components/battle/BattleGameCounter";
import BattleBetPayout from "@/components/battle/BattleBetPayout";
import BattleHUD from "@/components/battle/BattleHUD";
import BattleLog from "@/components/battle/BattleLog";
import BattlePixiStage from "@/components/battle/BattlePixiStage";
import BattleVfxOverlay from "@/components/battle/BattleVfxOverlay";
import BattleSpawnScene from "@/components/battle/BattleSpawnScene";
import BattleAtmosphere from "@/components/battle/BattleAtmosphere";
import BattleSummonPanel from "@/components/battle/BattleSummonPanel";
import CardOverviewDialog from "@/components/battle/CardOverviewDialog";
import { getCardOverview, getEnemyCardOverview, acquireCardOverviewLock, isCardOverviewOpen,
  subscribeCardOverview, type CardOverviewData } from "@/lib/battle-pixi/config/cardOverview";
import BattlePoints from "@/components/battle/BattlePoints";
import AttackFakeoutInsert from "@/components/battle/AttackFakeoutInsert";
import AttackLandRevealOverlay from "@/components/battle/AttackLandRevealOverlay";
import FakeoutChanceReveal from "@/components/battle/FakeoutChanceReveal";
import MissFakeCut from "@/components/battle/MissFakeCut";
import DefenseChallengeCut from "@/components/battle/DefenseChallengeCut";
import DefenseChallengeDevPanel from "@/components/battle/DefenseChallengeDevPanel";
import AllySummonCut from "@/components/battle/AllySummonCut";
import ChancePointsRevealOverlay from "@/components/battle/ChancePointsRevealOverlay";
import ChanceIconOverlay from "@/components/battle/ChanceIconOverlay";
import BonusOverlay from "@/components/battle/BonusOverlay";
import ResurrectionOverlay from "@/components/battle/ResurrectionOverlay";
import BarChanceOverlay from "@/components/battle/BarChanceOverlay";
import CollectionPhaseOverlay from "@/components/battle/CollectionPhaseOverlay";
import CollectionPointsHandoff from "@/components/battle/CollectionPointsHandoff";
import DefenseShieldOverlay from "@/components/battle/DefenseShieldOverlay";
import CabinetNiche3D from "@/components/battle/cabinet/CabinetNiche3D";
import CabinetTable3D from "@/components/battle/cabinet/CabinetTable3D";
import {
  dismissCollectionResult,
  getCollectionState,
  hydrateCollectionFromStorage,
  startCollectionPhase,
  subscribeCollection,
} from "@/lib/battle-pixi/state/collectionStore";
import StatsGraphPanel from "@/components/battle/StatsGraphPanel";
import EnemyAttackCounter from "@/components/battle/EnemyAttackCounter";
import RoundInsert from "@/components/battle/RoundInsert";
import RoundMeter from "@/components/battle/RoundMeter";
import BattleCutInOverlay from "@/components/battle/BattleCutInOverlay";
import ReelComboOverlay from "@/components/battle/ReelComboOverlay";
import dynamic from "next/dynamic";
import {
  useCallback,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
} from "react";
import {
  startBonusGames,
  startBonusOpening,
} from "@/lib/battle-pixi/state/bonusModeStore";
import {
  setBonusGameText,
  showBonusStaticBackground,
} from "@/lib/battle-pixi/state/bonusPresentationStore";
import { useRouter, useSearchParams } from "next/navigation";
import { resetBattleRun } from "@/lib/battle-pixi/state/resetBattleRun";
import {
  loadBattleSession,
  clearBattleSession,
} from "@/lib/battle-pixi/state/battleSessionStore";
import {
  CARDS_PER_DRAW,
  saveBattleRunSummary,
  type BattleRunEnding,
} from "@/lib/battle-pixi/state/battleRunSummaryStore";
import { getGameCount } from "@/lib/battle-pixi/state/battleGameStore";
import { getCurrentBattleId, getEvents } from "@/lib/events/gameEventStore";
import {
  getBattleState,
  setBattleState,
  subscribeBattleState,
} from "@/lib/battle-pixi/state/battleStateStore";
import {
  restoreBattleFromSnapshot,
  startAutoSave,
  stopAutoSave,
} from "@/lib/battle-pixi/state/battleSessionSync";
import {
  playBgm,
  pauseBgm,
  stopBgm,
  getBgmMuted,
  setBgmMuted,
} from "@/lib/audio/bgmStore";
import {
  finishChancePointsReveal,
  isChancePointsRevealActive,
} from "@/lib/battle-pixi/state/chancePointsRevealStore";
import { playSfx, preloadSfx, unlockSfx } from "@/lib/audio/sfxStore";
import { getWalletState, initializeWallet } from "@/lib/wallet/walletStore";
import { getCurrentRound } from "@/lib/battle-pixi/state/roundStore";
import {
  getAvailablePlayerBattleCards,
  getPlayerBattleCardIndex,
  getSelectedPlayerBattleCardIndex,
  getCurrentPlayerBattleCard,
  getRemainingPlayerBattleCards,
  selectPlayerBattleCard,
  summonSelectedPlayerBattleCard,
  subscribePlayerBattleCard,
  restorePlayerBattleHand,
} from "@/lib/battle-pixi/state/playerBattleCardStore";
import { isFatalModeActive, startFatalMode, subscribeFatalMode } from "@/lib/battle-pixi/state/fatalModeStore";
import { isEnemyAttackModeActive, subscribeEnemyAttackMode } from "@/lib/battle-pixi/state/enemyAttackModeStore";
import { getPendingBattleHand } from "@/lib/battle-pixi/state/pendingBattleHandStore";
import { armPlayerFatalModeOpening } from "@/lib/battle-pixi/state/playerFatalModeOpeningStore";
import { getCurrentEnemy, restoreEnemy, subscribeCurrentEnemy } from "@/lib/battle-pixi/state/currentEnemyStore";
import { battleEnemies, type EnemyId } from "@/lib/battle-pixi/config/enemyConfig";
import { getBattleMode, setBattleMode, subscribeBattleMode } from "@/lib/battle-pixi/state/battleModeStore";
import { getPlayerWinRateForRound, resetPlayerWinRate } from "@/lib/battle-pixi/state/playerWinRateStore";
import { buildBattleSnapshot } from "@/lib/battle-pixi/state/battleSessionSync";
import { saveBattleSession } from "@/lib/battle-pixi/state/battleSessionStore";
import {
  getRoundInsertState,
  subscribeRoundInsert,
} from "@/lib/battle-pixi/state/roundInsertStore";
import {
  getBattlePresentationFlow,
  restoreBattleSummons,
  subscribeBattlePresentationFlow,
} from "@/lib/battle-pixi/state/battlePresentationFlowStore";
import {
  CABINET_TABLE_DEPTH_SCALE,
  CABINET_TABLE_PITCH_OFFSET_Y,
} from "@/lib/battle-pixi/presentation/cabinetTableGeometry";
import {
  getBarChanceState,
  subscribeBarChance,
} from "@/lib/battle-pixi/state/barChanceStore";
import {
  getCabinetSignalState,
  subscribeCabinetSignals,
} from "@/lib/battle-pixi/state/cabinetSignalStore";
import drawGuidanceStyles from "./DrawGuidance.module.css";

// Battle opening. The clip runs ~18s; the backstop is deliberately well past
// that so a slow start never truncates it, and only catches a clip that never
// fires `ended` at all.
/** Trial: the upper-right panel as a three.js niche (DRAW, AUTO lever, DATA COUNTER); development only until the owner approves it. */
const DRAW_BUTTON_3D = process.env.NODE_ENV !== "production";
// Only the black insert each card sits in is three.js; the painted table stays
// as it is behind it. The insert is the part that has to turn over and take a
// leaving card under the table. Development only while the motion is settled.
const CARD_TABLE_3D = process.env.NODE_ENV !== "production";
/** Cards shown in the summon hand at once; a 5-card pack keeps the other two in reserve. */
const BATTLE_HAND_SIZE = 3;
const BATTLE_OPENING_MAX_MS = 30_000;
const BATTLE_OPENING_FADE_MS = 700;

/** How long GAME OVER holds the screen before the run report takes over. */
const GAME_OVER_HOLD_MS = 2600;

const PlayerFatalModeOpeningInsertTest = dynamic(
  () => import("@/components/battle/PlayerFatalModeOpeningInsertTest"),
  { ssr: false }
);

/**
 * Freezes the run's numbers for /battle-result. Must be called BEFORE any
 * teardown (clearBattleSession / resetBattleRun): those reset the very stores
 * being read here, and the result screen is a separate route that cannot see
 * them afterwards regardless.
 */
function captureRunSummary(ending: BattleRunEnding) {
  if (parseFatalPreview(process.env.NODE_ENV === "production", new URLSearchParams(window.location.search).get("fatal-preview"))) return;
  const gamesPlayed = getGameCount();
  const battleId = getCurrentBattleId();

  // Counted from real defeat events for this battle, not derived from the round
  // number -- a round can end without a kill.
  const enemiesDefeated = battleId
    ? getEvents({ battleId, kinds: ["enemyDefeated"] }).length
    : 0;

  saveBattleRunSummary({
    round: getCurrentRound(),
    gamesPlayed,
    enemiesDefeated,
    pointsEarned: getWalletState().sessionEarnedPoints,
    cardsDrawn: gamesPlayed * CARDS_PER_DRAW,
    ending,
  });
}

export default function BattleScreen({ orbit = false }: { orbit?: boolean }) {
  const dockRef = useRef<HTMLDivElement|null>(null);
  const [dockDropActive,setDockDropActive]=useState(false);
  const [setCount,setSetCount]=useState(0);
  const battleFieldRef = useRef<HTMLElement | null>(null);
  const overviewLease = useRef<(() => void) | null>(null);
  const overviewOrigin = useRef<HTMLElement | null>(null);
  const [overview, setOverview] = useState<CardOverviewData | null>(null);
  const [overviewOpen, setOverviewOpen] = useState(isCardOverviewOpen);

  const closeOverview = () => {
    const origin = overviewOrigin.current;
    overviewOrigin.current = null;
    setOverview(null);
    overviewLease.current?.();
    overviewLease.current = null;
    // Restore the actual field opener after portal cleanup and its own focus
    // callback, rather than relying on the dialog's activeElement snapshot.
    if (origin) window.requestAnimationFrame(() => window.requestAnimationFrame(() => {
      if (origin.isConnected && !isCardOverviewOpen()) origin.focus({ preventScroll: true });
    }));
  };
  const inspectField = (side: "player" | "enemy", origin: HTMLElement) => {
    const card = getCurrentPlayerBattleCard();
    const enemy = getCurrentEnemy();
    const data = side === "player" ? card && getCardOverview(card, true) : enemy && getEnemyCardOverview(enemy);
    if (!data || isCardOverviewOpen() || isFatalPresentationResolving()) return;
    overviewOrigin.current = origin;
    overviewLease.current = acquireCardOverviewLock();
    setOverview(data);
  };
  const router = useRouter();
  const searchParams = useSearchParams();
  const fatalPreview = parseFatalPreview(process.env.NODE_ENV === "production", searchParams.get("fatal-preview"));
  const [fatalPresentation, setFatalPresentation] = useState(getFatalPresentation);
  useEffect(() => subscribeFatalPresentation(() => setFatalPresentation(getFatalPresentation())), []);
  const [openingActive, setOpeningActive] = useState(false);
  const [openingChecked, setOpeningChecked] = useState(false);
  const [openingFading, setOpeningFading] = useState(false);
  const [stageScale, setStageScale] = useState(1);
  const [battleCoverActive, setBattleCoverActive] = useState(true);
  const [audioReady, setAudioReady] = useState(false);
  const [presentationFlow, setPresentationFlow] = useState(getBattlePresentationFlow());
  const [bgmPlaying, setBgmPlaying] = useState(false);
  const [bgmMuted, setBgmMutedState] = useState(false);
  const [autoEnabled, setAutoEnabled] = useState(false);
  const [drawPressed, setDrawPressed] = useState(false);
  const [drawPressTick, setDrawPressTick] = useState(0);
  const [dealPhase, setDealPhase] = useState("idle");
  const [resumedReveal, setResumedReveal] = useState(false);
  const [settledCards, setSettledCards] = useState(0);
  const [drawGuidanceLearned, setDrawGuidanceLearned] = useState(false);
  const [dealPromptDismissed, setDealPromptDismissed] = useState(false);
  const [mixStartedAt, setMixStartedAt] = useState(0);
  const [ejectStartedAt, setEjectStartedAt] = useState(0);
  const [ejectEndedAt, setEjectEndedAt] = useState(0);
  const ejectRenderer = useRef<TwoStepCardsHandle>(null);
  const [ejectGeometry, setEjectGeometry] = useState<CabinetEject3DGeometry | null>(null);
  const ejectClockOrigin = useRef(0);
  const lastFlightClock = useRef(0);

  useEffect(() => {
    const detach = subscribeCardOverview(() => {
      const open = isCardOverviewOpen();
      setOverviewOpen(open);
      if (open) {
        setDealPromptDismissed(false);
        setAutoEnabled(false);
        window.dispatchEvent(new CustomEvent("battle:set-auto", { detail: false }));
      }
    });
    return () => { detach(); overviewLease.current?.(); overviewLease.current = null; };
  }, []);
  const [stageReady, setStageReady] = useState(false);
  const [battleMode, setBattleModeValue] = useState(getBattleMode);
  const playerFatalActive = useSyncExternalStore(subscribeFatalMode, isFatalModeActive, () => false);
  const enemyFatalActive = useSyncExternalStore(subscribeEnemyAttackMode, isEnemyAttackModeActive, () => false);
  const [enemy, setEnemy] = useState(getCurrentEnemy);
  const [activeCardIndex, setActiveCardIndex] = useState(getPlayerBattleCardIndex);
  const [selectedCardIndex, setSelectedCardIndex] = useState(getSelectedPlayerBattleCardIndex);
  const [availableCards, setAvailableCards] = useState(getAvailablePlayerBattleCards);
  const [battleState, setBattleStateValue] = useState(getBattleState);
  useEffect(() => {
    setOverview(null);
    overviewLease.current?.();
    overviewLease.current = null;
  }, [enemy, activeCardIndex, battleMode]);
  const [barChanceState, setBarChanceState] = useState(getBarChanceState());
  const [cabinetSignals, setCabinetSignals] = useState(getCabinetSignalState());
  // Quitting ends the run and deletes the resume save, so it asks first.
  const [quitConfirmOpen, setQuitConfirmOpen] = useState(false);
  // Shown in the quit dialog so the player can see what they'd be walking away
  // from before they confirm.
  const [quitSummary, setQuitSummary] = useState({ round: 1, earned: 0 });
  const fatalModeOpeningParam = searchParams.get(
    "player-fatal-mode-opening-insert"
  );
  const fatalModeCard = searchParams.get("fatal-mode-card");
  const fatalModeOpeningEnabled =
    process.env.NODE_ENV !== "production" &&
    fatalModeCard === "R4" &&
    (fatalModeOpeningParam === "once" || fatalModeOpeningParam === "loop");
  // Dev entry point: ?start=bonus drops straight into the bonus round with
  // games banked, so the first DRAW press runs a real bonus hand.
  const startBonusRound =
    process.env.NODE_ENV !== "production" &&
    searchParams.get("start") === "bonus";
  const startCollectionPreview =
    process.env.NODE_ENV !== "production" &&
    searchParams.get("start") === "collection";
  // Dev entry point: ?start=summon sets up the hand (&ally=R4, &enemy=1) and
  // leaves the summon to the player, so the summon scene can be watched.
  const startSummonPreview =
    process.env.NODE_ENV !== "production" &&
    searchParams.get("start") === "summon";
  // Dev entry point: ?start=fatal summons R1 and opens on the first draw of
  // the player's Fatal Mode, shutter insert armed.
  const startFatalModePreview =
    process.env.NODE_ENV !== "production" &&
    searchParams.get("start") === "fatal";
  const previewSuperMax = startBonusRound && searchParams.get("bonus-preview") === "superMax";
  // Dev QA: `&fatal-win=1` makes the Fatal preview a guaranteed win, to check
  // the hand-over into the bonus without replaying for it.
  const previewFatalWin = startFatalModePreview && searchParams.get("fatal-win") === "1";
  const attackLandPreview =
    process.env.NODE_ENV !== "production" ? searchParams.get("preview") : null;
  const attackLandPreviewWinner =
    attackLandPreview === "struggle-player"
      ? "player"
      : attackLandPreview === "struggle-enemy"
        ? "enemy"
        : null;
  const fatalModeToneParam = searchParams.get("fatal-mode-tone");
  const fatalModeOpeningTone =
    fatalModeToneParam === "blue" ||
    fatalModeToneParam === "green" ||
    fatalModeToneParam === "red"
      ? fatalModeToneParam
      : "white";

  useEffect(() => {
    const sync = () => {
      setAvailableCards(getAvailablePlayerBattleCards());
      setActiveCardIndex(getPlayerBattleCardIndex());
      setSelectedCardIndex(getSelectedPlayerBattleCardIndex());
      if (!getCurrentPlayerBattleCard()) setAutoEnabled(false);
    };
    sync();
    return subscribePlayerBattleCard(sync);
  }, []);

  const handleCardLanded = useEffectEvent((event: Event) => {
    if (!(event instanceof CustomEvent)) return;
    const count = event.detail?.settledCount;
    if (count !== 1 && count !== 2 && count !== 3) return;
    setSettledCards(count);
    if (count === 3 && !autoEnabled && getBattleMode() === "battle" &&
      !isFatalModeActive() && !isEnemyAttackModeActive() && getBarChanceState().phase === "idle") {
      setDrawGuidanceLearned(true);
    }
  });

  useEffect(() => {
    const ready = () => {
      // A restored table can be playable while the cabinet's deal phase is still idle.
      const pendingHand = getPendingBattleHand();
      const fatalHand = getFatalPresentation();
      setResumedReveal(pendingHand?.phase === "reveal" || (!pendingHand && fatalHand.plan !== null));
      setSettledCards(fatalHand.plan ? fatalHand.stops : (pendingHand?.settledSlots.filter(Boolean).length ?? 0));
      setStageReady(true);
    };
    const cardLanded = (event: Event) => handleCardLanded(event);
    window.addEventListener("battle:stage-ready", ready);
    window.addEventListener("battle:vfx-card-landed", cardLanded);
    const detachEnemy = subscribeCurrentEnemy(() => setEnemy(getCurrentEnemy()));
    const detachMode = subscribeBattleMode(() => setBattleModeValue(getBattleMode()));
    const detachState = subscribeBattleState(() => setBattleStateValue(getBattleState()));
    return () => {
      window.removeEventListener("battle:stage-ready", ready);
      window.removeEventListener("battle:vfx-card-landed", cardLanded);
      detachEnemy();
      detachMode();
      detachState();
    };
  }, []);

  useEffect(
    () => subscribeBarChance(() => setBarChanceState(getBarChanceState())),
    []
  );

  // Disk-exit pile: idle (hidden) -> set (backs out of the disk, flat) ->
  // launching (backs slide across the disk->table gap to the Pixi entry) ->
  // consumed (cards have traveled onto the tilted table).
  const [pileState, setPileState] = useState<
    "idle" | "set" | "launching" | "consumed"
  >("idle");
  const [collectionScene, setCollectionScene] = useState(false);
  const [collectionResultReady, setCollectionResultReady] = useState(false);
  const [collectionHandoff, setCollectionHandoff] = useState<{
    key: number;
    points: number;
  } | null>(null);

  useEffect(() => {
    const handlePileState = (event: Event) => {
      if (!(event instanceof CustomEvent)) return;
      const state = event.detail?.state;
      if (
        state === "idle" ||
        state === "set" ||
        state === "launching" ||
        state === "consumed"
      ) {
        setPileState(state);
        setSetCount(event.detail?.setCount??3);
        if (event.detail?.phase) setDealPhase(event.detail.phase);
        if (event.detail?.phase === "setting") {
          setResumedReveal(false);
          setSettledCards(0);
        }
        if (event.detail?.phase === "dealing" || event.detail?.phase === "idle") {
          setDealPromptDismissed(false);
        }
        setMixStartedAt(event.detail?.mixStartedAt ?? 0);
        setEjectStartedAt(event.detail?.ejectStartedAt ?? 0);
        setEjectEndedAt(event.detail?.ejectEndedAt ?? 0);
        ejectClockOrigin.current = event.detail?.ejectClock ?? 0;
        if (event.detail?.geometry) setEjectGeometry(event.detail.geometry);

      }
    };

    const advanceFlight = (event: Event) => {
      if (!(event instanceof CustomEvent) || !Number.isFinite(event.detail?.time)) return;
      lastFlightClock.current = event.detail.time;
      ejectRenderer.current?.seek(Math.max(0, event.detail.time - ejectClockOrigin.current));
    };
    window.addEventListener("battle:cabinet-flight-clock", advanceFlight);
    window.addEventListener("battle:cabinet-pile", handlePileState);
    return () => {
      window.removeEventListener("battle:cabinet-flight-clock", advanceFlight);
      window.removeEventListener("battle:cabinet-pile", handlePileState);
    };
  }, []);


  useEffect(
    () =>
      subscribeCabinetSignals(() =>
        setCabinetSignals({ ...getCabinetSignalState() })
      ),
    []
  );

  useEffect(() => {
    setBgmMutedState(getBgmMuted());
    preloadSfx();
    // Direct loads / reloads of /battle skip the menu, so the wallet may not
    // be in memory yet — draws would fail on a stale 0 balance otherwise.
    if (!getWalletState().loaded) void initializeWallet();
    // A reload mid-pick comes back into the pick scene, not the battle scene.
    hydrateCollectionFromStorage();
    const collection = getCollectionState();
    if (
      startCollectionPreview &&
      !collection.active &&
      !collection.finished &&
      !collection.awaitingExtraDeal
    ) {
      startCollectionPhase(600);
    }
  }, [startCollectionPreview]);

  useEffect(() => {
    const unlock = () => unlockSfx();

    window.addEventListener("pointerdown", unlock, { once: true });
    window.addEventListener("click", unlock, { once: true });

    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("click", unlock);
    };
  }, []);

  useEffect(() => subscribeBattlePresentationFlow(() => {
    setPresentationFlow(getBattlePresentationFlow());
  }), []);

  // Game over ends the run: hold the GAME OVER plate on screen long enough to
  // read, then hand off to the run report. The summary is captured before
  // clearBattleSession() so the report still has the numbers to show -- the
  // stores it reads are torn down by that call.
  useEffect(() => {
    let handoff: number | null = null;

    const unsubscribe = subscribeBattleState(() => {
      if (getBattleState() !== "gameOver" || handoff !== null) return;

      handoff = window.setTimeout(() => {
        handoff = null;
        captureRunSummary("gameOver");
        clearBattleSession();
        router.push("/battle-result");
      }, GAME_OVER_HOLD_MS);
    });

    return () => {
      unsubscribe();
      if (handoff !== null) window.clearTimeout(handoff);
    };
  }, [router]);

  // The fatal-mode insert is a full-screen takeover, so the cabinet's own
  // lights are cut for its duration — the bottom LED panel and the top-left
  // memory board. Without this the machine keeps cheerfully glowing around a
  // beat that is meant to own the room.
  const ledsBlackedOut = cabinetSignals.blackout !== null;


  // Ends the battle opening: fades the overlay out, then unmounts it. Called
  // by the video's own end, by an error, and by the backstop timer -- so it
  // guards against running twice.
  const openingFinishedRef = useRef(false);

  const finishBattleOpening = useCallback(() => {
    if (openingFinishedRef.current) return;
    openingFinishedRef.current = true;

    setOpeningFading(true);
    window.setTimeout(() => {
      setOpeningActive(false);
      setOpeningFading(false);
    }, BATTLE_OPENING_FADE_MS);
  }, []);

  // The opening's sound is a separate cue (the video itself is muted), so a skip
  // has to stop it too; it fades out with the overlay.
  const openingSfxRef = useRef<AbortController | null>(null);
  const skipBattleOpening = useCallback(() => {
    openingSfxRef.current?.abort();
    finishBattleOpening();
  }, [finishBattleOpening]);

  useEffect(() => {
    if (!openingActive) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") skipBattleOpening(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [openingActive, skipBattleOpening]);

  // Which scene owns the cabinet screen is read from the collection store
  // itself, not from the presentation phase: resetBattleRun resets the phase
  // on every entry into /battle but leaves the store alone, so a phase check
  // would drop a restored pick phase back into the battle scene.
  useEffect(() => {
    const sync = () => {
      const snap = getCollectionState();
      const ownsScreen = snap.active || snap.finished || snap.awaitingExtraDeal;
      setCollectionScene(ownsScreen);
      if (!ownsScreen || snap.active || snap.awaitingExtraDeal) {
        setCollectionResultReady(false);
      }
    };
    sync();
    return subscribeCollection(sync);
  }, []);

  useEffect(() => {
    let clearTimer: number | null = null;

    const showHandoff = (event: Event) => {
      if (!(event instanceof CustomEvent)) return;
      const points = Number(event.detail?.banked) || 0;
      if (points <= 0) return;

      setCollectionHandoff({ key: Date.now(), points });
      if (clearTimer !== null) window.clearTimeout(clearTimer);
      clearTimer = window.setTimeout(() => {
        setCollectionHandoff(null);
        clearTimer = null;
      }, 3400);
    };

    window.addEventListener("battle:collection-dismissed", showHandoff);
    return () => {
      window.removeEventListener("battle:collection-dismissed", showHandoff);
      if (clearTimer !== null) window.clearTimeout(clearTimer);
    };
  }, []);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;

    document.body.classList.add("battle-screen-active");
    document.body.style.overflow = "hidden";

    return () => {
      document.body.classList.remove("battle-screen-active");
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  useEffect(() => {
    let revealTimer: number | null = null;
    const fallbackTimer = window.setTimeout(() => {
      setBattleCoverActive(false);
    }, 1400);

    const releaseCover = () => {
      if (!getRoundInsertState().visible) return;

      if (revealTimer) {
        window.clearTimeout(revealTimer);
      }

      revealTimer = window.setTimeout(() => {
        setBattleCoverActive(false);
      }, 120);
    };

    releaseCover();
    const unsubscribe = subscribeRoundInsert(releaseCover);

    return () => {
      window.clearTimeout(fallbackTimer);
      if (revealTimer) {
        window.clearTimeout(revealTimer);
      }
      unsubscribe();
    };
  }, [audioReady]);

  useEffect(() => {
    // Same measurement as the v8 mockup's fit(): visualViewport first.
    const updateStageScale = () => {
      const viewportWidth =
        window.visualViewport?.width ||
        window.innerWidth ||
        document.documentElement.clientWidth;
      const viewportHeight =
        window.visualViewport?.height ||
        window.innerHeight ||
        document.documentElement.clientHeight;
      const nextScale = Math.min(viewportWidth / 1920, viewportHeight / 1080);

      // A hidden or mid-layout viewport can report 0; keep the last good scale.
      if (!Number.isFinite(nextScale) || nextScale <= 0) return;

      setStageScale(nextScale);
    };

    updateStageScale();
    window.addEventListener("resize", updateStageScale);
    window.visualViewport?.addEventListener("resize", updateStageScale);

    // The viewport can settle after first paint without firing resize
    // (the v8 mockup re-runs fit() on the same delays).
    const settleTimers = [
      window.setTimeout(updateStageScale, 300),
      window.setTimeout(updateStageScale, 1000),
    ];

    return () => {
      window.removeEventListener("resize", updateStageScale);
      window.visualViewport?.removeEventListener("resize", updateStageScale);
      settleTimers.forEach((timer) => window.clearTimeout(timer));
    };
  }, []);

  useEffect(() => {
    if (!audioReady) return;

    let openingTimer: number | null = null;

    const setupTimer = window.setTimeout(() => {
      // Check for a saved session to resume. The "resume" flag is set by the
      // menu page's Continue button; without it a direct /battle visit always
      // starts fresh (the old behaviour).
      const resumeRequested = !fatalPreview && !startFatalModePreview && !startSummonPreview &&
        localStorage.getItem("battle_resume_requested") === "true";
      const savedSession = resumeRequested ? loadBattleSession() : null;

      if (resumeRequested) {
        localStorage.removeItem("battle_resume_requested");
      }

      if (savedSession) {
        restoreBattleFromSnapshot(savedSession);
        clearBattleSession();
        startAutoSave();
        setOpeningChecked(true);
        return;
      }

      resetBattleRun({ preview: fatalPreview !== null });
      if (startFatalModePreview || startSummonPreview) {
        // Optional: &ally=R4 puts that card first, &enemy=1 fixes the opponent.
        const ally = searchParams.get("ally")?.toUpperCase();
        const names = ally && /^[A-Z]+\d+$/.test(ally) ? [ally, ...["R1", "R2", "R3"].filter((name) => name !== ally)] : ["R1", "R2", "R3"];
        restorePlayerBattleHand({
          cards: names.map((name) => ({ name, rarity: name.replace(/\d+$/, ""), image: playerCardFrontImage(name) })),
          summonedIndices: [], activeIndex: null, selectedIndex: null,
        });
        const enemyId = Number(searchParams.get("enemy")) as EnemyId;
        if (battleEnemies[enemyId]) restoreEnemy(enemyId);
      }
      // Development mode entries keep their existing direct-to-mode behavior.
      if (startBonusRound || startCollectionPreview || startFatalModePreview || (fatalPreview && searchParams.get("dock-preview")!=="true")) {
        const first = getAvailablePlayerBattleCards()[0];
        if (first) {
          selectPlayerBattleCard(first.index);
          summonSelectedPlayerBattleCard();
        }
        const enemy = getCurrentEnemy();
        if (enemy) restoreBattleSummons(`${getCurrentRound()}:${enemy.id}`, getPlayerBattleCardIndex());
      }
      const collection = getCollectionState();
      if (!fatalPreview && (collection.active || collection.finished || collection.awaitingExtraDeal)) {
        setBattleMode("collection", "collection-entry");
      }
      if (!getCurrentPlayerBattleCard() && getRemainingPlayerBattleCards() === 0) {
        setBattleState("gameOver");
      }
      if (startFatalModePreview) {
        startFatalMode({ guaranteedDefeat: previewFatalWin });
        armPlayerFatalModeOpening();
      }
      // The Fatal Mode preview must not overwrite the player's saved run.
      if (!fatalPreview && !startFatalModePreview && !startSummonPreview) startAutoSave();

      if (fatalPreview) {
        setOpeningChecked(true);
        return;
      }

      if (startBonusRound) {
        startBonusOpening(previewSuperMax ? "superMax" : null);
        if (!previewSuperMax) {
          startBonusGames(5);
          setBonusGameText("5/5");
          showBonusStaticBackground();
        }
        setOpeningChecked(true);
        return;
      }

      const shouldPlayOpening =
        localStorage.getItem("battle_opening_pending") === "true";

      if (!shouldPlayOpening) {
        setOpeningChecked(true);
        return;
      }

      localStorage.removeItem("battle_opening_pending");
      setOpeningActive(true);
      setOpeningChecked(true);
      openingSfxRef.current = new AbortController();
      playSfx("battleOpening", { signal: openingSfxRef.current.signal });

      // Backstop only. The video's own end drives the hand-off; this just
      // guarantees the opening can never strand the player on a black screen.
      openingTimer = window.setTimeout(
        finishBattleOpening,
        BATTLE_OPENING_MAX_MS
      );
    }, 0);

    return () => {
      window.clearTimeout(setupTimer);

      if (openingTimer) {
        window.clearTimeout(openingTimer);
      }

      // Detach the beforeunload/visibilitychange handlers with the screen,
      // otherwise they outlive it and keep writing snapshots after the player
      // has left the battle.
      stopAutoSave();
    };
  }, [audioReady, startBonusRound, startCollectionPreview, previewSuperMax, fatalPreview, startFatalModePreview, previewFatalWin, startSummonPreview, finishBattleOpening]);

  const toggleBgm = async () => {
    if (bgmPlaying) {
      pauseBgm();
      setBgmPlaying(false);
      return;
    }

    await playBgm();
    setBgmPlaying(true);
  };

  const toggleMute = () => {
    const next = !bgmMuted;

    setBgmMuted(next);
    setBgmMutedState(next);
  };

  // Only the simulator still takes a second press while the outlet is loading.
  const bonusVideoActive = presentationFlow.phase === "bonus_video";
  const preparing = dealPhase === "setting" || dealPhase === "set";
  const drawLocked = !bonusVideoActive && (preparing ? orbit :
    presentationFlow.phase !== "next_round_ready" || dealPhase === "dealing" || dealPhase === "paused");
  const collectionActive = !fatalPreview && collectionScene;
  const summonPending = openingChecked && battleMode === "battle" &&
    battleState === "playing" && activeCardIndex === null;
  // Owner 2026-11-30: the player leads; their card can be summoned while the enemy's summon is still playing.
  const handSelectionVisible = summonPending && !collectionActive && !openingActive;
  const hand = availableCards.slice(0, BATTLE_HAND_SIZE);
  // Owner 2026-12-12: DRAW works as soon as both summons have started (not when their animations end).
  const summonLocked = battleMode === "battle" &&
    (presentationFlow.summon.enemy === "waiting" || presentationFlow.summon.player === "absent");
  const cabinetDrawLocked = overviewOpen || !stageReady || summonLocked || (collectionActive
    ? !collectionResultReady
    : drawLocked);

  const showDrawGuidance = battleMode === "battle" && battleState === "playing" &&
    activeCardIndex !== null && audioReady && openingChecked && stageReady &&
    !openingActive && !battleCoverActive && !autoEnabled && !overviewOpen && !quitConfirmOpen &&
    !summonLocked && !collectionActive && !fatalPreview && !playerFatalActive && !enemyFatalActive &&
    !ledsBlackedOut && barChanceState.phase === "idle" &&
    fatalPresentation.phase !== "warning" && fatalPresentation.phase !== "attack";
  const remainingCards = 3 - Math.max(settledCards, fatalPresentation.stops);
  // The result is committed on DRAW. Keep it off the cabinet log until the cards turn.
  const orbitDrawing = orbit && (preparing || dealPhase === "dealing" ||
    (presentationFlow.phase === "draw_reveal" && remainingCards > 0));
  let drawGuidanceStep: "set" | "deal" | "reveal" | null = null;
  let drawGuidanceText = "";
  if (showDrawGuidance) {
    if (!orbit && dealPhase === "set" && !cabinetDrawLocked && !dealPromptDismissed) {
      drawGuidanceStep = "deal";
      drawGuidanceText = drawGuidanceLearned ? "Deal" : "DRAW again to deal";
    } else if (presentationFlow.phase === "draw_reveal" && (dealPhase === "ready" || resumedReveal) &&
      remainingCards > 0 && !cabinetSignals.chanceSweepActive) {
      drawGuidanceStep = "reveal";
      drawGuidanceText = drawGuidanceLearned ? "Reveal" : remainingCards === 3
        ? "Tap the cards to reveal them"
        : remainingCards === 2 ? "Reveal 2 remaining cards" : "Reveal the last card";
    } else if (!drawGuidanceLearned && !cabinetDrawLocked && presentationFlow.phase === "next_round_ready" &&
      (dealPhase === "idle" || dealPhase === "ready")) {
      drawGuidanceStep = "set";
      drawGuidanceText = orbit ? "Press DRAW" : "Press DRAW to set cards";
    }
  }

  // QA hook: window.__drawLock() says which of these is holding DRAW down.
  if (process.env.NODE_ENV !== "production" && typeof window !== "undefined") {
    (window as unknown as { __drawLock?: () => unknown }).__drawLock = () => ({
      locked: cabinetDrawLocked,
      overviewOpen, stageReady, summonLocked, collectionActive, collectionResultReady,
      drawLocked, dealPhase, bonusVideoActive, battleMode, battleState, activeCardIndex,
      phase: presentationFlow.phase, reason: presentationFlow.reason,
      summon: presentationFlow.summon,
    });
  }

  const canConfirmHand = () => {
    const enemy = getCurrentEnemy();
    const collection = getCollectionState();
    // (no wait for the enemy's summon to finish: owner 2026-11-30)
    return stageReady && getBattleMode() === "battle" && getBattleState() === "playing" &&
      getCurrentPlayerBattleCard() === null && enemy !== null &&
      !collection.active && !collection.finished && !collection.awaitingExtraDeal;
  };

  const handleHandSelect = (index: number) => {
    if (canConfirmHand()) selectPlayerBattleCard(index);
  };

  const handleSummon = (droppedIndex?: number) => {
    if (!canConfirmHand()) return;
    // A direct drop must never fall back to a previous keyboard selection.
    if (droppedIndex !== undefined && !selectPlayerBattleCard(droppedIndex)) return;
    const selected = getSelectedPlayerBattleCardIndex();
    if (!getAvailablePlayerBattleCards().some(({ index }) => index === selected)) return;
    if (!summonSelectedPlayerBattleCard()) return;
    resetPlayerWinRate();
    const card = getCurrentPlayerBattleCard();
    if (card) getPlayerWinRateForRound(card.name, getCurrentRound());
    saveBattleSession(buildBattleSnapshot());
  };

  const handleDrawPress = () => {
    if (cabinetDrawLocked || isCardOverviewOpen()) return;
    unlockSfx();
    // Draw-button feedback: play on every press, no matter what it triggers.
    playSfx("buttonPush");

    if (collectionActive) {
      if (collectionResultReady) dismissCollectionResult();
      return;
    }

    // The point-reward video is presentation only. A new Draw press cuts it
    // immediately and continues the normal battle flow on the same press.
    if (isChancePointsRevealActive()) {
      finishChancePointsReveal();
    }

    if (bonusVideoActive) {
      window.dispatchEvent(new Event("battle:skip-bonus-video"));
      return;
    }

    if (!orbit && preparing) setDealPromptDismissed(true);
    window.dispatchEvent(
      new Event("battle:request-draw")
    );
  };

  const handleAutoToggle = () => {
    if (isCardOverviewOpen() || summonLocked || !stageReady) return;
    const next = !autoEnabled;
    setAutoEnabled(next);
    window.dispatchEvent(new CustomEvent("battle:set-auto", { detail: next }));
  };

  const handleStartBattle = () => {
    stopBgm();
    unlockSfx();
    playSfx("buttonPush");
    setBattleCoverActive(true);
    setAudioReady(true);
  };

  return (
    <main
      className={`fixed inset-0 overflow-hidden battle-cabinet-shell ${
        barChanceState.phase === "success"
          ? "bcab-bar-success-strobe"
          : ""
      }`}
    >
      <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
      <link
        rel="stylesheet"
        href="https://fonts.googleapis.com/css2?family=Cinzel:wght@600;800&family=Share+Tech+Mono&family=Rajdhani:wght@500;600;700&display=swap"
      />
      {/* Outside the scaled stage on purpose: a canvas under scale(0.75) would
          render at three-quarter resolution and be scaled back up. */}
      {audioReady && <BattleVfxOverlay />}
      {/* Also outside the stage, and for the same kind of reason: the play
          field's bottom-right corner is where the enemy card is dealt, so a
          readout parked there gets covered every round. On the bezel it is
          always legible, and it is where a cabinet puts its credit meter
          anyway — on the frame, not over the picture. */}
      <BattleBetPayout />
      <div className="fixed inset-0 flex items-center justify-center">
        <div
          className="relative battle-fixed-stage battle-cabinet-stage bcab-air-cabinet"
          data-deal-phase={dealPhase} data-mix-start={mixStartedAt} data-eject-start={ejectStartedAt} data-eject-end={ejectEndedAt}
          style={{
            width: "1920px",
            height: "1080px",
            flexShrink: 0,
            transform: `scale(${stageScale})`,
            transformOrigin: "center center",
          }}
        >

          <div className="bcab-top-hud">
            <div className="bcab-top-hud-points"><BattlePoints /></div>
            <div className="bcab-top-hud-round"><RoundMeter /></div>
            <div className="bcab-top-hud-games"><BattleGameCounter /></div>
          </div>

          <div className="bcab-bezel">
            <button
              type="button"
              className="bcab-svc-btn bcab-svc-quit"
              onClick={() => {
                playSfx("buttonPush");
                setQuitSummary({
                  round: getCurrentRound(),
                  earned: getWalletState().sessionEarnedPoints,
                });
                setQuitConfirmOpen(true);
              }}
              aria-label="Quit battle"
            >
              ✕&ensp;QUIT GAME
            </button>
            <div className="bcab-svc-cluster">
              <button
                type="button"
                className={`bcab-svc-btn bcab-svc-speaker ${bgmPlaying ? "bcab-svc-on" : ""}`}
                onClick={toggleBgm}
                title="BGM"
                aria-label={bgmPlaying ? "Pause background music" : "Play background music"}
              >
                ♪
              </button>
              <button
                type="button"
                className={`bcab-svc-btn bcab-svc-speaker ${bgmMuted ? "" : "bcab-svc-on"}`}
                onClick={toggleMute}
                title="Volume"
                aria-label={bgmMuted ? "Unmute background music" : "Mute background music"}
              >
                ◉
              </button>
            </div>
          </div>

          <CabinetPlayerDock dropTargetRef={dockRef} activeCard={getCurrentPlayerBattleCard()} acceptingDrop={handSelectionVisible}
            dropActive={dockDropActive} onInspect={()=>{const origin=dockRef.current;if(origin)inspectField("player",origin);}}
            loading={dealPhase==="setting"}
            outletPhase={!orbit && preparing ? "prepared" : dealPhase === "dealing" ? "dealing" : "empty"}
            onPull={!orbit && dealPhase === "set" && !cabinetDrawLocked ? handleDrawPress : undefined}
            preparedCount={Math.max(0,Math.min(3,setCount)) as 0|1|2|3}/>
          {!orbit && ejectGeometry && dealPhase==="dealing" && <CabinetTwoStepCards ref={ejectRenderer} geometry={ejectGeometry}/>}

          <section
            ref={battleFieldRef}
            className="absolute battle-cabinet-screen"
            style={{ left: "330px", top: "88px", width: "1250px", height: "618px" }}
          >
            <div className="bcab-screen">
              {/* The pick phase is a scene of its own, not a layer over the
                  battle: while it owns the screen the battlefield, HUD and
                  every other overlay are unmounted rather than hidden behind
                  it, so nothing can animate underneath or pop in front. */}
              {!collectionActive && <BattleBackground loopVideo />}
              {audioReady && collectionActive && (
                <CollectionPhaseOverlay
                  onResultReadyChange={setCollectionResultReady}
                />
              )}
              {audioReady && openingChecked && !collectionActive && (
                <>
                  {!openingActive && <BattleSpawnScene onInspect={inspectField} />}
                  <BattleAtmosphere />
                  <BattleHUD />
                  <FatalModeBand />
                  <FatalAttackCut />
                  <BattlePanorama />
                  <SlotFxLayer />
                  <AttackFakeoutInsert />
                  <FakeoutChanceReveal />
                  <MissFakeCut />
                  <AttackLandRevealOverlay previewWinner={attackLandPreviewWinner} />
                  <DefenseChallengeCut />
                  <DefenseChallengeDevPanel />
                  <AllySummonCut />
                  <ChancePointsRevealOverlay />
                  <BonusOverlay />
                  <ResurrectionOverlay />
                  <BarChanceOverlay />
                  <RoundInsert />
                  {collectionHandoff && (
                    <CollectionPointsHandoff
                      key={collectionHandoff.key}
                      points={collectionHandoff.points}
                    />
                  )}
                  <BattleCutInOverlay />
                  <ChanceIconOverlay />
                  <PlayerFatalModeOpeningInsertTest
                    cardId="R4"
                    // Query mode remains the deterministic dev preview; null
                    // listens for the production post-win draw trigger.
                    mode={fatalModeOpeningEnabled ? fatalModeOpeningParam : null}
                    tone={fatalModeOpeningTone}
                    warmUpReady={openingChecked && !openingActive}
                  />
                  <EnemyFatalTease
                    active={Boolean(fatalPresentation.plan?.enemy?.tease) &&
                      (fatalPresentation.phase === "anticipation" || fatalPresentation.phase === "warning")}
                    stage={fatalPresentation.phase === "warning" ? "warning" : "anticipation"}
                    stops={fatalPresentation.stops}
                    enemyImage={enemy?.image ?? PLAYER_CARD_BACK_IMAGE}
                    enemyName={getEnemyCharacterName(enemy).label}
                  />
                  <FatalAttackPlaceholder active={fatalPresentation.phase === "attack"}
                    side={fatalPresentation.plan?.enemy?.attack ? "enemy" : "player"}
                    image={fatalPresentation.plan?.enemy?.attack ? enemy?.image ?? PLAYER_CARD_BACK_IMAGE : getCurrentPlayerBattleCard()?.image ?? PLAYER_CARD_BACK_IMAGE}
                    name={fatalPresentation.plan?.enemy?.attack ? getEnemyCharacterName(enemy).label : getPlayerCharacterName(getCurrentPlayerBattleCard()).label}
                  />
                </>
              )}
              {battleCoverActive && !summonPending && (
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-black z-[9998] pointer-events-none"
                />
              )}

              {/* Screen furniture belongs to the battle scene, so it leaves
                  with it while the pick phase owns the screen. */}
              {!collectionActive && !summonPending && <EnemyAttackCounter />}
            </div>
          </section>

          <div className={`bcab-led-panel${DRAW_BUTTON_3D ? " bcab-niche-3d" : ""}`}>
            {DRAW_BUTTON_3D && !orbit && (
              // gray = ready, sky = cards set (next press deals), off = locked / dealing.
              <CabinetNiche3D drawLamp={cabinetDrawLocked ? "off" : dealPhase === "set" ? "sky" : "gray"} drawPressTick={drawPressTick} autoOn={autoEnabled} />
            )}
            <div className="bcab-logo">
              DESTINY<span>WARS</span>
            </div>
            {orbitDrawing ? (
              <div className="bcab-ticker orbit-progress" role="status" aria-live="polite">
                <span>{preparing || dealPhase === "dealing" ? "DRAW" : "OPEN"}</span>
                <strong>{3 - remainingCards} / 3</strong>
                <div aria-hidden="true">
                  {[0, 1, 2].map(i => <i key={i} data-lit={i < 3 - remainingCards} />)}
                </div>
              </div>
            ) : <BattleLog variant="ticker" />}
            <StatsGraphPanel inline />
            <div className="bcab-air-controls">
            <button
              type="button"
              className={`bcab-draw-btn ${
                cabinetDrawLocked ? "bcab-draw-locked" : ""
              }${DRAW_BUTTON_3D ? " bcab-draw-btn-3d" : ""}`}
              aria-label={
                collectionResultReady
                  ? "Continue to next round"
                  : bonusVideoActive
                    ? "Skip bonus video"
                    : "Draw cards"
              }
              data-pressed={drawPressed ? "true" : "false"}
              data-led-state={drawPressed || cabinetDrawLocked ? "off" : "on"}
              aria-describedby={drawGuidanceStep === "set" || drawGuidanceStep === "deal" ? "battle-draw-guidance" : undefined}
              onPointerDown={() => { setDrawPressed(true); setDrawPressTick((n) => n + 1); }}
              onPointerUp={() => setDrawPressed(false)}
              onPointerCancel={() => setDrawPressed(false)}
              onBlur={() => setDrawPressed(false)}
              onKeyDown={(event) => { if ((event.key === " " || event.key === "Enter") && !event.repeat) { setDrawPressed(true); setDrawPressTick((n) => n + 1); } }}
              onKeyUp={() => setDrawPressed(false)}
              aria-disabled={cabinetDrawLocked}
              disabled={cabinetDrawLocked}
              onClick={handleDrawPress}
            />
            <button
              type="button"
              className={`bcab-auto ${autoEnabled ? "bcab-auto-on" : ""}`}
              aria-pressed={autoEnabled}
              disabled={overviewOpen || summonLocked || !stageReady}
              aria-label={autoEnabled ? "Turn auto play off" : "Turn auto play on"}
              onClick={handleAutoToggle}
            >
              <span className="bcab-auto-led" aria-hidden="true" />
              <span className="bcab-auto-label">AUTO</span>
              <span className="bcab-auto-state">{autoEnabled ? "ON" : "OFF"}</span>
            </button>
            </div>
            <img className="bcab-grille" src="/images/cabinet/grille-wide.png" alt="" aria-hidden="true" />
          </div>

          <DefenseShieldOverlay />

          <div
            className={`bcab-deck ${
              barChanceState.phase === "failure"
                ? "bcab-bar-failure"
                : ""
            }`}
            data-led-state={ledsBlackedOut ? "off" : "on"}
          >
            <div className="bcab-lower-led-panel" aria-hidden="true">
              <img
                className="bcab-lower-led-state bcab-lower-led-bridge"
                src="/images/battle-ui/lower-cabinet-led-v3/lower-cabinet-center-bridge-v3.webp"
                alt=""
              />
              <img
                className="bcab-lower-led-state bcab-lower-led-state-off"
                src="/images/battle-ui/lower-cabinet-led-v3/lower-cabinet-led-left-off-v3.webp"
                alt=""
              />
              <img
                className="bcab-lower-led-state bcab-lower-led-state-off"
                src="/images/battle-ui/lower-cabinet-led-v3/lower-cabinet-led-right-off-v3.webp"
                alt=""
              />
              <img
                className="bcab-lower-led-state bcab-lower-led-state-on"
                src="/images/battle-ui/lower-cabinet-led-v3/lower-cabinet-led-left-on-v3.webp"
                alt=""
              />
              <img
                className="bcab-lower-led-state bcab-lower-led-state-on"
                src="/images/battle-ui/lower-cabinet-led-v3/lower-cabinet-led-right-on-v3.webp"
                alt=""
              />
              {cabinetSignals.lowerPulse && (
                <div
                  key={cabinetSignals.lowerPulse.token}
                  className={`bcab-panel-pulse bcab-panel-pulse-${cabinetSignals.lowerPulse.mode}`}
                  style={{ "--bcab-pulse-ms": `${cabinetSignals.lowerPulse.durationMs}ms` } as CSSProperties}
                />
              )}
            </div>



            {/* The tape releases when ROUND COMPLETE appears. The physical
                DRAW button then becomes the only way to leave Pick a Bonus. */}
            {collectionActive && !collectionResultReady && (
              <div className="bcab-keepout" aria-hidden="true">
                <span className="bcab-keepout-tape bcab-keepout-tape-a">
                  KEEP OUT · KEEP OUT · KEEP OUT · KEEP OUT
                </span>
                <span className="bcab-keepout-tape bcab-keepout-tape-b">
                  KEEP OUT · KEEP OUT · KEEP OUT · KEEP OUT
                </span>
              </div>
            )}
            <div
              className="bcab-table-space"
              style={{
                transform: `translateY(${CABINET_TABLE_PITCH_OFFSET_Y}px) scaleY(${CABINET_TABLE_DEPTH_SCALE})`,
                transformOrigin: "50% 0",
              }}
            >
              <div className="bcab-card-table">
                {CARD_TABLE_3D && !orbit && <CabinetTable3D />}
                <div className="bcab-table-glass">
                  <div className="bcab-pixi-mount">
                    {audioReady && openingChecked && !openingActive && (
                      <BattlePixiStage cabinetMode />
                    )}
                  </div>
                </div>
              </div>
            </div>

            {!orbit && !summonPending && <div className="bcab-hand" aria-hidden="true">
              {hand.map(({ card, index }) => (
                <div className="bcab-hcard" key={index}>
                  <CroppedCardImage src={card.image} alt="" />
                </div>
              ))}

            </div>}
          </div>

          <div className={drawGuidanceStyles.status} role="status" aria-live="polite" aria-atomic="true">
            {drawGuidanceStep && (
              <span
                id="battle-draw-guidance"
                className={drawGuidanceStyles.cue}
                data-draw-guidance={drawGuidanceStep}
                data-compact={drawGuidanceLearned || undefined}
                style={{ "--guidance-scale": Math.max(1, 0.64 / stageScale) } as CSSProperties}
              >
                {drawGuidanceText}
              </span>
            )}
          </div>

          {/* ORBIT keeps the next unused allies in the same fan between summons. */}
          {audioReady && (orbit ? openingChecked && hand.length > 0 : handSelectionVisible) && (
            <BattleSummonPanel
              orbit={orbit}
              enemy={enemy}
              cards={hand}
              selectedIndex={selectedCardIndex}
              onSelect={handleHandSelect}
              onSummon={handleSummon}
              disabled={!stageReady || !enemy || !handSelectionVisible}
              waiting={!handSelectionVisible}
              dropTargetRef={dockRef}
              onDropActiveChange={setDockDropActive}
              getCardOverview={getCardOverview}
            />
          )}

          <CardOverviewDialog data={overview} onClose={closeOverview} />

          {/* Spans the screen AND the card deck, so a combination lights the
              whole cabinet at once rather than just the table. */}
          {audioReady && <ReelComboOverlay />}

          {quitConfirmOpen && (
            <div
              className="bcab-quit-confirm-layer"
              role="dialog"
              aria-modal="true"
              aria-labelledby="bcab-quit-title"
            >
              <div className="bcab-quit-confirm">
                <h2 id="bcab-quit-title">End this battle?</h2>
                <p>
                  Your run ends here and the saved battle is deleted. Points you
                  have already earned are kept.
                </p>

                <div className="bcab-quit-stats">
                  <div>
                    <span>Round</span>
                    <strong>{quitSummary.round}</strong>
                  </div>
                  <div>
                    <span>Earned this run</span>
                    <strong>{quitSummary.earned.toLocaleString()} pts</strong>
                  </div>
                </div>

                <div className="bcab-quit-actions">
                  <button
                    type="button"
                    className="bcab-quit-action bcab-quit-stay"
                    onClick={() => {
                      playSfx("buttonPush");
                      setQuitConfirmOpen(false);
                    }}
                    autoFocus
                  >
                    Keep playing
                  </button>
                  <button
                    type="button"
                    className="bcab-quit-action bcab-quit-end"
                    onClick={() => {
                      playSfx("buttonPush");
                      captureRunSummary("quit");
                      clearBattleSession();
                      router.push("/battle-result");
                    }}
                  >
                    End battle
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Battle opening (0806): a full-screen video that owns the whole
              cabinet before the run starts. BattlePixiStage is gated on this
              being finished, and the stage is what fires round 1's insert, so
              the ordering "opening, then round insert" falls out of that gate
              rather than needing its own timer. The fade is on the overlay, so
              the game is already live underneath as it clears. */}
          {openingActive && (
            <div
              className={`battle-opening-video-layer ${
                openingFading ? "battle-opening-video-fading" : ""
              }`}
            >
              <video
                src="/videos/openings/battle-opening.v2.mp4"
                autoPlay
                muted
                playsInline
                preload="auto"
                onEnded={finishBattleOpening}
                onError={finishBattleOpening}
              />
              {!openingFading && (
                <button type="button" className="battle-opening-skip" onClick={skipBattleOpening} aria-label="Skip opening movie">
                  SKIP <span aria-hidden="true">▶▶</span>
                </button>
              )}
            </div>
          )}

          {!audioReady && (
            <button
              type="button"
              className="battle-audio-start-gate"
              onClick={handleStartBattle}
              aria-label="Start battle with sound"
            >
              <span className="battle-audio-start-title">BATTLE START</span>
              <span className="battle-audio-start-subtitle">
                CLICK / TAP TO ENABLE SOUND
              </span>
            </button>
          )}
        </div>
      </div>
    </main>
  );
}
