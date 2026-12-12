export type BattlePresentationPhase =
  | "round_intro"
  | "draw_reveal"
  | "tease"
  | "bonus_video"
  | "bonus_result"
  | "collection"
  | "next_round_ready"
  | "defeat"
  | "game_over";

export type BattlePresentationFlowState = {
  phase: BattlePresentationPhase;
  reason: string;
  summon: BattleSummonState;
};

export type BattleSummonState = {
  enemyKey: string | null;
  enemy: "waiting" | "summoning" | "ready";
  enemyStartedAt: number | null;
  playerIndex: number | null;
  player: "absent" | "summoning" | "ready";
  playerStartedAt: number | null;
};

function emptySummonState(): BattleSummonState {
  return { enemyKey: null, enemy: "waiting", enemyStartedAt: null,
    playerIndex: null, player: "absent", playerStartedAt: null };
}

const summonSounds = new Set<string>();

let state: BattlePresentationFlowState = {
  phase: "round_intro",
  reason: "battle-reset",
  summon: emptySummonState(),
};
let teaseTimer: ReturnType<typeof setTimeout> | null = null;
const listeners: (() => void)[] = [];

function notify() {
  listeners.forEach((listener) => listener());
}

function clearTeaseTimer() {
  if (!teaseTimer) return;
  clearTimeout(teaseTimer);
  teaseTimer = null;
}

export function getBattlePresentationFlow() {
  return state;
}

export function setBattlePresentationPhase(
  phase: BattlePresentationPhase,
  reason: string = phase
) {
  clearTeaseTimer();
  state = { ...state, phase, reason };
  notify();
}

export function beginBattleTease(durationMs: number, reason: string) {
  clearTeaseTimer();
  state = { ...state, phase: "tease", reason };
  notify();

  teaseTimer = setTimeout(() => {
    teaseTimer = null;
    state = { ...state, phase: "next_round_ready", reason: `${reason}-complete` };
    notify();
  }, durationMs);
}

export function canRequestBattleDraw() {
  return state.phase === "next_round_ready" && areBattleSummonsReady();
}

/**
 * Owner 2026-12-12 (tempo): the battle may go on as soon as both summons have STARTED; their
 * animations keep playing while the player draws. Before, DRAW waited for both to finish.
 */
export function areBattleSummonsReady() {
  return state.summon.enemy !== "waiting" && state.summon.player !== "absent";
}

/** A summon that started outside a round banner opens the draw at once (see areBattleSummonsReady). */
function openDrawIfSummonsStarted() {
  if (state.phase === "round_intro" && state.reason === "player-summon" && areBattleSummonsReady()) {
    state = { ...state, phase: "next_round_ready", reason: "summons-started" };
  }
}

export function prepareEnemySummon(enemyKey: string) {
  if (state.summon.enemyKey === enemyKey) return;
  state = { ...state, summon: { ...state.summon, enemyKey, enemy: "waiting", enemyStartedAt: null } };
  notify();
}

export function startEnemySummon() {
  if (!state.summon.enemyKey || state.summon.enemy !== "waiting") return;
  state = { ...state, summon: { ...state.summon, enemy: "summoning", enemyStartedAt: Date.now() } };
  openDrawIfSummonsStarted();
  notify();
}

export function preparePlayerSummon(index: number) {
  if (state.summon.playerIndex === index && state.summon.player !== "absent") return;
  clearTeaseTimer();
  // a round banner still on screen keeps its phase (hideRoundInsert opens the draw when it goes)
  const bannerUp = state.phase === "round_intro" && state.reason.startsWith("round-intro:");
  state = { ...state, ...(bannerUp ? {} : { phase: "round_intro" as const, reason: "player-summon" }),
    summon: { ...state.summon, playerIndex: index, player: "summoning", playerStartedAt: Date.now() } };
  openDrawIfSummonsStarted();
  notify();
}

export function clearPlayerSummon() {
  state = { ...state, summon: { ...state.summon, playerIndex: null, player: "absent", playerStartedAt: null } };
  notify();
}

export function completeBattleSummon(side: "enemy" | "player", identity: string | number) {
  const summon = state.summon;
  if (side === "enemy" ? summon.enemyKey !== identity || summon.enemy !== "summoning"
    : summon.playerIndex !== identity || summon.player !== "summoning") return;
  state = { ...state, summon: { ...summon, [side]: "ready" } };
  if (areBattleSummonsReady() && state.phase === "round_intro") {
    state = { ...state, phase: "next_round_ready", reason: "summons-complete" };
  }
  notify();
}

export function claimBattleSummonSound(side: "enemy" | "player", identity: string | number) {
  const key = `${side}:${identity}`;
  if (summonSounds.has(key)) return false;
  summonSounds.add(key);
  return true;
}

export function restoreBattleSummons(enemyKey: string, playerIndex: number | null) {
  state = { ...state, summon: { enemyKey, enemy: "ready", enemyStartedAt: null,
    playerIndex, player: playerIndex === null ? "absent" : "ready", playerStartedAt: null } };
  notify();
}

export function isBattlePresentationLocked() {
  return !canRequestBattleDraw();
}

export function resetBattlePresentationFlow() {
  summonSounds.clear();
  state = { ...state, summon: emptySummonState() };
  setBattlePresentationPhase("round_intro", "battle-reset");
}

export function subscribeBattlePresentationFlow(listener: () => void) {
  listeners.push(listener);
  return () => {
    const index = listeners.indexOf(listener);
    if (index >= 0) listeners.splice(index, 1);
  };
}
