"use client";

import { useState } from "react";
import { framingFields, framingOrder, type FighterSide, type FramingField, type PortraitFraming } from "./framing";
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

export default function FramingPanel({
  side,
  fighterKey,
  framing,
  dirty,
  canReset,
  message,
  onSide,
  onChange,
  onReset,
  onCommit,
}: {
  side: FighterSide;
  fighterKey: string;
  framing: PortraitFraming;
  dirty: boolean;
  canReset: boolean;
  message: string;
  onSide: (side: FighterSide) => void;
  onChange: (field: FramingField, value: number) => void;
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
        <div className={styles.framingInputs}>
          {framingOrder.map((field) => (
            <FramingControl key={`${fighterKey}:${field}`} field={field} value={framing[field]} onChange={onChange} />
          ))}
        </div>
        <div className={styles.framingActions}>
          <p role="status">{message}</p>
          <button type="button" onClick={onReset} disabled={!canReset}>初期配置に戻す</button>
          <button type="button" className={styles.commit} onClick={onCommit} disabled={!dirty}>コミット</button>
        </div>
      </div>
    </details>
  );
}
