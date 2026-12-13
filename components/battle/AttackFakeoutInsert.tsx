"use client";

import { useLayoutEffect, useRef, useSyncExternalStore } from "react";
import Image from "next/image";
import {
  getAttackFakeoutInsertState,
  subscribeAttackFakeoutInsert,
  type AttackFakeoutInsertItem,
} from "@/lib/battle-pixi/state/attackFakeoutInsertStore";
import styles from "./AttackFakeoutInsert.module.css";
import { dialoguePlacement } from "./attackDialoguePlacement";

// Horizontal offset, vertical offset, and zoom inside the circular portrait.
// The source art is shared, so the framing is kept here with the window.
const portraitFraming: Record<string, readonly [number, number, number]> = {
  R1: [0, -5, 0.94], R2: [0, -6, 1.08], R3: [0, -2, 1.23], R4: [-4, 8, 1.24],
  SR1: [0, 13, 1.25], SR2: [0, 6, 1.19], SR3: [0, 7, 1.25], SR4: [-14, -3, 1.19],
  SSR1: [0, 6, 1.14], SSR2: [-7, -5, 1.15], SSR3: [0, 8, 1.18], SSR4: [0, 4, 1.18],
  UR1: [-8, 4, 1.22], UR2: [0, 3, 1.16], UR3: [5, -3, 1.16],
  enemy1: [5, 9, 1.15], enemy2: [0, 6, 1.19], enemy3: [0, 11, 1.18],
  enemy4: [8, 8, 1.14], enemy5: [18, 7, 1.18], enemy6: [4, 12, 1.21],
  enemy7: [0, 15, 1.18], enemy8: [0, 10, 1.18], enemy9: [-4, 2, 1.16],
  enemy10: [-10, 9, 1.22], enemy11: [6, 10, 1.19], enemy12: [9, 12, 1.17], enemy13: [0, 8, 1.17],
};

function Portrait({ src }: { src: string }) {
  const id = src.split("/").at(-1)?.replace(/\.png$/, "") ?? "";
  const [x, y, scale] = portraitFraming[id] ?? [0, 0, 1];
  return (
    <div className={styles.portrait} aria-hidden>
      <Image src={src} alt="" fill sizes="48px" unoptimized style={{ transform: `translate(${x}%, ${y}%) scale(${scale})` }} />
    </div>
  );
}

function DialogueBubble({ insert, row, stacked, phase }: {
  insert: AttackFakeoutInsertItem;
  row: "upper" | "lower";
  stacked: boolean;
  phase: "idle" | "scrolling" | "exiting";
}) {
  const ref = useRef<HTMLDivElement>(null);
  const { side, subject, line, tone } = insert;

  useLayoutEffect(() => {
    const bubble = ref.current;
    const screen = bubble?.parentElement;
    if (!bubble || !screen) return;

    const place = () => {
      const position = dialoguePlacement(screen, bubble, side, stacked && row === "upper");
      if (!position) return;
      const values = {
        "dialogue-x": `${position.x}px`, "dialogue-y": `${position.y}px`,
        "leader-x": `${position.tipX}px`, "leader-y": `${position.tipY}px`,
        "leader-length": `${position.length}px`, "leader-angle": `${position.angle}rad`,
      };
      for (const [name, value] of Object.entries(values)) bubble.style.setProperty(`--${name}`, value);
    };

    place();
    const observer = new ResizeObserver(place);
    observer.observe(screen);
    observer.observe(bubble);
    screen.querySelectorAll(".battle-spawn-character-slot:not(.battle-spawn-fx-probe)").forEach((slot) => observer.observe(slot));
    window.addEventListener("resize", place);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", place);
    };
  }, [row, side, stacked]);

  return (
    <div ref={ref} className={styles.anchor} data-attack-fakeout-id={insert.id}
      data-attack-fakeout-phase={phase} data-attack-fakeout-row={row}
      data-attack-fakeout-side={side} data-tone={tone}
      data-leaving={phase === "exiting" || (phase === "scrolling" && row === "upper") || undefined}>
      <span className={styles.leader} aria-hidden />
      <div className={styles.bubble}>
        {subject.iconImage && <Portrait src={subject.iconImage} />}
        <div className={styles.copy}>
          {subject.name && <div className={styles.name}>{subject.displayName || subject.name}</div>}
          {line && <div className={styles.phrase}>{line}</div>}
        </div>
      </div>
    </div>
  );
}

export default function AttackFakeoutInsert() {
  const { inserts, phase } = useSyncExternalStore(
    subscribeAttackFakeoutInsert, getAttackFakeoutInsertState, getAttackFakeoutInsertState,
  );
  const stacked = inserts.length === 2 && inserts[0].side === inserts[1].side;

  return (
    <>
      {inserts.map((insert, index) => (
        <DialogueBubble key={insert.id} insert={insert} row={index === 0 ? "upper" : "lower"} stacked={stacked} phase={phase} />
      ))}
    </>
  );
}
