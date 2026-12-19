# HANDOFF: 1ターンの抽選を `resolveTurn` に集約する

作成: 2026-12-19（chat での調査をもとに作成）
担当: Claude Code
対象ブランチ: `main`（`C:\Users\essos\Desktop\gacha-app`）

---

## 0. 最初に読むもの

1. `AGENTS.md` と、`session-handoff.md` 冒頭の **Shared Claude / Codex restart** セクション（CLAUDE.md のルール通り）
2. この HANDOFF
3. 必要になった時だけ、下の「対象ファイル」に挙げたファイルを読む。コードベース全体は読まない

守るルール（CLAUDE.md から再掲）:
- dev サーバーはユーザーが :3000 で起動している。2つ目は絶対に起動しない
- `lib/game-config/generated.ts` は手で編集しない
- 画像・動画・音声フォルダは開かない
- 作業後は `session-handoff.md` の該当セクションを更新する

---

## 1. 目的

スマスロ実機の「メイン基板（結果決定）／サブ基板（演出）」の分離にならい、
**1ターンで起きることをすべて、描画より前に1つの関数で決める**ようにする。

```
押下 → resolveTurn(snapshot, rng) → TurnOutcome（結果だけ。演出を含まない）
                                      ↓
                     BattlePixiStage は TurnOutcome を読んで描くだけ
```

### この作業で得たいもの
- 演出を直しても、勝率や獲得ポイントが変わらない状態にする
- シード付き乱数で、同じターンを再現できるようにする（バグ再現・シミュレーション用）
- 本番の抽選関数から開発用の上書き処理を外す

### やらないこと（別の HANDOFF で扱う）
- 抽選をサーバー側に移すこと（ポイントとガチャの書き込みの安全化も含む）
- `BattlePixiStage.tsx`（5,301行）を分割・整理すること。今回は抽選の呼び出しを置き換えるだけ
- 演出の見た目、タイミング、確率の数値を変えること。**画面上の変化はゼロが合格条件**

---

## 2. 現状の調査結果

### 2-1. 抽選が置かれている場所

「結果」は勝敗・ダメージ・ポイント・モード移行に影響する抽選、「演出」は見た目だけが変わる抽選。

| 抽選 | 場所 | 種類 | 備考 |
| --- | --- | --- | --- |
| 役（`drawBattleResult`） | `core/resultLottery.ts`、呼び出しは `BattlePixiStage.tsx:1964` | 結果 | 中に開発用の URL 上書きが混ざっている |
| BAR CHANCE 成否 | `core/resultLottery.ts` `rollMainBarChance` | 結果 | |
| スーパーBAR時のフリーズ・ボーナス種別 | `core/resultLottery.ts` `createBarChanceResult` | 結果 | `freeze` と `bonusType` |
| `freezeDelayMs` | 同上 | 演出 | 結果オブジェクトに同居している |
| BAR の色（blue/green/red） | 同上 `pickBarTone` | 演出 | 結果ごとの出現率の表になっている（良い設計） |
| カード並び | 同上 `shuffleCards` / `generateTargetSlot` | 結果 | `sort(() => Math.random()-0.5)` は偏る（バグ） |
| 攻撃成否 `rollAttackAttempt` | `BattlePixiStage.tsx:2164, 2167, 2267, 2282, 2349, 2363, 2369` | **結果** | **描画ファイルの中で、分岐ごとに抽選している** |
| 敵の必殺技 `rollEnemyFatal` | `BattlePixiStage.tsx:2253` | **結果** | **描画ファイルの中にある** |
| チャンスでのポイント獲得 `rollChancePointsGain` | `BattlePixiStage.tsx:2025`（定義は `state/chancePointsRevealStore.ts`） | **結果** | ポイントが動く |
| ボーナス種別 `rollBonusType` | `stage/handleBonusDraw.ts:113` | 結果 | |
| ボーナス中の BAR リセット `rollBarResetEvent` | `stage/handleBonusDraw.ts:242` | 結果 | |
| 宝箱が開くか | `stage/handleBonusDraw.ts:300` | **結果** | **ポイントが動く抽選が stage にある** |
| 宝箱の色 `rollChestTone` | `stage/handleBonusDraw.ts:82` | 演出 | |
| チャンスアップの予告音（60%） | `BattlePixiStage.tsx:2021` | 演出 | |
| 撃破時の振動予告（25%） | `BattlePixiStage.tsx:2476` | 演出 | |
| フェイク演出の種類 `rollFakeoutPresentation` | `core/fakeoutPresentationLottery.ts`、`BattlePixiStage.tsx:2089` | 演出 | core に置かれている |
| ミス時のフェイク `rollMissFake` ほか | `state/missFakeStore.ts`、`BattlePixiStage.tsx:2442-2459` | 演出 | すでに `random` を引数で受け取れる（良い） |
| フェイク挿入の色・セリフ | `state/attackFakeoutInsertStore.ts:246, 279` | 演出 | |
| パーティクル・ジッター | `BattlePixiStage.tsx:2677, 2967-2975, 3257-3315, 3446-3453` | 見た目のみ | **今回は触らない** |

### 2-2. 共通の問題
- すべて `Math.random` を直接呼んでいる。同じ結果を再現できない
- 重み抽選の関数が4か所に別々に書かれていて、境界判定が `rand <= 0` と `roll < 0` で揃っていない。`<= 0` の方は乱数がちょうど0の時に重み0の項目を返しうる
- `enemyFatalRoll.ts` に「UI/reveal/restore から再度呼んではいけない」と書かれている。結果を1回だけ決めて保存する仕組みがないため、注意書きで防いでいる状態

---

## 3. 目標の設計

### 3-1. 新規ファイル

**`lib/battle-pixi/core/rng.ts`**
```ts
export type Rng = () => number; // [0, 1)

/** シード付き乱数。同じシードなら同じ並び。 */
export function createRng(seed: number): Rng { /* mulberry32 */ }

/** 既定値。本番の挙動は今と同じ（Math.random） */
export const defaultRng: Rng = Math.random;

/** 共通の重み抽選。境界は `r < acc` に統一。重み0の項目は絶対に選ばない */
export function pickWeighted<T extends { weight: number }>(items: readonly T[], rng: Rng): T;

/** Fisher–Yates。今の sort(random-0.5) を置き換える */
export function shuffle<T>(items: readonly T[], rng: Rng): T[];

/** 確率 p で true */
export function chance(p: number, rng: Rng): boolean;
```

**`lib/battle-pixi/core/turnResolver.ts`**
```ts
/** 抽選時点の状態のスナップショット。抽選は store を直接読まず、これだけを見る */
export type TurnSnapshot = {
  fatalModeActive: boolean;
  enemyAttackModeActive: boolean;
  enemyAttackCounter: number;
  protectedOutcome: boolean;
  barOdds?: { successChance: number; fakeChance: number };
  player: { rarity?: string; name?: string; winRate: number };
  // 実装時に BattlePixiStage の分岐を読んで、必要な項目だけを足す
};

/** 1ターンの結果。演出の情報は入れない */
export type TurnOutcome = {
  battle: BattleResult;              // 役・カード・targetSlot・barChance
  evaluation: EvaluatedBattleResult; // 確率の評価
  attack: { attempted: boolean; landed: boolean; rate: number; source: "card" | "chance" | "emptySlot" | null };
  enemyFatal: { attack: boolean; tease: boolean } | null;
  chancePointsWon: number;
  // 実装時に、今 stage 側で抽選している「結果」を全部ここへ足す
};

export function resolveTurn(snapshot: TurnSnapshot, rng: Rng = defaultRng): TurnOutcome;
```

ボーナス中も同じ形にする: `resolveBonusTurn(snapshot, rng)` を作り、`rollBonusType`・`rollBarResetEvent`・宝箱が開くか・報酬ポイントを返す。

### 3-2. 開発用の上書き
`drawBattleResult` の中の URL パラメータ処理（`defense-shield`、`reply-frame`、`triple-chance`、`attack-target`、`bar-chance`）と `devFirstDrawChanceOnTarget`・`devAttackOnTargetRate` を、`core/devOverrides.ts` の `applyDevOverrides(outcome, rng)` に移す。
`resolveTurn` の呼び出し側（stage）で、本番ビルドでない時だけかける。core の抽選関数は `window` や `process.env` を読まない状態にする。

---

## 4. 作業手順

手順ごとにコミットできる大きさにしてある。**各手順の終わりで、画面の挙動が変わっていないことを確認してから次へ進む。**

### 手順 0: 基準値を取っておく
- 変更前に、ブラウザのコンソールで `__sampleBattleOdds(200000)` を実行し、結果を `outputs/odds-baseline-2026-12.json` に保存する
- 新しい開発用ヘルパー `window.__simulateTurns(n, seed)` を手順4で作り、変更後の値と比べる

### 手順 1: `rng.ts` を作り、重み抽選を1つにまとめる
- `pickWeighted` / `weightedPick` / `pickWeightedTone` / `rollChestTone` の中身を、共通の `pickWeighted(items, rng)` に置き換える
- `shuffleCards` を `shuffle(items, rng)`（Fisher–Yates）に置き換える
- 既定値は `defaultRng`（= `Math.random`）にして、本番の挙動を変えない

### 手順 2: core の抽選関数すべてに `rng` 引数を足す
- 対象は `resultLottery.ts`、`bonusTypeLottery.ts`、`barResetLottery.ts`、`enemyFatalRoll.ts`、`attackAttemptSystem.ts`、`fakeoutPresentationLottery.ts`、`chancePointsRevealStore.ts` の `rollChancePointsGain`
- 引数の既定値は `defaultRng`。呼び出し側はまだ変えない

### 手順 3: 開発用の上書きを `devOverrides.ts` へ移す
- 3-2 の通り。上書きを使う URL（例: `?triple-chance=true`）が変更前と同じように効くことを確認する

### 手順 4: `resolveTurn` を作り、通常バトルの stage を置き換える
1. `BattlePixiStage.tsx:1940-2400` 付近を読み、「結果」の抽選（2-1 の表で太字のもの）がどの分岐で何回呼ばれているかを書き出す
2. その全部を `resolveTurn` の中へ移す。**分岐の条件と、分岐ごとの抽選回数・確率は今と完全に同じにする**
3. stage 側は `const outcome = resolveTurn(snapshot)` を1か所で呼び、各分岐では `outcome.*` を読むだけにする
4. `TurnOutcome` をセッション保存（`state/battleSessionSync.ts`）に含め、復元時に抽選し直さないようにする。これで `enemyFatalRoll.ts` の「再度呼んではいけない」という注意書きが不要になる
5. `window.__simulateTurns(n, seed)` を開発時のみ追加する。`resolveTurn` を n 回呼び、役・攻撃成功・必殺技・ポイントの分布を返す

### 手順 5: ボーナスも同じ形にする
- `handleBonusDraw.ts` の `rollBonusType`・`rollBarResetEvent`・宝箱が開くか（300行目）・報酬を `resolveBonusTurn` へ移す
- `handleNestedBonusDraw.ts` も同じ方針で確認する

### 手順 6: 演出の抽選は印を付けるだけ
- 2-1 の表で「演出」とした抽選は、今回は場所を動かさない
- 各関数が `rng` 引数を受け取れるようにし、`// PRESENTATION ROLL` というコメントを付ける
- 次の段階（Director 層）で、これらを「結果ごとの出現率の表」にまとめる。`pickBarTone` と `getTone` はすでにその形になっている

---

## 5. 合格条件

- [ ] `npm run build` と `npm run lint` が通る
- [ ] :3000 で通常バトル・ボーナス・BAR CHANCE・必殺技・宝箱を一通り遊び、見た目と流れが変更前と同じ
- [ ] `__simulateTurns(200000, 1)` の役の割合が、手順0の基準値と±0.3ポイント以内で一致する
- [ ] 同じシードで2回 `__simulateTurns` を実行すると、完全に同じ結果になる
- [ ] `lib/battle-pixi/core/` の中に `Math.random` の直接呼び出しが残っていない（`rng.ts` の `defaultRng` を除く）
- [ ] `BattlePixiStage.tsx` に残る `Math.random` は、パーティクルとジッター（見た目だけのもの）に限られる
- [ ] `lib/battle-pixi/core/` の中に `window`・`process.env`・`URLSearchParams` の参照がない
- [ ] セッションを復元しても、そのターンの結果が変わらない

---

## 6. 判断に迷ったら

- 分岐の意味が読み取れない、または今の挙動がバグに見えて直したくなった場合: **直さずに今の挙動を保ち**、`session-handoff.md` に「要確認」として書き残す。確率や挙動の変更はオーナーが決める
- 新しいパッケージ（テストフレームワークなど）が必要になった場合: 入れる前にオーナーに確認する

---

## 7. 作業後

`session-handoff.md` の Shared Claude / Codex restart セクションに、次を追記する:
変更したファイル、決めたこと、確認したこと・できなかったこと、残りの作業、次の担当。

---

## 8. 実施記録と手順4への申し送り（2026-12-19 Claude 追記）

### 手順0〜3の結果（ブランチ `claude/sharp-johnson-hmran0`）
- 手順0：ブラウザの代わりに `tools/odds-baseline.mjs` で基準値を取得（`__sampleBattleOdds` と同じ抽選＋BAR CHANCE込みの実ドロー＋各記号の位置）。`outputs/` は Git 管理外でクラウド環境では消えるため、`tools/baselines/odds-baseline-2026-12.json` に置いた（200,000回、seed 1）。
- `--seed` を付けると Math.random をシード付きに差し替えてから読み込むので、変更前後を「1回ずつ同じか」で比べられる。手順1a・2・3はすべて変更前と完全一致。
- 手順1b（Fisher–Yates）だけは並びが変わる。ターゲット枠は独立に一様に引かれるので、記号がターゲットに乗る確率は数学的に不変。2,000,000回×3シードで役の割合の差は最大0.05pt、Attackがターゲットに乗る率は新旧とも39.1〜39.6%（ノイズの範囲）。

### 手順4の前に分かったこと（HANDOFF本文とのずれ）
- 行番号は古い。`BattlePixiStage.tsx` は現在4,852行。結果の抽選は 1844〜2325 行の `startNewDraw` 内にある。
- 宝箱（`handleBonusDraw.ts:300`、`rollChestTone`）は現在のコードに存在しない。`devFirstDrawChanceOnTarget` も存在しない。
- **表にない「結果」の抽選**：防御シールドの色 `awardDefenseShield`（色で生存率20/40/80/100%が決まる）と生存判定 `consumeDefenseShieldForFatal`（`state/defenseShieldStore.ts`、どちらも URL 上書きあり）。`evaluateCommittedEnemyWindow`（1636行）から呼ばれる。`resolveTurn` に含めるべき。
- 他にも `state/` に `Math.random` が残る：`playerWinRateStore`（勝率の幅、結果）、`cabinetSignalStore`・`bonusPresentationStore`・`magicCircleStore`・`chanceIconOverlayStore`（演出と思われる）。手順6で分類する。
- `startNewDraw` は抽選とストア更新（`startEnemyAttackMode`・`consumeFakeoutTurn`・`overrideFakeoutToSuccess`・`startFatalMode`・`consumeFatalModeTurn` など）が交互に並び、後の分岐が前の更新結果を読む。`resolveTurn` は「スナップショット→結果＋適用すべき状態遷移」を返す形（reducer に近い形）にしないと、分岐を完全に同じにできない。
- 結果の抽選の現在の位置（呼び出し順）：役 1846 → チャンスポイント 1909 → フェイク中の上書き攻撃 2057/2060 → 敵の必殺技 2131 → シールド（`evaluateCommittedEnemyWindow` 内）→ 必殺モード中の攻撃 2145/2160 → 通常の攻撃 2219/2233/2239。演出の抽選（予告音60% 1905、フェイク演出 1971、振動25% 2305 など）がこの間に挟まっている。
- 必殺技の結果は、すでに `commitFatalPlan` → `saveBattleSession` で保存されている。`TurnOutcome` の保存はこの仕組みに乗せられる。
