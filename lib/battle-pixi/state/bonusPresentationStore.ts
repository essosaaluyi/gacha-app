import { defaultRng, type Rng } from "@/lib/battle-pixi/core/rng";
import { setBattlePresentationPhase } from "@/lib/battle-pixi/state/battlePresentationFlowStore";
import type { BonusType } from "@/lib/battle-pixi/core/bonusTypeLottery";
import { playSfx } from "@/lib/audio/sfxStore";
import { addBonusPoints } from "@/lib/battle-pixi/state/bonusModeStore";

let bonusOverlayVisible = false;
let bonusOpeningVisible = false;
let pendingRevealVideo = "";
let activeRevealVideo = "";
let revealKey = 0;

let listeners: (() => void)[] = [];

let bonusResultVisible = false;
let bonusResultPoints = 0;

let pendingResultAfterVideo = false;
let pendingResultPoints = 0;

let bonusGameText = "";

function notify() {
  listeners.forEach((listener) => listener());
}
export function setBonusGameText(text: string) {
  bonusGameText = text;
  notify();
}


export function queueBonusResultAfterReveal(points: number) {
  pendingResultAfterVideo = true;
  pendingResultPoints = points;
  notify();
}

export function showQueuedBonusResult() {
  if (!pendingResultAfterVideo) return false;

  bonusOverlayVisible = true;
  bonusOpeningVisible = false;
  activeRevealVideo = "";
  pendingRevealVideo = "";
  bonusResultVisible = true;
  bonusResultPoints = pendingResultPoints;

  pendingResultAfterVideo = false;
  pendingResultPoints = 0;

  setBattlePresentationPhase("bonus_result", "bonus-result");
  notify();
  return true;
}

export function showBonusResult(points: number) {
  bonusOverlayVisible = true;
  bonusOpeningVisible = false;
  activeRevealVideo = "";
  pendingRevealVideo = "";
  bonusResultVisible = true;
  bonusResultPoints = points;
  setBattlePresentationPhase("bonus_result", "bonus-result");
  notify();
}

export function hideBonusResult() {
  bonusResultVisible = false;
  bonusResultPoints = 0;
  notify();
}

// Nothing about the bonus takes the screen at the moment it is won or at the
// moment DRAW is pressed. Both the opening video and the bonus background are
// ARMED, then fire together as the cards actually come out of the deck -- so
// the battle scene stays up until the deal it is replaced by.
//
// Without this the screen flipped to the bonus background on the press before
// the deal, and the opening played straight off the defeat flip, on a turn the
// player had not started.
let bonusOpeningArmed = false;
let bonusBackgroundArmed = false;

// ── Bonus opening sequence ─────────────────────────────────────────────────
//
// The grade decides which opening plays. superMax is not simply "a third
// video": it is delivered as a FREEZE — a regular or super opening starts
// normally, the freeze cuts into it partway through, and the super-max opening
// follows. That is the whole point of the beat, so the stage is tracked here
// rather than being three unrelated clips.

export const BONUS_OPENING_VIDEOS: Record<BonusType, string> = {
  regular: "/videos/openings/bonus-regular.mp4",
  super: "/videos/openings/bonus-super.mp4",
  // Dedicated source movie restored and verified by PM on 2026-11-03.
  superMax: "/videos/openings/bonus-super-max.mp4",
};

export const BONUS_FREEZE_VIDEO = "/videos/openings/freeze.mp4";

export type BonusOpeningStage = "main" | "freeze" | "max";

let bonusOpeningType: BonusType = "regular";
// Which clip actually starts playing. For regular and super that is their own
// opening; for super max it is whichever of the two the freeze will cut into,
// since super max is never announced up front — the freeze is the reveal.
let bonusOpeningCover: "regular" | "super" = "regular";
let bonusOpeningStage: BonusOpeningStage = "main";

export function getBonusOpeningType() {
  return bonusOpeningType;
}

/** The clip on screen right now, for whichever stage the sequence is at. */
export function getBonusOpeningVideo() {
  if (bonusOpeningStage === "freeze") return BONUS_FREEZE_VIDEO;
  if (bonusOpeningStage === "max") return BONUS_OPENING_VIDEOS.superMax;

  return BONUS_OPENING_VIDEOS[bonusOpeningCover];
}

// PRESENTATION ROLL: the cover clip a super-max opening plays before the freeze.
export function armBonusOpening(type: BonusType, rng: Rng = defaultRng) {
  bonusOpeningArmed = true;
  bonusOpeningType = type;
  bonusOpeningStage = "main";
  bonusOpeningCover =
    type === "superMax"
      ? // The spec allows the freeze out of either opening, so the cover is
        // rolled on the same 6:3 shape the grades themselves use.
        rng() < 6 / 9
        ? "regular"
        : "super"
      : type;
  notify();
}

/** The freeze cuts in over the running opening. */
export function enterBonusFreeze() {
  if (!bonusOpeningVisible || bonusOpeningType !== "superMax" || bonusOpeningStage !== "main") return;

  bonusOpeningStage = "freeze";
  playSfx("freeze");
  notify();
}

/** Freeze finished: the super-max opening takes over. */
export function enterBonusOpeningMax() {
  if (!bonusOpeningVisible || bonusOpeningType !== "superMax" || bonusOpeningStage !== "freeze") return;

  bonusOpeningStage = "max";
  notify();
}

export function armBonusBackground() {
  bonusBackgroundArmed = true;
  notify();
}

export function isBonusOpeningArmed() {
  return bonusOpeningArmed;
}

// ── Opening straight off the Fatal result ─────────────────────────────────
//
// A bonus won by defeating the enemy does not wait for a deal: its opening is
// QUEUED at the defeat and starts the moment the Fatal result has finished
// showing -- at the end of the judge's freeze movie, or after the defeat beat
// when there is no judge. The screen never drops back to the battle in between,
// and no draw is spent on an opening hand. BonusOverlay owns the "has the
// result finished showing" check, since that is screen state.
let autoOpeningQueued = false;
let autoOpeningQueuedAt = 0;

export const AUTO_OPENING_DEFEAT_BEAT_MS = 3000;

export function queueAutoBonusOpening(type: BonusType) {
  armBonusOpening(type);
  // Not armed for a deal: nothing should fire it at a card release.
  bonusOpeningArmed = false;
  autoOpeningQueued = true;
  autoOpeningQueuedAt = Date.now();
  notify();
}

export function isAutoBonusOpeningQueued() {
  return autoOpeningQueued;
}

/** Milliseconds since the opening was queued (0 when nothing is queued). */
export function autoBonusOpeningAgeMs() {
  return autoOpeningQueued ? Date.now() - autoOpeningQueuedAt : 0;
}

/** Plays the queued opening. Returns false when nothing was queued. */
export function startQueuedBonusOpening() {
  if (!autoOpeningQueued) return false;
  autoOpeningQueued = false;
  showBonusOpening();
  return true;
}

/**
 * Hands the screen to the bonus, exactly once, at the deal. The opening wins
 * when both are armed -- it shows the background itself.
 * Returns false when nothing was waiting.
 */
export function consumeArmedBonusPresentation() {
  if (bonusOpeningArmed) {
    bonusOpeningArmed = false;
    bonusBackgroundArmed = false;
    showBonusOpening();
    return true;
  }

  if (bonusBackgroundArmed) {
    bonusBackgroundArmed = false;
    showBonusStaticBackground();
    return true;
  }

  return false;
}

export function showBonusOpening() {
  setBattlePresentationPhase("bonus_video", "bonus-opening-video");
  bonusOverlayVisible = true;
  bonusOpeningVisible = true;
  bonusOpeningStage = "main";
  pendingRevealVideo = "";
  activeRevealVideo = "";

  // Cue matches the clip actually playing, not the grade -- a super max opens
  // on its cover clip and must sound like that clip until the freeze hits.
  playSfx(
    bonusOpeningCover === "regular" ? "bonusRegularOpen" : "bonusSuperOpen"
  );

  notify();
}

export function finishBonusOpeningPresentation() {
  if (!bonusOpeningVisible) return;
  bonusOpeningVisible = false;
  setBattlePresentationPhase("next_round_ready", "bonus-opening-complete");
  notify();
}

export function hideBonusOpening() {
  bonusOpeningVisible = false;
  notify();
}

// ── Treasure-chest beat ────────────────────────────────────────────────────
//
// A chest game shows the ally attacking the chest before anything else: the
// chest opens (then the reward video plays) or stays shut (0 points). Settled
// at the draw, played once the cards are face up, like the reward video.
export type ChestTone = "white" | "blue" | "green" | "red" | "rainbow";
export type ChestBeat = { opened: boolean; tone: ChestTone; points: number };

let pendingChestBeat: ChestBeat | null = null;
let activeChestBeat: (ChestBeat & { key: number }) | null = null;
let chestKey = 0;

export function setPendingChestBeat(beat: ChestBeat | null) {
  pendingChestBeat = beat;
  notify();
}

/** Points an opened chest has yet to credit (0 when none is waiting). */
export function pendingChestPoints() {
  return pendingChestBeat?.opened ? pendingChestBeat.points : 0;
}

/** Plays the pending chest beat. Returns false when this game had none. */
export function playPendingChestBeat() {
  if (!pendingChestBeat) return false;
  chestKey += 1;
  activeChestBeat = { ...pendingChestBeat, key: chestKey };
  pendingChestBeat = null;
  setBattlePresentationPhase("bonus_video", "bonus-chest-attack");
  bonusOverlayVisible = true;
  bonusOpeningVisible = false;
  notify();
  return true;
}

/** The chest has opened or held: on to the reward video, the result, or the next game. */
export function finishActiveChestBeat() {
  if (!activeChestBeat) return;
  if (activeChestBeat.opened) addBonusPoints(activeChestBeat.points);
  activeChestBeat = null;
  if (playPendingBonusRevealVideo()) return;
  if (showQueuedBonusResult()) return;
  setBattlePresentationPhase("next_round_ready", "bonus-chest-complete");
  notify();
}

export function setPendingBonusRevealVideo(videoPath: string) {
  pendingRevealVideo = videoPath;
  notify();
}

export function playPendingBonusRevealVideo() {
  if (!pendingRevealVideo) return false;

  // No points-gain cue here: that fanfare belongs to the normal-battle chance
  // reward only. Bonus reward videos carry their own audio.
  setBattlePresentationPhase("bonus_video", "bonus-reveal-video");
  bonusOverlayVisible = true;
  bonusOpeningVisible = false;
  activeRevealVideo = "";
  revealKey += 1;

  setTimeout(() => {
    activeRevealVideo = pendingRevealVideo;
    pendingRevealVideo = "";
    notify();
  }, 0);

  notify();
  return true;
}

export function finishActiveBonusRevealVideo() {
  if (pendingResultAfterVideo) {
    showQueuedBonusResult();
    return;
  }

  activeRevealVideo = "";
  setBattlePresentationPhase("next_round_ready", "bonus-reveal-complete");
  notify();
}

export function hideBonusRevealVideo() {
  activeRevealVideo = "";
  notify();
}

export function hideBonusOverlay() {
  bonusOverlayVisible = false;
  bonusOpeningVisible = false;
  bonusOpeningArmed = false;
  bonusBackgroundArmed = false;
  pendingRevealVideo = "";
  activeRevealVideo = "";
  revealKey = 0;

  bonusResultVisible = false;
  bonusResultPoints = 0;

  pendingResultAfterVideo = false;
  pendingResultPoints = 0;

  bonusGameText = "";
  autoOpeningQueued = false;
  pendingChestBeat = null;
  activeChestBeat = null;

  notify();
}

export function getBonusPresentationState() {
  return {
    bonusOverlayVisible,
    bonusOpeningVisible,
    pendingRevealVideo,
    activeRevealVideo,
    revealKey,
    bonusResultVisible,
    bonusResultPoints,
    pendingResultAfterVideo,
    bonusGameText,
    bonusOpeningType,
    bonusOpeningStage,
    autoOpeningQueued,
    activeChestBeat,
  };
}

export function subscribeBonusPresentation(listener: () => void) {
  listeners.push(listener);

  return () => {
    listeners = listeners.filter((l) => l !== listener);
  };
}

export function showBonusStaticBackground() {
  bonusOverlayVisible = true;
  bonusOpeningVisible = false;
  activeRevealVideo = "";
  notify();
}

export function getBonusPresentationSnapshot(){return structuredClone({bonusOverlayVisible,bonusOpeningVisible,pendingRevealVideo,activeRevealVideo,revealKey,bonusResultVisible,bonusResultPoints,pendingResultAfterVideo,pendingResultPoints,bonusGameText,bonusOpeningArmed,bonusBackgroundArmed,bonusOpeningType,bonusOpeningCover,bonusOpeningStage,autoOpeningQueued,pendingChestBeat});}
export function restoreBonusPresentationSnapshot(value?: Omit<ReturnType<typeof getBonusPresentationSnapshot>,"autoOpeningQueued"|"pendingChestBeat">&{autoOpeningQueued?:boolean;pendingChestBeat?:ChestBeat|null}){if(!value)return;
bonusOverlayVisible=structuredClone(value.bonusOverlayVisible);
bonusOpeningVisible=structuredClone(value.bonusOpeningVisible);
pendingRevealVideo=structuredClone(value.pendingRevealVideo);
activeRevealVideo=structuredClone(value.activeRevealVideo);
revealKey=structuredClone(value.revealKey);
bonusResultVisible=structuredClone(value.bonusResultVisible);
bonusResultPoints=structuredClone(value.bonusResultPoints);
pendingResultAfterVideo=structuredClone(value.pendingResultAfterVideo);
pendingResultPoints=structuredClone(value.pendingResultPoints);
bonusGameText=structuredClone(value.bonusGameText);
bonusOpeningArmed=structuredClone(value.bonusOpeningArmed);
bonusBackgroundArmed=structuredClone(value.bonusBackgroundArmed);
bonusOpeningType=structuredClone(value.bonusOpeningType);
bonusOpeningCover=structuredClone(value.bonusOpeningCover);
bonusOpeningStage=structuredClone(value.bonusOpeningStage);
// Older saves predate the queue. A restored queue waits a fresh defeat beat.
autoOpeningQueued=value.autoOpeningQueued===true;
autoOpeningQueuedAt=Date.now();
pendingChestBeat=value.pendingChestBeat?structuredClone(value.pendingChestBeat):null;
activeChestBeat=null;
notify();
}
