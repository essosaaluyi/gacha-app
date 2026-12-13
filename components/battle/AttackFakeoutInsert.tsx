"use client";

import { useLayoutEffect, useRef, useSyncExternalStore } from "react";
import Image from "next/image";
import {
  getAttackFakeoutInsertState,
  subscribeAttackFakeoutInsert,
  type AttackFakeoutInsertItem,
} from "@/lib/battle-pixi/state/attackFakeoutInsertStore";
import styles from "./AttackFakeoutInsert.module.css";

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
      <Image src={src} alt="" fill sizes="64px" unoptimized style={{ transform: `translate(${x}%, ${y}%) scale(${scale})` }} />
    </div>
  );
}

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(value, max));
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

    const getSlot = () => screen.querySelector<HTMLElement>(
      `.battle-spawn-actor-${side} .battle-spawn-character-slot:not(.battle-spawn-fx-probe)`,
    );
    const place = () => {
      const slot = getSlot();
      const field = screen.getBoundingClientRect();
      if (!field.width || !field.height) return;
      const bounds = slot?.getBoundingClientRect();
      const scaleX = screen.clientWidth / field.width;
      const scaleY = screen.clientHeight / field.height;
      const player = side === "player";
      const hasActor = bounds && bounds.width > 0 && bounds.height > 0;
      const center = hasActor
        ? (bounds.left + bounds.width * .5 - field.left) * scaleX
        : screen.clientWidth * (player ? .22 : .72);
      const head = hasActor
        ? (bounds.top + bounds.height * (player ? .12 : .13) - field.top) * scaleY
        : screen.clientHeight * (player ? .48 : .34);

      const margin = 24;
      const width = bubble.offsetWidth;
      const height = bubble.offsetHeight;
      const positionX = clamp(center - width * (player ? .5 : .23), margin, screen.clientWidth - width - margin);
      const positionY = clamp(head - height - 18, screen.clientHeight * .16, screen.clientHeight - height - 24);
      const top = stacked && row === "upper" ? Math.max(20, positionY - height - 14) : positionY;
      bubble.style.setProperty("--dialogue-x", `${positionX}px`);
      bubble.style.setProperty("--dialogue-y", `${top}px`);
      bubble.style.setProperty("--dialogue-tail", `${clamp(center - positionX, 24, width - 24)}px`);
    };

    place();
    const observer = new ResizeObserver(place);
    observer.observe(screen);
    observer.observe(bubble);
    const slot = getSlot();
    if (slot) observer.observe(slot);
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
        {subject.iconImage && <Portrait src={subject.iconImage} />}
        <div className={styles.copy}>
          {subject.name && <div className={styles.name}>{subject.name}</div>}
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
