"use client";

import { useState } from "react";
import ChancePointsRevealView, { chancePointsVideoSrc } from "@/components/battle/ChancePointsRevealView";
import styles from "./page.module.css";

const rewards = [20, 30, 50];

export default function ChancePointsPreview() {
  const [reveal, setReveal] = useState({ points: 30, play: 0 });

  return (
    <main className={styles.page}>
      <div className={styles.stage} aria-label="R1のチャンス報酬">
        <ChancePointsRevealView
          key={reveal.play}
          points={reveal.points}
          background={chancePointsVideoSrc("R1")}
        />
      </div>
      <div className={styles.controls} aria-label="報酬額を選んで再生">
        {rewards.map(points => (
          <button
            key={points}
            type="button"
            aria-label={`+${points} ポイントを再生`}
            aria-pressed={reveal.points === points}
            onClick={() => setReveal(current => ({ points, play: current.play + 1 }))}
          >
            +{points}
          </button>
        ))}
      </div>
    </main>
  );
}
