"use client";

import { useCallback, useRef, useState } from "react";
import ChancePointsRevealView, { chancePointsVideoSrc } from "@/components/battle/ChancePointsRevealView";
import { SFX } from "@/lib/audio/sfxStore";
import { cards, rarityRates } from "@/lib/game-config/generated";
import styles from "./page.module.css";

const rewards = [20, 30, 50];
const cardGroups = Object.keys(rarityRates).map(rarity => ({
  rarity,
  cards: cards.filter(card => card.rarity === rarity),
}));

export default function ChancePointsPreview() {
  const [reveal, setReveal] = useState({ cardName: "R1", points: 30, play: 0 });
  const audioRef = useRef<HTMLAudioElement>(null);

  const readAudioElapsedMs = useCallback(() => {
    const audio = audioRef.current;
    return audio && !audio.paused ? audio.currentTime * 1000 : null;
  }, []);

  function playPreview(cardName: string, points: number, withSound = false) {
    const audio = audioRef.current;
    if (audio) {
      audio.pause();
      if (withSound) {
        audio.currentTime = 0;
        void audio.play().catch(() => {});
      }
    }
    setReveal(current => ({ cardName, points, play: current.play + 1 }));
  }

  return (
    <main className={styles.page}>
      <div className={styles.stage} aria-label={`${reveal.cardName}のチャンス報酬`}>
        <ChancePointsRevealView
          key={reveal.play}
          points={reveal.points}
          background={chancePointsVideoSrc(reveal.cardName)}
          readAudioElapsedMs={readAudioElapsedMs}
        />
      </div>
      <div className={styles.controls}>
        <label className={styles.cardPicker}>
          カード
          <select value={reveal.cardName} onChange={event => playPreview(event.currentTarget.value, reveal.points)}>
            {cardGroups.map(({ rarity, cards: group }) => (
              <optgroup key={rarity} label={rarity}>
                {group.map(card => <option key={card.name} value={card.name}>{card.name}</option>)}
              </optgroup>
            ))}
          </select>
        </label>
        <div className={styles.rewards} role="group" aria-label="報酬額を選んで再生">
          {rewards.map(points => (
            <button
              key={points}
              type="button"
              aria-label={`+${points} ポイントを再生`}
              aria-pressed={reveal.points === points}
              onClick={() => playPreview(reveal.cardName, points)}
            >
              +{points}
            </button>
          ))}
        </div>
        <button type="button" onClick={() => playPreview(reveal.cardName, reveal.points, true)}>
          音付きで再生
        </button>
      </div>
      <audio ref={audioRef} src={SFX.pointsGained} preload="auto" />
    </main>
  );
}
