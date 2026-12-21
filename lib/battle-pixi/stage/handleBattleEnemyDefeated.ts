import { addBattleLog } from "@/lib/battle-pixi/state/battleLogStore";
import { clearAttackFakeout } from "@/lib/battle-pixi/state/attackFakeoutStore";
import {
  consumeForcedBonusOpeningType,
  startBonusOpening,
} from "@/lib/battle-pixi/state/bonusModeStore";
import { triggerEnemyDefeatPresentation } from "@/lib/battle-pixi/state/enemyDefeatPresentationStore";
import { logEvent } from "@/lib/events/gameEventStore";
import type { BonusType } from "@/lib/battle-pixi/core/bonusTypeLottery";
import { resolveBonusTurnForPlay } from "@/lib/battle-pixi/turnForPlay";
import { getCurrentPlayerBattleCard } from "@/lib/battle-pixi/state/playerBattleCardStore";
import {
  addBonusStock,
  scheduleUr1BoostAfterCollection,
  terminateActiveBarBoost,
} from "@/lib/battle-pixi/state/barProgressionStore";
import { settleBonusGrade } from "@/lib/battle-pixi/stage/handleBonusDraw";
import {
  AUTO_OPENING_DEFEAT_BEAT_MS,
  isAutoBonusOpeningQueued,
  queueAutoBonusOpening,
  setBonusGameText,
  startQueuedBonusOpening,
} from "@/lib/battle-pixi/state/bonusPresentationStore";
import { notifyBonusOpeningStarted } from "@/lib/battle-pixi/state/cabinetSignalStore";

// Last resort only: BonusOverlay starts the queued opening as soon as the Fatal
// result has finished showing. Should nothing on screen ever report that, the
// opening still starts rather than leave the machine waiting on a bonus no
// press can reach.
const AUTO_OPENING_FALLBACK_MS = 20_000;

type HandleBattleEnemyDefeatedArgs = {
  setPendingNextRound: (value: boolean) => void;
  presentation?: "default" | "barChance";
  forcedBonusType?: BonusType | null;
};

/**
 * Enemy defeated on the third flip. The bonus starts off the Fatal result: its
 * grade is settled here and its opening video QUEUED, to play the moment the
 * result has finished showing (the end of the judge's freeze movie). The screen
 * goes freeze -> bonus opening without dropping back to the battle, and the
 * draw pressed over the opening is the bonus's first game.
 *
 * Previously the opening waited for the next deal: the player saw the battle
 * scene again, pressed DRAW for an "opening hand" that was not a bonus game,
 * and a second press over the video only skipped it.
 */
export function handleBattleEnemyDefeated({
  setPendingNextRound,
  presentation = "default",
  forcedBonusType = null,
}: HandleBattleEnemyDefeatedArgs) {
  clearAttackFakeout();
  addBattleLog("Enemy Defeated!", "success");
  if (presentation === "default") triggerEnemyDefeatPresentation();

  // The only place a defeat is actually confirmed, so it is the only honest
  // place to count one. The end-of-run summary reads these back per battleId
  // rather than inferring a count from the round number, which would over-count
  // any round that ends without a kill.
  logEvent({ kind: "enemyDefeated", detail: {} });

  startBonusOpening(forcedBonusType);
  logEvent({ kind: "bonusStart", detail: { mode: "classic" } });
  addBattleLog("Bonus Opening Started!", "chance");

  // The grade needs an opening hand (a Chance in it is the bonus chance). No
  // hand is dealt for the opening any more, so the same hand is rolled unseen:
  // the grade odds are unchanged. A super-max grade converts the classic
  // opening into the nested loop inside settleBonusGrade.
  terminateActiveBarBoost();
  const opening = resolveBonusTurnForPlay({
    mode: "opening",
    forcedGrade: consumeForcedBonusOpeningType(),
  });
  const bonusType = settleBonusGrade(opening.battle.cards.includes("Chance"), opening.grade);
  notifyBonusOpeningStarted();
  setBonusGameText("BONUS OPENING");
  queueAutoBonusOpening(bonusType);

  if (presentation === "barChance") addBonusStock();
  if (getCurrentPlayerBattleCard()?.name === "UR1") {
    scheduleUr1BoostAfterCollection();
  }

  // The draw stays locked until the opening takes the screen (its video phase
  // accepts the press). BonusOverlay starts it; this is only the safety net.
  window.setTimeout(() => {
    if (isAutoBonusOpeningQueued()) startQueuedBonusOpening();
  }, AUTO_OPENING_FALLBACK_MS + AUTO_OPENING_DEFEAT_BEAT_MS);

  setPendingNextRound(false);
}
