"use client";

import { useLayoutEffect, useRef, useSyncExternalStore } from "react";
import {
  getAttackFakeoutInsertState,
  subscribeAttackFakeoutInsert,
  type AttackFakeoutInsertItem,
} from "@/lib/battle-pixi/state/attackFakeoutInsertStore";
import styles from "./AttackFakeoutInsert.module.css";
import { dialoguePlacement } from "./attackDialoguePlacement";

function DialogueBubble({ insert, row, stacked, phase }: {
  insert: AttackFakeoutInsertItem;
  row: "upper" | "lower";
  stacked: boolean;
  phase: "idle" | "scrolling" | "exiting";
}) {
  const ref = useRef<HTMLDivElement>(null);
  const { side, line, tone } = insert;

  useLayoutEffect(() => {
    const bubble = ref.current;
    const screen = bubble?.parentElement;
    if (!bubble || !screen) return;

    const place = () => {
      const position = dialoguePlacement(screen, bubble, side, stacked && row === "upper");
      if (!position) return;
      const values = {
        "dialogue-x": `${position.x}px`, "dialogue-y": `${position.y}px`,
        "tail-x": `${position.tailX}px`, "tail-y": `${position.tailY}px`,
        "tail-length": `${position.tailLength}px`, "tail-direction": `${position.tailDirection}`,
        "tail-skew": `${position.tailSkew}rad`,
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
      <div className={styles.bubble}>
        <span className={styles.tail} aria-hidden />
        {line}
      </div>
    </div>
  );
}

export default function AttackFakeoutInsert() {
  const { inserts, phase } = useSyncExternalStore(
    subscribeAttackFakeoutInsert, getAttackFakeoutInsertState, getAttackFakeoutInsertState,
  );
  const stacked = inserts.length === 2 && inserts.every(({ line }) => line) && inserts[0].side === inserts[1].side;

  return (
    <>
      {inserts.map((insert, index) => insert.line && (
        <DialogueBubble key={insert.id} insert={insert} row={index === 0 ? "upper" : "lower"} stacked={stacked} phase={phase} />
      ))}
    </>
  );
}
