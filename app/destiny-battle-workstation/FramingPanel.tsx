"use client";

import Image from "next/image";
import { useState } from "react";
import {
  framingFields, framingOrder, resolvePortraitBox, visiblePortraitRange,
  type FighterSide, type FramingField, type PortraitFraming,
} from "@/lib/destiny-title/framing";
import type { PreviewFighter } from "@/lib/destiny-title/roster";
import styles from "./workstation.module.css";

function FramingControl({
  field,
  value,
  onChange,
}: {
  field: FramingField;
  value: number;
  onChange: (field: FramingField, value: number) => void;
}) {
  const { label, unit, min, max } = framingFields[field];
  const [text, setText] = useState<string | null>(null);
  const id = `destiny-framing-${field}`;

  return (
    <div className={styles.framingControl}>
      <label htmlFor={id}>{label}</label>
      <input
        type="range"
        aria-label={`${label}のスライダー`}
        min={min}
        max={max}
        value={value}
        onChange={(event) => {
          setText(null);
          onChange(field, event.currentTarget.valueAsNumber);
        }}
      />
      <div className={styles.measurement}>
        <input
          id={id}
          type="number"
          min={min}
          max={max}
          value={text ?? value}
          aria-describedby={`${id}-unit`}
          onChange={(event) => {
            const input = event.currentTarget;
            setText(input.value);
            const next = input.valueAsNumber;
            if (Number.isInteger(next) && next >= min && next <= max) onChange(field, next);
          }}
          onBlur={(event) => {
            const next = event.currentTarget.valueAsNumber;
            if (Number.isFinite(next)) {
              const bounded = Math.min(max, Math.max(min, Math.round(next)));
              if (bounded !== value) onChange(field, bounded);
            }
            setText(null);
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") event.currentTarget.blur();
          }}
        />
        <span id={`${id}-unit`}>{unit}</span>
      </div>
    </div>
  );
}

function PortraitOverview({ fighter, side, framing }: {
  fighter: PreviewFighter;
  side: FighterSide;
  framing: PortraitFraming;
}) {
  const [, , width, height] = fighter.box;
  const range = visiblePortraitRange(resolvePortraitBox(fighter.box, side, framing), side);
  return (
    <figure className={styles.sourceFigure}>
      <div className={styles.sourceViewport}>
        <div className={styles.sourceArt} style={{ aspectRatio: `${width} / ${height}`, width: `min(100%, ${176 * width / height}px)` }}>
          <Image
            src={fighter.portrait}
            alt={`${fighter.name}の原画全体`}
            sizes="320px"
            unoptimized
            fill
          />
          {range && <div className={styles.sourceGuide} style={range} aria-hidden="true" />}
        </div>
      </div>
      <figcaption>原画全体<span>{range ? "青枠は画面に入る範囲" : "現在は画面外"}</span></figcaption>
    </figure>
  );
}

export default function FramingPanel({
  side,
  fighter,
  framing,
  dirty,
  canReset,
  message,
  onSide,
  onChange,
  onFit,
  onReset,
  onCommit,
}: {
  side: FighterSide;
  fighter: PreviewFighter;
  framing: PortraitFraming;
  dirty: boolean;
  canReset: boolean;
  message: string;
  onSide: (side: FighterSide) => void;
  onChange: (field: FramingField, value: number) => void;
  onFit: () => void;
  onReset: () => void;
  onCommit: () => void;
}) {
  return (
    <details className={styles.framing}>
      <summary>イラスト調整{dirty && <span className={styles.unsaved}>未保存</span>}</summary>
      <div className={styles.framingBody}>
        <div className={styles.framingSides} role="group" aria-label="調整する側">
          <button type="button" aria-pressed={side === "player"} onClick={() => onSide("player")}>味方・左</button>
          <button type="button" aria-pressed={side === "enemy"} onClick={() => onSide("enemy")}>敵・右</button>
        </div>
        <div className={styles.framingLayout}>
          <PortraitOverview fighter={fighter} side={side} framing={framing} />
          <div className={styles.framingEditor}>
            <div className={styles.framingInputs}>
              {framingOrder.map((field) => (
                <FramingControl key={`${side}:${fighter.id}:${field}`} field={field} value={framing[field]} onChange={onChange} />
              ))}
            </div>
            <div className={styles.framingActions}>
              <p role="status">{message}</p>
              <button type="button" onClick={onFit}>全体を収める</button>
              <button type="button" onClick={onReset} disabled={!canReset}>初期配置に戻す</button>
              <button type="button" className={styles.commit} onClick={onCommit} disabled={!dirty}>コミット</button>
            </div>
          </div>
        </div>
      </div>
    </details>
  );
}
