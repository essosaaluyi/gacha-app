# Destiny Wars ゲーム内の文字一覧

2026-12-03時点。現行のプレイヤー向け画面を、タイトルからガチャ、バトル、精算まで順に確認した。文言は画面に出る表記を記録し、ポイントや残り回数などは「額」「残数」で示した。見出しや演出文字は一つずつ、メニューや長文の案内は画面と用途ごとにまとめた。

**確定済みの数字**はチャンス1枚成立後の報酬 `+20`／`+30`／`+50`。金色の数字とプラス、カウントアップ、3拍のフラッシュ、効果音の約2.16秒で中央に着地する版を採用する。バトルではR・SR・SSR・URで共通。以降の制作で数字を併記する場合は、まずこの見た目と読みやすさを基準にする。 [制作ガイド](game-text-production-guide.md#chance-reward-amounts) · [数字の描画とタイミング](../components/battle/chanceGoldMotion.ts)

## 確定した文言

| 場面 | 正式表記 | 決定日 |
| --- | --- | --- |
| 味方フェイタルモードに入る瞬間の大タイトル | `DESTINY BATTLE` | 2026-12-03 |
| フェイタルの最終判定の大タイトル | `JUDGE` | 2026-12-03 |
| 通常ラウンド開始の大タイトル | `ROUND`＋番号（例 `ROUND 1`、`ROUND 2`） | 2026-12-03 |
| ラウンド開始の対戦相手表記 | `VS`＋敵名を省く | 2026-12-03 |
| Attack札が対象位置に止まったときのテロップ | `ATTACK!` を省く | 2026-12-03 |
| 敵を倒したときの大テロップ | `ENEMY DOWN!` を省く | 2026-12-03 |
| 味方敗北時の大見出し | `PLAYER DEFEATED` を画面から外す | 2026-12-03 |
| BAR CHANCEの狙い指示 | `AIM!!` | 2026-12-03 |
| 通常ボーナスに入るときの大タイトル | `DESTINY BONUS` | 2026-12-03 |
| スーパーボーナスに入るときの大タイトル | `DESTINY SUPER BONUS` | 2026-12-03 |
| スーパーMAXに入るときの大タイトル | `DESTINY SUPER BONUS MAX` | 2026-12-03 |
| ボーナスの最終ゲーム | `LAST` | 2026-12-03 |
| 報酬カードを選ぶ画面の見出し | `PICK A BONUS` | 2026-12-03 |

## 現行の演出文字

### タイトル・ガチャ

| 場所・タイミング | 表示する文字 | 表示方法・確認元 |
| --- | --- | --- |
| タイトルと画面共通ヘッダー | `DESTINY WARS` | ロゴ画像。 [タイトル画面](../app/page.tsx) · [共通ヘッダー](../components/TopBar.tsx) |
| タイトルとメニューのメインコピー | `A LITTLE LUCK. A NEW DESTINY.`／`Your next card. Your next adventure.`、`WELCOME TO DESTINY WARS`／`A new pack. Endless possibilities.` | 見出しと紹介文。 [タイトル](../app/page.tsx) · [メニュー](../app/menu/page.tsx) |
| ガチャの5枚パック選択 | `DESTINY LEGENDS`／`One pack. Five discoveries.`／`5 cards in every pack` | 画面見出し。パック本体には `DESTINY WARS`／`ISOLATED LEGENDS`／`VOLUME 1` が入る。 [パック選択](../components/gacha/PullSelection.tsx) · [パック画像](../public/images/pack-isolated-legends-v1-r01.png) |
| 開封待ち・ロード | `DESTINY LEGEND` の繰り返し、`LOADING…`、`PACK REVEAL`、`パックを開封中…`、`封を切る、その瞬間。`、`まもなくカードが現れます` | 待ちアニメーションと開封画面。 `LEGEND` と `LEGENDS` は現行で混在。 [ロード](../components/gacha/RevealLoading.tsx) · [開封](../components/gacha/PackReveal3D.tsx) |
| ガチャの抽選映像とフリーズ | `Skip Reveal` | 映像上に出す操作ラベル。現行の通常・SSR・UR・フリーズのサンプルコマで、専用の大きな題字は確認されなかった。 [再生画面](../components/gacha/RevealPlayer.tsx) · [映像選択](../lib/gacha/revealLogic.ts) |
| 開封後の1枚ずつの表示・全5枚の結果 | 枚数、`R`／`SR`／`SSR`／`UR`、カードID、`Pull Results`、`UP NEXT BATTLE` | 開封時の字幕と結果見出し。カードの絵柄に入る名前・レアリティはカード画像側。 [開封](../components/gacha/PackReveal3D.tsx) · [結果](../app/gacha/page.tsx) |

### バトル開始・通常バトル

| 場所・タイミング | 表示する文字 | 表示方法・確認元 |
| --- | --- | --- |
| バトル入場、音声を有効にする操作 | `BATTLE START`／`CLICK / TAP TO ENABLE SOUND` | 開始ボタン。 [開始画面](../components/battle/BattleScreen.tsx#L1308) |
| バトルのオープニング映像 | `DESTINY WARS` | 金色ロゴが映像に入っている。 [オープニングMP4](../public/videos/openings/battle-opening.v2.mp4) |
| 各ラウンドの登場 | `ROUND`＋番号。延長時は `EXTRA` も表示。 | 敵のビジュアルとラウンド題字で構成する。 [ラウンドタイトル](../components/battle/slotfx/SlotRoundTitle.tsx) · [ラウンド挿入](../components/battle/RoundInsert.tsx) |
| 手札選択・召喚とカード詳細 | `YOUR HAND`、手札枚数と味方名、`PLAYER CARD`、ドラッグ先と召喚確認、`W RATE`・能力・期待報酬 | 画面上の操作・情報表示。 [召喚](../components/battle/BattleSummonPanel.tsx) · [召喚ドック](../components/battle/cabinet/CabinetPlayerDock.tsx) · [カード詳細](../components/battle/CardOverviewDialog.tsx) |
| 3枚の役札 | `ATTACK`／`DEFENSE`／`REPLY`／`COIN`／`BAR`／`CHANCE`／`EMPTY` | カード面に入っている。BARには中央の題字もある。 [役札の画像参照](../lib/battle-pixi/presentation/battleSymbolImages.ts) |
| リーチ | `REACH` | 2枚がそろいテンパイした場合の帯。COIN・BAR・DEFENSE・REPLYで配色が変わる。 [リーチ表示](../components/battle/ReelComboOverlay.tsx) |
| チャンス予告 | `CHANCE` | 札の上に出るロゴ画像。 [チャンスロゴ](../public/images/chanceicon.webp) · [表示](../components/battle/ChanceIconOverlay.tsx) |
| チャンス1枚のポイント当選、次のDRAWで公開 | `+20`／`+30`／`+50` | 採用確定。前回の試写と同じ共通描画。 [報酬表示](../components/battle/ChancePointsRevealView.tsx) |
| 攻撃の前兆カットイン | 話者名・IDと英文セリフ | 味方・敵の枠に表示。コード上は味方15体・敵13体に3文ずつ。セリフ原文は一元管理されている。 [台詞の定義](../lib/battle-pixi/state/attackFakeoutInsertStore.ts#L60) · [表示](../components/battle/AttackFakeoutInsert.tsx) |
| 通常バトルの競り合いで味方側が勝つ | 現行 `PLAYER’S ATTACK`。文言確認は保留。 | 競り合いシーンの採否が決まった時点で、題字の要否を確認する。 [競り合いの勝者表示](../components/battle/AttackLandRevealOverlay.tsx#L265) · [題字](../components/battle/AttackLandCallout.tsx) |
| ポイント計上 | `+額 P`、ボーナス中の `BONUS`・累計・加算値 | 上部の合計へ向かう加算表示。 [ポイント表示](../components/battle/BattlePoints.tsx) · [加算演出](../components/battle/PointGainFx.tsx) |

### フェイタル・判定・敗北

| 場所・タイミング | 表示する文字 | 表示方法・確認元 |
| --- | --- | --- |
| 敵の危険域と攻撃予告 | 敵頭上の `DANGER`・`FATAL`＋残りG、警告テープの `DANGER`、`ENEMY'S ATTACK`＋敵名 | 常時メーターと警告カットインで別表示。 [敵カウンター](../components/battle/EnemyAttackCounter.tsx#L65) · [警告カットイン](../components/battle/EnemyFatalTease.tsx) |
| フェイタル攻撃の仮カット | `PLAYER`／`ENEMY`、`ATTACK`＋攻撃側の名前 | 攻撃フェーズの仮表示。 [攻撃カット](../components/battle/FatalAttackPlaceholder.tsx) |
| 味方フェイタルモード突入 | 現行 `DESTINY WARS` ／ 確定 `DESTINY BATTLE` | 味方が競り合いに勝った後、フェイタルのDRAWで題字入りの連番を再生。正式表記は映像差し替え時に反映する。 [登場連番の再生](../components/battle/PlayerFatalModeOpeningInsertTest.tsx) · [現行の表示コマ](../public/videos/fatalmode-insert/0024.png) |
| 味方フェイタルモード中 | `WIN FOR A BONUS!?` | 上下を走る帯。 [帯の初期設定](../components/battle/fatalfx/fatalFxSettings.ts#L167) |
| フェイタル中の封印札 | `封`／`勝`／`－` | 画面下の札。現行の試験機能で有効。 [封印札](../components/battle/slotfx/SlotSeals.tsx) · [設定](../components/battle/slotfx/slotFxStore.ts) |
| フェイタルの最終判定と操作待ち | 判定題字は現行 `DESTINY JUDGE` ／ 確定 `JUDGE`。操作待ちの現行表示は `DRAW!!!`。 | 操作指示の文言確認は保留。判定後の演出が決まった時点で、操作指示の要否と出し方を確認する。 [現行の判定画面](../components/battle/slotfx/SlotJudge.tsx) |
| 敵撃破 | 筐体のログに `Enemy Defeated!` | 撃破をログに記録し、次のDRAWで始まるボーナスを準備する。 [撃破処理](../lib/battle-pixi/stage/handleBattleEnemyDefeated.ts) |
| 手札切れ | `Game Over`／`No cards remaining` | 結果ページへ移る前に表示。見出しの `Game Over` は当面使用し、画面を見直す段階で再確認する（2026-12-03）。 [手札切れの画面](../components/battle/BattleHUD.tsx#L68) |

### BAR CHANCE・ボーナス・精算

| 場所・タイミング | 表示する文字 | 表示方法・確認元 |
| --- | --- | --- |
| BAR CHANCEの狙い指示 | `AIM!!`＋`BAR CHANCE` の帯、成功時に `BAR` の札絵 | 現行は英語。 `BARを狙え` はディレクション上の意味。 [狙い指示](../components/battle/slotfx/SlotBarChance.tsx) · [成功画面](../components/battle/BarChanceOverlay.tsx) |
| ボーナス開幕帯 | `BONUS OPENING` | 開幕DRAW中の文字。 [開幕条件](../lib/battle-pixi/stage/handleBonusDraw.ts#L153) |
| ボーナス格のタイトル | `DESTINY BONUS`／`SUPER`／`DESTINY SUPER BONUS`／`DESTINY SUPER BONUS MAX` | 通常・スーパー・MAXの各オープニングに焼き込み。 [オープニング映像の参照](../lib/battle-pixi/state/bonusPresentationStore.ts#L90) |
| ボーナス中の残り回数・最終ゲーム | 残数／総数、`LAST`、`MAIN`／`NESTED`＋残数／総数 | ボーナス帯の可変表示。 [通常・スーパー](../lib/battle-pixi/stage/handleBonusDraw.ts#L201) · [MAXの進行](../lib/battle-pixi/stage/handleNestedBonusDraw.ts) · [表示帯](../components/battle/BonusOverlay.tsx#L266) |
| 宝箱の報酬・BARでの回数リセット | `20`／`30`／`50`／`100`／`200`／`300`、`RESET` | 宝箱映像に焼き込み。チャンス1枚の金色数字とは別の素材。 [宝箱映像](../public/videos/bonus-reveals) |
| ボーナス終了・収集への移行 | `Total Bonus Points`／`Collection ready`／`Continue`、合計と `P` | 結果プレート。 [結果表示](../components/battle/BonusOverlay.tsx#L278) |
| 収集ゲームの開始と進行 | `BONUS COLLECTION MODE`、`PICK A BONUS`／`EXTRA PICK A BONUS`、`BANKED POINTS`、`PICKS`、残り `CARDS`、`MAX PAYOUT`、`TABLE WIN ODDS`、`WIN BOXES`、倍率、`Choose a card`／`Table redealt` | 収集画面のヘッダー・盤面と操作案内。 [収集画面](../components/battle/CollectionPhaseOverlay.tsx#L338) |
| 収集の札をめくる | `PICK`、`DESTINY WARS`、`+額`／`x2 NEXT`／`x2 BANKED`／`+回数 PICK`／`COLLECT`／`EMPTY` | 表裏の文字。操作結果は `x2 NEXT REWARD ARMED`、`BANKED POINTS DOUBLED`、`EXTRA PICK`、`BONUS COLLECTED`、`NO REWARD` など。 [札の文言](../components/battle/CollectionPhaseOverlay.tsx#L50) |
| 上限とラウンド収支の確定 | `MAX PAYOUT`／`額 P SECURED`、`ROUND COMPLETE`／`TOTAL POINTS EARNED`、通常画面へ戻る時の `BONUS BANKED` | 上限到達、終了、ポイントの引き渡しでそれぞれ出る。 [収集結果](../components/battle/CollectionPhaseOverlay.tsx#L492) · [引き渡し](../components/battle/CollectionPointsHandoff.tsx) |
| バトルの終了レポート | `Battle Result`、`Enemies Defeated`／`Games Played`／`Points Earned`／`Cards Drawn`、終了理由・到達ラウンド | 途中終了と手札切れで共有。 [結果ページ](../app/battle-result/page.tsx) |

## 常時表示・操作・案内の文字

| 場所 | 主な文字・項目 | 確認元 |
| --- | --- | --- |
| 筐体・操作 | `DESTINY WARS`、`DRAW`、`AUTO`、`DATA COUNTER`、`QUIT GAME`、`End this battle?` と終了内容、オープニングのスキップ | [筐体と終了確認](../components/battle/BattleScreen.tsx) · [DRAWのCSS](../app/globals.css#L6598) |
| バトルの計器・データ・ログ | `BET`、`PAYOUT`、`Total`、`Battle`、`G`、`Now`、`EXTRA`、`BB`、`BONUS RATE`、`DIFF PTS (EST.)`、`TOTAL GAMES`、カード名・状態・結果のログ | [賭けと払い出し](../components/battle/BattleBetPayout.tsx) · [上部計器](../components/battle/BattleScreen.tsx#L901) · [データカウンター](../components/battle/StatsGraphPanel.tsx) · [ログ](../components/battle/BattleLog.tsx) |
| タイトル・メニュー共通 | `Play now`／`Continue battle`、`How to play`、`NEWS`、開発中の案内、各画面へのナビ、ポイント、ゲスト案内、ログイン・ログアウト、ギフトと受取確認 | [タイトル](../app/page.tsx) · [メニュー](../app/menu/page.tsx) · [ヘッダー](../components/TopBar.tsx) · [ギフト](../components/GiftBoxOverlay.tsx) |
| ガチャ・確率・購入確認 | パック価格、`Open a pack`、`Offering Rates`、レアリティ・カード名・確率、`Confirm Pull`、必要ポイント、購入条件、セーブ成功・失敗、開封操作とスキップ、カード拡大 | [選択と価格](../components/gacha/PullSelection.tsx) · [確率](../components/gacha/OfferingRates.tsx) · [確認と状態](../app/gacha/page.tsx) |
| 手札編成・コレクション・履歴 | `Your battle hand`、`Battle Hand`、デッキ未取得、`Card Archive`、レアリティ・保有数・検索・売却と入金、`Pull History`、日時と取得カード | [編成](../app/battle-order/page.tsx) · [所持カードと売却](../app/inventory/page.tsx) · [履歴](../app/history/page.tsx) |
| ショップ・アカウント | ショップと利用状況、商品名・内容・価格・引換確認、ログイン見出し・モード選択・入力・エラー | [ショップ](../app/shop/page.tsx) · [ログイン](../app/login/page.tsx) |
| 遊び方・ルール・規約 | `How To Play`、`Rules / Odds / Point Rules`、`Support / Contact`、サポート・FAQ・問い合わせ、利用規約、プライバシー、Cookieと設定 | [遊び方](../app/how-to-play/page.tsx) · [ルール](../app/rules/page.tsx) · [サポート](../app/support/page.tsx) · [共通フッター](../components/trust/LegalFooter.tsx) |

## 仕様・試作にある今後の表示

| 状態 | 場面 | 想定される文字 | 確認元 |
| --- | --- | --- | --- |
| 最新試作・採用待ち | 味方と敵の対決画面 | 青銀の `DESTINY BATTLE`、中央 `VS`、両陣営の名前。名前はカードによって差し替える。 | [v8引き継ぎ](../session-handoff.md) · [対決の演出仕様](fatal-mode-cutlist-reference.md) |
| 素材試作・組み込み待ち | 対決のDRAW 1、敵の名乗り | 敵名ロゴ、二つ名、決めの一言、宿敵の記録。敵1には仮の名前・二つ名素材があり、表示文言はオーナー確認待ち。 | [敵タイトル制作依頼](codex-request-fatal-assets.md) · [敵1仮字素材](../public/images/battle-assets/fatal) |
| 演出設計 | 対決の攻防・最終決着・成功後 | 判定、勝利のロゴ、報酬・報酬UPなどの短文。最終判定後の競り合い案と操作指示は、場面構成の決定後に確認する。 | [フェイタルの構成案](fatal-mode-cutlist-reference.md) |
| 現行文言の確定待ち | 前兆カットインのキャラ別セリフ | 実装は84文。敵1のEliasの3文は原文を保持。ほかはキャラシートとの照合と採用確認を行う。 | [セリフ仕様](../PROJECT_BIBLE.md#attack-fakeout-inserts) · [現行文言](../lib/battle-pixi/state/attackFakeoutInsertStore.ts#L60) |
| 仕様検討 | 召喚前の勝率・報酬の選択 | 選んだカードと相手に応じた勝率・勝利報酬や保証の説明。確率と表示文言は設計待ち。 | [企画の検討記録](../PROJECT_BIBLE.md#current-development-priorities) |
| 能力案の資料 | キャラ固有能力の発動と状態 | 例は敵カウンター上の `HOLD` と残りターン、回避結果の `DODGE`／`MISS`、補正値や発動済み表示。能力が採用された時に発火と文言を確認する。 | [固有能力の資料](../design-source/battle-presentation/CHARACTER_ABILITY_NOTES_RECOVERED.md#ability-matrix) |
| 先行デザイン | 筐体の文字・看板 | `DESTINY WARS` の立体文字、`AUTO / OFF / ON` の彫り込み、`DATA COUNTER` の発光文字。現行のボタン見出しと対応。 | [筐体仕様](cabinet-spec.md) |
| 参考案・採用未定 | 大きな節目の告知・補助帯 | ポイント節目、連勝・連続、残りGとTOTALをまとめる帯、ROUND／TOTALの結果札、応援・前兆テロップ。過去資料の「1000 OVER」「3連続」は例。 | [演出の検討記録](../session-handoff.md) |

### 現行の表示とは区別して追う項目

- `RESULT +額 GET` の大テロップはオーナー判断でゲーム側の機能をオフにしている。通常のポイント加算表示と今回確定したチャンス報酬はそれぞれ現行。 [フラグ](../components/battle/slotfx/slotFxStore.ts#L8)
- `REVERSAL!` は逆転の旧演出。コンポーネントは残るが現行設定はオフ。 [逆転の設定](../lib/game-config/patchConfig.ts#L185) · [題字](../components/battle/ResurrectionOverlay.tsx)
- `RESET CHANCE` の単独オーバーレイと、魔法陣の `CHANCE` はコンポーネントが残っている。現行バトルの組み付けには参照がなく、宝箱の `RESET`、出目上の `CHANCE` ロゴとは別。 [参照元のバトル画面](../components/battle/BattleScreen.tsx) · [RESET CHANCE](../components/battle/BarResetOverlay.tsx) · [魔法陣](../components/battle/MagicCircleOverlay.tsx)
- `CUT IN` は現在のカード画像を使う割り込みの補助ラベル。役札の説明用カットイン、`BAR ALIGN`、`ATTACK RESULT`、章タイトル `DAYTIME FIELD`／`PLAYER FATAL`／`ENEMY FATAL` は旧案・残存定義。 [カットイン定義](../lib/battle-pixi/presentation/cutInRules.ts) · [描画](../components/battle/BattleInterruptCutIn.tsx#L63)
- 管理画面と制作・検証用の `*-preview`、`*-workstation`、`*-lab`、`/battle-sim`、エフェクトテストの操作ラベルは管理用として扱う。現行の `/battle` と同じ文字は本表の該当箇所を参照する。

## 次に確定する順番の案

1. **バトルの大文字。** フェイタル突入は `DESTINY BATTLE`、最終判定は `JUDGE`、通常ラウンド開始は `ROUND`＋番号に確定。競り合いに関わる `PLAYER’S ATTACK` と判定後の操作指示は、場面構成が決まるまで保留。 `ENEMY DOWN!` と `PLAYER DEFEATED` は画面から削除済み。手札切れの `Game Over` は当面使用する。
2. **報酬とモードの題字。** `AIM!!`、3段階のボーナス突入タイトル、`LAST`、`PICK A BONUS` は現行表記で確定。次は `EXTRA PICK A BONUS`、上限到達時の `MAX PAYOUT`、終了時の `ROUND COMPLETE` を確認する。
3. **差し替わる文字。** 敵名・二つ名・宿敵の記録、キャラ別セリフ、手札と実用ラベル。ロゴ用の字と、名前・回数・説明など頻繁に更新する文字の扱いを決める。

この一覧はソースの発火条件・表示先と、主なロゴ画像およびガチャ・バトル突入・ボーナス映像のサンプルコマを照合して作成した。稀な分岐の全実機再生と、全キャラクターカード・全演出映像の全コマ確認は未実施。
