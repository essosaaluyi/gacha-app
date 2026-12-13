"use client";

// PROVISIONAL presentation for the treasure-chest bonus (owner 2026-12-13).
// The ally strikes the chest; it opens (the existing reward video follows) or
// holds shut for 0 points. Drawn in DOM/CSS until the chest movies are made
// (Codex: an attack cut per character, then open / bounce-off per chest).
// The outcome is already settled in handleBonusDraw; this only shows it.

import { useEffect, type CSSProperties } from "react";
import {
  finishActiveChestBeat,
  type ChestBeat,
  type ChestTone,
} from "@/lib/battle-pixi/state/bonusPresentationStore";
import { getCurrentPlayerBattleCard } from "@/lib/battle-pixi/state/playerBattleCardStore";
import { playSfx } from "@/lib/audio/sfxStore";
import css from "./BonusChestAttack.module.css";

const OPEN_MS = 1900;
const SHUT_MS = 2100;

const TONE: Record<ChestTone, string> = {
  white: "#f4f6fb",
  blue: "#4fb4ff",
  green: "#5fe08a",
  red: "#ff4d5e",
  rainbow: "#ffffff",
};

export default function BonusChestAttack({ beat }: { beat: ChestBeat & { key: number } }) {
  const card = getCurrentPlayerBattleCard();

  useEffect(() => {
    const strike = window.setTimeout(() => playSfx(beat.opened ? "chestOpenPoint" : "buttonPush"), 450);
    const done = window.setTimeout(finishActiveChestBeat, beat.opened ? OPEN_MS : SHUT_MS);
    return () => {
      window.clearTimeout(strike);
      window.clearTimeout(done);
    };
  }, [beat.key, beat.opened]);

  return (
    <div
      className={css.layer}
      data-opened={beat.opened}
      data-tone={beat.tone}
      style={{ "--tone": TONE[beat.tone] } as CSSProperties}
    >
      <div className={css.vignette} />
      {card?.image && (
        // eslint-disable-next-line @next/next/no-img-element
        <img className={css.ally} src={card.image} alt="" draggable={false} />
      )}
      <div className={css.chest}>
        <div className={css.burst} />
        <div className={css.body} />
        <div className={css.lid} />
        <div className={css.lock} />
      </div>
      <div className={css.slash} />
      <div className={css.result}>
        <strong>{beat.opened ? "OPEN!" : "LOCKED"}</strong>
        <span>{beat.opened ? `+${beat.points}P` : "0P"}</span>
      </div>
    </div>
  );
}
