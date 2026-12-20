"use client";

// DEV ONLY — lets the owner trigger the defense challenge cut on a phone,
// where there is no console. Shown only with ?dctest=1 on the battle page and
// never in production. Tap a button, then pull the lever: 3 build-up games
// with the fake pre-signals, then the challenge (owner 2026-12-15). The second row picks the
// ally's weapon for the payoff (spear / bow / random, owner 2026-12-16), the third the enemy's wall
// (stone / glass / shield / random, owner 2026-12-17/18).

import { useEffect, useState } from "react";
import { devPinDefenseWall, devStartDefenseCycle } from "@/lib/battle-pixi/state/defenseChallengeStore";
import {
  devPinAllySummonKind,
  type AllySummonKind,
  type DefenseWallKind,
} from "@/lib/battle-pixi/state/allySummonStore";

const BUTTONS = [
  { label: "突破", success: true },
  { label: "防がれる", success: false },
  { label: "ランダム", success: null },
] as const;
const WEAPONS: { label: string; kind: AllySummonKind | null }[] = [
  { label: "槍", kind: "spear" },
  { label: "弓", kind: "bow" },
  { label: "ランダム", kind: null },
];
const WEAPON_NAME: Record<AllySummonKind, string> = { spear: "槍", bow: "弓" };
const WALLS: { label: string; wall: DefenseWallKind | null }[] = [
  { label: "石", wall: "stone" },
  { label: "ガラス", wall: "glass" },
  { label: "盾", wall: "shield" },
  { label: "ランダム", wall: null },
];
const WALL_NAME: Record<DefenseWallKind, string> = { stone: "石の壁", glass: "ガラスの壁", shield: "盾" };

export default function DefenseChallengeDevPanel() {
  const [enabled, setEnabled] = useState(false);
  const [note, setNote] = useState("タップしてからレバー");
  const [weapon, setWeapon] = useState<AllySummonKind | null>(null);
  const [wall, setWall] = useState<DefenseWallKind | null>(null);

  useEffect(() => {
    if (process.env.NODE_ENV === "production") return;
    setEnabled(new URLSearchParams(window.location.search).has("dctest"));
  }, []);

  if (!enabled) return null;

  return (
    <div
      style={{
        position: "fixed",
        left: 8,
        top: 8,
        zIndex: 10001,
        display: "flex",
        flexWrap: "wrap",
        alignItems: "center",
        gap: 6,
        padding: "6px 8px",
        borderRadius: 8,
        background: "rgba(0,0,0,.72)",
        color: "#fff",
        font: "600 12px/1.2 system-ui, sans-serif",
        pointerEvents: "auto",
      }}
    >
      <span>防御カット</span>
      {BUTTONS.map((b) => (
        <button
          key={b.label}
          type="button"
          onClick={() => {
            const success = b.success ?? Math.random() < 0.5;
            devStartDefenseCycle(success);
            devPinAllySummonKind(weapon);
            devPinDefenseWall(wall);
            setNote(
              `前兆3ゲーム→${wall ? WALL_NAME[wall] : "壁"}→${weapon ? WEAPON_NAME[weapon] : "槍か弓"}（${success ? "突破" : "防がれる"}）`,
            );
          }}
          style={{
            padding: "6px 10px",
            borderRadius: 6,
            border: "1px solid #ffd36b",
            background: "#2a1402",
            color: "#ffe9a8",
            font: "inherit",
          }}
        >
          {b.label}
        </button>
      ))}
      <span style={{ flexBasis: "100%", height: 0 }} />
      <span>武器</span>
      {WEAPONS.map((w) => (
        <button
          key={w.label}
          type="button"
          aria-pressed={weapon === w.kind}
          onClick={() => {
            setWeapon(w.kind);
            devPinAllySummonKind(w.kind);
          }}
          style={{
            padding: "6px 10px",
            borderRadius: 6,
            border: "1px solid #9fd8ff",
            background: weapon === w.kind ? "#1d5d8a" : "#06223a",
            color: "#e6f6ff",
            font: "inherit",
          }}
        >
          {w.label}
        </button>
      ))}
      <span style={{ flexBasis: "100%", height: 0 }} />
      <span>壁</span>
      {WALLS.map((w) => (
        <button
          key={w.label}
          type="button"
          aria-pressed={wall === w.wall}
          onClick={() => {
            setWall(w.wall);
            devPinDefenseWall(w.wall);
          }}
          style={{
            padding: "6px 10px",
            borderRadius: 6,
            border: "1px solid #b9f3ff",
            background: wall === w.wall ? "#1f6f7a" : "#062a30",
            color: "#e6fdff",
            font: "inherit",
          }}
        >
          {w.label}
        </button>
      ))}
      <span style={{ opacity: 0.85 }}>{note}</span>
    </div>
  );
}
