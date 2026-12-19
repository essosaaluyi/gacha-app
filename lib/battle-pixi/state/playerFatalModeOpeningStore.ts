import { enemies, players, type PreviewFighter } from "@/lib/destiny-title/roster";
import { getCurrentEnemy } from "./currentEnemyStore";
import { getCurrentPlayerBattleCard } from "./playerBattleCardStore";

type DestinyTitleMatchup = readonly [PreviewFighter, PreviewFighter];

export type PlayerFatalModeOpeningState = {
  active: boolean;
  key: number;
  cardId: "R4";
  tone: "white";
  matchup: DestinyTitleMatchup | null;
};

let armed = false;
let state: PlayerFatalModeOpeningState = {
  active: false,
  key: 0,
  cardId: "R4",
  tone: "white",
  matchup: null,
};

const listeners: (() => void)[] = [];

function notify() {
  listeners.forEach((listener) => listener());
}

/** Arms the opening insert after the player wins the attack-land struggle. */
export function armPlayerFatalModeOpening() {
  armed = true;
}

export function getCurrentDestinyTitleMatchup(): DestinyTitleMatchup | null {
  const card = getCurrentPlayerBattleCard();
  const opponent = getCurrentEnemy();
  if (!card || !opponent) return null;
  const player = players.find(({ id }) => id === card.name)
    ?? players.find((fighter) => fighter.card === card.image);
  const enemy = enemies.find(({ id }) => id === `NME${opponent.id}`);
  return player && enemy ? [player, enemy] : null;
}

/** Starts the opening insert on the next hand's first draw click. */
export function startPlayerFatalModeOpening() {
  if (!armed || state.active) return false;

  armed = false;
  state = {
    ...state,
    active: true,
    key: state.key + 1,
    matchup: getCurrentDestinyTitleMatchup(),
  };
  notify();
  return true;
}

export function hidePlayerFatalModeOpening() {
  if (!state.active) return;

  state = { ...state, active: false, matchup: null };
  notify();
}

export function finishPlayerFatalModeOpening(key: number) {
  if (state.key === key) hidePlayerFatalModeOpening();
}

export function cancelPlayerFatalModeOpening() {
  armed = false;
  hidePlayerFatalModeOpening();
}

export function getPlayerFatalModeOpeningState() {
  return state;
}

export function subscribePlayerFatalModeOpening(listener: () => void) {
  listeners.push(listener);

  return () => {
    const index = listeners.indexOf(listener);
    if (index >= 0) listeners.splice(index, 1);
  };
}
