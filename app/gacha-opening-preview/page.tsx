"use client";

// Watch the gacha opening without spending points or saving a pull.
// ?run=ur2 starts a pattern straight away.
import dynamic from "next/dynamic";
import { notFound } from "next/navigation";
import { useEffect, useState } from "react";
import { cards, type Card } from "@/lib/gacha/pullLogic";
import { filmFor, type OpeningPlan } from "@/lib/gacha/openingPlan";

const SealOpening = dynamic(() => import("@/components/gacha/SealOpening"), { ssr: false });

const pick = (...names: string[]) => names.map((name) => cards.find((card) => card.name === name)).filter((card): card is Card => Boolean(card));
const film = (name: string, freezeAt: number | null = null): OpeningPlan => ({ film: filmFor(`/videos/${name}.v2.mp4`), freezeAt });
const PATTERNS: Record<string, { label: string; cards: Card[]; plan: OpeningPlan }> = {
  standard: { label: "STANDARD：青 → 金", cards: pick("R1", "R2", "SR1", "R3", "R4"), plan: film("standard") },
  standard2: { label: "STANDARD 2：青 → 金 → 緑", cards: pick("SR1", "R2", "SR3", "R4", "SR4"), plan: film("standard2") },
  ssr: { label: "SSR：青 → 金 → 緑 → 赤", cards: pick("R2", "R4", "SR1", "R1", "SSR2"), plan: film("SSR") },
  ur1: { label: "UR 1：青 → 金 → 緑 → 赤 → 虹", cards: pick("R1", "SR2", "R3", "SR4", "UR1"), plan: film("gacha-reveal-UR1") },
  ur2: { label: "UR 2：ネガポジ → 割れて虹", cards: pick("SR3", "R1", "SSR1", "R2", "UR2"), plan: film("gacha-reveal-UR2") },
  freeze: { label: "フリーズ（途中で停止 → 虹）", cards: pick("SR3", "R1", "R2", "SSR1", "UR2"), plan: film("standard", 9.5) },
};

export default function GachaOpeningPreview() {
  const [run, setRun] = useState<{ key: string; id: number } | null>(null);
  useEffect(() => {
    const key = new URLSearchParams(window.location.search).get("run");
    if (!key || !PATTERNS[key]) return;
    const timer = window.setTimeout(() => setRun({ key, id: 1 }), 0);
    return () => window.clearTimeout(timer);
  }, []);
  if (process.env.NODE_ENV !== "development") notFound();

  const pattern = run ? PATTERNS[run.key] : null;
  return (
    <main className="min-h-screen bg-zinc-950 p-8 text-white">
      <h1 className="mb-2 text-xl font-bold">ガチャ演出の確認</h1>
      <p className="mb-6 text-sm text-zinc-400">ポイントは減りません。結果も保存されません。</p>
      <div className="grid max-w-md gap-3">
        {Object.entries(PATTERNS).map(([key, { label }]) => (
          <button key={key} type="button" className="rounded-lg border border-zinc-700 bg-zinc-900 px-4 py-3 text-left hover:bg-zinc-800" onClick={() => setRun((last) => ({ key, id: (last?.id ?? 0) + 1 }))}>{label}</button>
        ))}
      </div>
      {run && pattern && <SealOpening key={run.id} cards={pattern.cards} plan={pattern.plan} onOpened={() => {}} onComplete={() => setRun(null)} />}
    </main>
  );
}
