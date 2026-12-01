import { patchConfig } from "@/lib/game-config/patchConfig";

let fatalModeGamesLeft = 0;
let fatalModeTotalGames = 0;
let fatalModeHit = false;
/** The game of the window the hit landed on (1-based), for the sealed cards. */
let fatalModeHitTurn: number | null = null;
export function getFatalModeHitTurn() { return fatalModeHitTurn; }
type GuaranteedBonusType = "regular" | "super" | "superMax";
let guaranteedBonusType: GuaranteedBonusType | null = null;
export function getGuaranteedFatalBonusType() { return guaranteedBonusType; }
export function setGuaranteedFatalBonusType(value: GuaranteedBonusType | null) { guaranteedBonusType = value; }

let listeners: (() => void)[] = [];

/**
 * How the most recent window ended. `key` counts windows, so a reader can tell
 * a fresh ending from the one it has already seen. Read by the judge
 * presentation, which shows the result once the cards have been turned.
 */
let windowOutcome: { key: number; enemyDefeated: boolean } | null = null;
export function getFatalWindowOutcome() { return windowOutcome; }

export function getFatalModeGamesLeft() {
  return fatalModeGamesLeft;
}

export function isFatalModeActive() {
  return fatalModeGamesLeft > 0;
}

/**
 * Whether a hit has already landed in the current window. Read by the disc's
 * anticipation cue: on the final turn a prior hit means the kill is already
 * settled, which is the one place its top colour can be honest in advance.
 */
export function hasFatalModeHit() {
  return fatalModeHit;
}

export function startFatalMode(options: { guaranteedDefeat?: boolean } = {}) {
  guaranteedBonusType = null;
  // Read at arm time so an admin change applies to the next window.
  const games = Math.max(1, Math.round(patchConfig.fatalMode.playerWindowGames));

  fatalModeGamesLeft = games;
  fatalModeTotalGames = games;
  // Triple BAR starts the normal Fatal Mode presentation, but its eventual
  // enemy defeat is already locked in regardless of the following hands.
  fatalModeHit = options.guaranteedDefeat === true;
  fatalModeHitTurn = fatalModeHit ? 1 : null;

  listeners.forEach((listener) => listener());
}

export function registerFatalModeHit() {
  if (!isFatalModeActive()) return;

  if (fatalModeHitTurn === null) fatalModeHitTurn = fatalModeTotalGames - fatalModeGamesLeft + 1;
  fatalModeHit = true;
}

export function consumeFatalModeTurn() {
  if (!isFatalModeActive()) return null;

  const turnNumber =
    fatalModeTotalGames - fatalModeGamesLeft + 1;

  fatalModeGamesLeft -= 1;

  const finished = fatalModeGamesLeft <= 0;

  const result = {
    turnNumber,
    finished,
    enemyDefeated: finished && fatalModeHit,
  };
  if (finished) windowOutcome = { key: (windowOutcome?.key ?? 0) + 1, enemyDefeated: result.enemyDefeated };

  listeners.forEach((listener) => listener());

  return result;
}

export function subscribeFatalMode(listener: () => void) {
  listeners.push(listener);

  return () => {
    listeners = listeners.filter((l) => l !== listener);
  };
}

export function getPlayerFatalSnapshot() {
  return { gamesLeft: fatalModeGamesLeft, totalGames: fatalModeTotalGames, hit: fatalModeHit, guaranteedBonusType };
}

export function restorePlayerFatal(snapshot?: { gamesLeft: number; totalGames: number; hit: boolean; guaranteedBonusType?: GuaranteedBonusType | null }) {
  fatalModeTotalGames = Math.max(0, Math.floor(snapshot?.totalGames ?? 0));
  fatalModeGamesLeft = Math.max(0, Math.min(fatalModeTotalGames, Math.floor(snapshot?.gamesLeft ?? 0)));
  fatalModeHit = snapshot?.hit === true;
  fatalModeHitTurn = null;
  const grade = snapshot?.guaranteedBonusType;
  guaranteedBonusType = fatalModeGamesLeft > 0 && fatalModeHit &&
    (grade === "regular" || grade === "super" || grade === "superMax") ? grade : null;
  listeners.forEach(listener => listener());
}
