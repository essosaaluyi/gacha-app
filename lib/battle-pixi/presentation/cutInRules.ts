import { currentPlayerCardImage, playerCardFrontImage } from "@/lib/cards/cardAssets";
import mamiClip from "./mamiInterruptClip.json";
import type {
  BattleCardSymbol,
  BattleOutcome,
  BattleResult,
} from "@/lib/battle-pixi/core/resultLottery";
import {
  showBattleCutIn,
  type BattleCutInTone,
} from "@/lib/battle-pixi/state/battleCutInStore";
import { playSfx } from "@/lib/audio/sfxStore";
import { getCurrentPlayerBattleCard } from "@/lib/battle-pixi/state/playerBattleCardStore";

// The three act title inserts (daytime field / player fatal / enemy fatal)
// were removed: they interrupted the battle at its three biggest moments
// without adding information, so their helper, duration and asset map are all
// gone with them. The scene SVGs remain under
// public/images/battle-ui/scenes/theatre-fatal-v1/ if the beat is ever rebuilt.

// Interruption cut-in (split-shutter reveal). A null entry renders the striped
// placeholder band instead of art, without changing any sequencing code.
// `default` is only the last resort: the cut-in normally shows the card the
// player is actually fighting with, so it matches the summoned character.
export const BATTLE_INTERRUPT_CUT_IN_ASSETS: Record<string, string | null> = {
  default: playerCardFrontImage("R1"),
};

// Must match --bicut-dur on .battle-interrupt-cut-in in globals.css: this is
// how long the overlay stays mounted, the CSS is how long it animates.
export const BATTLE_INTERRUPT_CUT_IN_DURATION_MS = 2000;

export function isMamiInterruptCutIn(asset?: string | null) {
  return Boolean(asset && currentPlayerCardImage(asset) === playerCardFrontImage("UR1"));
}

export function getInterruptCutInDuration(asset?: string | null) {
  return isMamiInterruptCutIn(asset)
    ? mamiClip.frameCount * 1000 / mamiClip.fps
    : BATTLE_INTERRUPT_CUT_IN_DURATION_MS;
}

export function showInterruptCutIn(options?: {
  title?: string;
  subtitle?: string;
  tone?: BattleCutInTone;
  asset?: string | null;
  durationMs?: number;
}) {
  const asset = options?.asset ??
    getCurrentPlayerBattleCard()?.image ??
    BATTLE_INTERRUPT_CUT_IN_ASSETS.default;
  playSfx("cutIn");
  showBattleCutIn({
    title: options?.title ?? "CUT IN",
    subtitle: options?.subtitle,
    tone: options?.tone ?? "rainbow",
    durationMs: options?.durationMs ?? getInterruptCutInDuration(asset),
    variant: "interrupt",
    asset: asset ?? undefined,
  });
}

export function showSymbolCutIn(symbol: BattleCardSymbol) {
  if (symbol === "Chance") {
    showBattleCutIn({
      title: "CHANCE",
      subtitle: "Attack route unlocked",
      tone: "chance",
      durationMs: 900,
    });
    return;
  }

  if (symbol === "Attack") {
    showBattleCutIn({
      title: "ATTACK",
      subtitle: "Target check",
      tone: "attack",
      durationMs: 750,
    });
    return;
  }

  if (symbol === "Bar") {
    showBattleCutIn({
      title: "BAR",
      subtitle: "Bonus signal",
      tone: "bonus",
      durationMs: 900,
    });
    return;
  }

  if (symbol === "Reply") {
    showBattleCutIn({
      title: "REPLY",
      subtitle: "Counter signal",
      tone: "info",
      durationMs: 700,
    });
  }
}

/**
 * No result is announced in words over the scene. A real slot machine says
 * nothing of the kind, and the text only covered what the table already shows.
 *
 * - Double and Triple Chance (owner, 2026-11-17): the second and third Chance
 *   send their lightning over the table as they land (SlotCardImpact).
 * - BAR ALIGN (owner, 2026-11-18, after seeing it): three BARs on the table
 *   and the BAR CHANCE presentation already say it.
 * - Attack: the fakeout presentation that follows is the beat, and the old
 *   red "ATTACK RESULT" box only got in front of it.
 *
 * Kept as the one place a result cut-in would be chosen, should one return.
 */
function getResultCutIn(
  result: BattleOutcome
): { title: string; subtitle: string; tone: BattleCutInTone; durationMs: number } | null {
  void result;
  return null;
}

export function showResultCutIn(result: BattleResult) {
  const cutIn = getResultCutIn(result.result);

  if (!cutIn) return false;

  showBattleCutIn(cutIn);
  return true;
}
