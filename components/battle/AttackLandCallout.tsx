"use client";

import SlotGlyphs from "@/components/battle/slotfx/SlotGlyphs";
import styles from "./AttackLandCallout.module.css";

// The face-off's verdict in words (owner, 2026-11-22): when the ally wins the struggle, a large,
// glittering "PLAYER'S ATTACK" in the layer's polished-steel capitals fills the empty right half.
// It slams in under the resolve flash. The steel sheet has no apostrophe, so that one mark is drawn.

const GLINTS = [
  { left: "8%", top: "12%", delay: "1250ms", size: "16cqh" },
  { left: "71%", top: "4%", delay: "1480ms", size: "11cqh" },
  { left: "96%", top: "58%", delay: "1720ms", size: "14cqh" },
  { left: "34%", top: "92%", delay: "1960ms", size: "10cqh" },
  { left: "58%", top: "46%", delay: "2240ms", size: "9cqh" },
];

const SPARKLES = Array.from({ length: 12 }, (_, index) => ({
  left: `${6 + ((index * 41) % 90)}%`,
  top: `${4 + ((index * 67) % 92)}%`,
  delay: `${1150 + ((index * 233) % 1400)}ms`,
  size: `${1.2 + ((index * 7) % 4) * 0.5}cqh`,
}));

export default function AttackLandCallout() {
  return (
    <div className={styles.layer} aria-hidden="true">
      <div className={styles.callout}>
        <div className={styles.line}>
          <SlotGlyphs text="PLAYER" tone="silver" shineDelay={1200} />
          <i className={styles.apostrophe} />
          <SlotGlyphs text="S" tone="silver" shineDelay={1620} />
        </div>
        <div className={`${styles.line} ${styles.second}`}>
          <SlotGlyphs text="ATTACK" tone="silver" shineDelay={1400} />
        </div>
        {GLINTS.map((glint) => (
          <i key={glint.left} className={styles.glint}
            style={{ left: glint.left, top: glint.top, width: glint.size, animationDelay: glint.delay }} />
        ))}
        {SPARKLES.map((sparkle) => (
          <i key={`${sparkle.left}${sparkle.top}`} className={styles.sparkle}
            style={{ left: sparkle.left, top: sparkle.top, width: sparkle.size, animationDelay: sparkle.delay }} />
        ))}
      </div>
    </div>
  );
}
