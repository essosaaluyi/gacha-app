// PROVISIONAL — looping star glints over a title (owner 2026-12-18), used by the ally summon title
// and the enemy wall title. Positions are % of the title box; a fixed list so every play matches.
import styles from "./TitleTwinkle.module.css";

type Props = {
  /** [x %, y %] spots on the letters. */
  spots: [number, number][];
  /** When the title has landed (CSS time). */
  delay: string;
  tint?: string;
};

export default function TitleTwinkle({ spots, delay, tint }: Props) {
  return (
    <div className={styles.twinkle} style={{ "--delay": delay, "--tint": tint } as React.CSSProperties} aria-hidden>
      {spots.map(([x, y], i) => {
        // spread the phases and sizes so the stars never fire together
        const dur = 1.6 + ((i * 37) % 9) * 0.12;
        const at = ((i * 0.53) % 1.6).toFixed(2);
        const s = 5 + ((i * 29) % 5) * 0.8;
        return (
          <span
            key={i}
            className={styles.star}
            style={{ left: `${x}%`, top: `${y}%`, "--dur": `${dur}s`, "--at": `${at}s`, "--s": `${s}%` } as React.CSSProperties}
          />
        );
      })}
    </div>
  );
}
