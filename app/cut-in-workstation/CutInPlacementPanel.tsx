"use client";

import { useId, useState } from "react";
import {
  placementFields, placementOrder, type CutInPortraitPlacement, type PlacementField,
} from "@/lib/battle-pixi/presentation/cutInPortraitPlacement";
import styles from "./workstation.module.css";

function PlacementControl({ field, value, onChange }: {
  field: PlacementField;
  value: number;
  onChange: (field: PlacementField, value: number) => void;
}) {
  const id = useId();
  const [text, setText] = useState<string | null>(null);
  const { label, unit, min, max } = placementFields[field];

  return (
    <div className={styles.placementField}>
      <div className={styles.placementValue}>
        <label htmlFor={id}>{label}</label>
        <input
          id={id}
          type="number"
          min={min}
          max={max}
          value={text ?? value}
          aria-describedby={id + "-unit"}
          onChange={(event) => {
            const { value: raw, valueAsNumber: next } = event.currentTarget;
            setText(raw);
            if (Number.isInteger(next) && next >= min && next <= max) onChange(field, next);
          }}
          onBlur={() => setText(null)}
          onKeyDown={(event) => {
            if (event.key === "Enter") event.currentTarget.blur();
          }}
        />
        <span id={id + "-unit"}>{unit}</span>
      </div>
      <input
        type="range"
        aria-label={label + "のスライダー"}
        min={min}
        max={max}
        value={value}
        onChange={(event) => {
          setText(null);
          onChange(field, event.currentTarget.valueAsNumber);
        }}
      />
    </div>
  );
}

export default function CutInPlacementPanel({ placement, dirty, canReset, message, onChange, onReset, onCommit }: {
  placement: CutInPortraitPlacement;
  dirty: boolean;
  canReset: boolean;
  message: string;
  onChange: (field: PlacementField, value: number) => void;
  onReset: () => void;
  onCommit: () => void;
}) {
  return (
    <fieldset className={styles.placement}>
      <legend>キャラクターの位置とサイズ</legend>
      <div className={styles.placementGrid}>
        {placementOrder.map((field) => (
          <PlacementControl key={field} field={field} value={placement[field]} onChange={onChange} />
        ))}
      </div>
      <div className={styles.placementActions}>
        <button type="button" onClick={onReset} disabled={!canReset}>初期配置に戻す</button>
        <button type="button" className={styles.commit} onClick={onCommit} disabled={!dirty}>コミット</button>
      </div>
      <p className={styles.status} role="status">
        {message || (dirty ? "未コミットの変更があります" : "コミットすると、このブラウザーのバトルに反映されます。")}
      </p>
    </fieldset>
  );
}
