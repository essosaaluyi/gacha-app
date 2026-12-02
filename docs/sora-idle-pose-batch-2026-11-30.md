# 残る味方5体の待機ポーズ案 — 2026-11-30／ソラ

オーナー指示「残りのキャラの分も作ってドリミナ使用しなくていいです」により、GPT内画像生成のみで制作。制作台帳と既存ポーズシートから、未作成のSSR3・SSR4・UR1・UR2・UR3の5体を対象と解釈。対象確認は提示したが、制作中の追加回答はない。

## 最終候補

基準フォルダ：`outputs/idle-animation-review/pose-sheets/`。全て1536×1024、RGB PNG、3列2段、各6案・合計30案。灰色背景の選定用シートで、アニメーションや透過済み本番素材ではない。

| キャラ | 最終候補 | 点検・修正 |
| --- | --- | --- |
| SSR3 Ghost of Emperor | `SSR3-ghost-of-emperor-idle-six-poses.gpt.v2.png` | 全案を背面斜めへ修正。冠・長衣・杖1本・静かな浮遊。 |
| SSR4 White Sword Man | `SSR4-white-sword-man-idle-six-poses.gpt.v1.png` | 白金鎧・大剣1本、水平構えを含む6案。 |
| UR1 Mami | `UR1-mami-idle-six-poses.gpt.v2.png` | 黒髪・白黒衣装・素手。横向き寄りの案を背面へ修正。 |
| UR2 Double Striker | `UR2-double-striker-idle-six-poses.gpt.v2.png` | 全案で剣2本。5番の上向き剣先の余白を改善。 |
| UR3 Abandoned Doll | `UR3-abandoned-doll-idle-six-poses.gpt.v1.png` | 傷んだ白い外装・背中の機構・配線・黒い髪を保持。 |

SSR3・UR1・UR2のv1も保全。生成8回、最終5枚。SSR1 v6の採用判断は今回の依頼から推定せず、未承認を維持。

## 参照とプロンプト

- 主参照：`outputs/email-player-master-pack-visuals/`の各キャラmaster-visual。UR2のみ、過去のオーナー指定を優先し`outputs/idle-animation-review/still-refs/UR2-card-art.png`を使用。
- 作画参考：`outputs/idle-animation-review/shared-style-references/style-1.png`。描線と陰影だけに使用し、参考の女性の顔・服・髪色は混ぜない指示。
- UR3の補助：`outputs/idle-animation-review/stills-v3/UR3-v3.png`。既存の下半身構造と背面方向だけを参照し、主参照の傷んだ外装を優先。
- 実使用プロンプト全文8件：`outputs/idle-animation-review/pose-sheets/remaining-allies-idle-six-poses.gpt.2026-11-30.prompts.json`。
- 共通指示：各キャラ6案、背面斜め・画面右を水平に向く、全身と装備を枠内へ、待機として保持できる姿勢、敵や余計な人物を描かない。

## 確認と限界

生成結果を全て実際に目視。主な姿勢・向き・全身の収まり・杖／剣の本数を確認し、最終5ファイルの保存と寸法も確認した。画像編集は再描画で、指定外の画素が完全固定される保証はない。原画に映らない背面意匠は補完を含むため、オーナーの採用判断が必要。手指・装甲接続の拡大精査、採用案の単体化、透過、動画化、ゲーム内／Safari確認は未実施。

次はキャラ名＋1〜6番で選定を受け、選んだ案だけを単体化して細部を整える。ゲームコード・既存本番素材・共有サーバーは変更していない。outputsはGit管理外のため画像そのものはコミット対象外。他担当の既存差分と先行ローカルコミットを保全し、まとめたpushは実施しない。

## オーナーの指摘を受けた追加と修正

| キャラ | 提示ファイル | 確認内容 |
| --- | --- | --- |
| SSR4 | `SSR4-white-sword-man-horizontal-guard.gpt.v4.png` | 添付は構えと画角の参照。4稿を比較し、正面、右拳、胸前の水平な剣、刃の後ろの開いた左手が揃ったv4を提示。鎧に合わせた肘・指先には差がある。1448×1086。 |
| SSR4 | `SSR4-white-sword-man-idle-six-more-poses.gpt.v1.png` | 添付の指示前に生成した7〜12番を保存。7番の剣先は枠の近く、12番は正面寄り。1536×1024。 |
| UR3 | `UR3-abandoned-doll-idle-six-poses.gpt.v2.png` | 原カードを起点に、銀青の磁器、濃い影と青紫・シアンの反射、控えめな傷へ変更。1199×1312。 |
| UR2 | `UR2-double-striker-idle-six-poses.gpt.v3.png` | カードを参照して分け目と前髪を修正。衣装、配色、6構えと各2本の剣を目視比較。編集は再描画を含む。1536×1024。 |
| UR1 | `UR1-mami-idle-pose3-enemy-facing.gpt.v5.png` | 3番の直立姿勢と左手のひらを残し、右手は腰。画面右奥へ胴体と目線を向け、奥の左腕は短く見える。1024×1536。 |

全て`outputs/idle-animation-review/pose-sheets/`に保存。GPT内画像生成の実使用プロンプト12件は同フォルダの`ally-idle-feedback-revisions.gpt.2026-11-30.prompts.json`。Dreaminaは使用せず、出力を目視確認。SSR3は好評で明示の差し戻しがないため初回案を継続。選定、透過、アニメ化、ゲーム内確認は未実施。

## 立ち姿と敵方向の再調整

| キャラ | 提示ファイル | 確認内容 |
| --- | --- | --- |
| SSR4 | `SSR4-white-sword-man-horizontal-guard-rear.gpt.v2.png` | 正面v1の右腕を伸ばす構えを、背面斜め約150°の全身に。伸びた腰、両足接地、水平剣、刃の奥に開く左手。初稿の柄と刃の並びを修正。背面からのため上目遣いの細部は読み取りにくい。1448×1086。 |
| UR3 | `UR3-abandoned-doll-staggered-idle.gpt.v2.png` | 小さい頭と短めのシルエット、色を抑えた顔。左肩が手前、体は左斜め、首は右奥。左膝と手首が折れ気味で、片脚に荷重。顔の大部分は向きにより隠れる。1024×1536。 |
| UR2 | `UR2-double-striker-high-dual-guards.gpt.v1.png` | 1番を元に、Aは左右V字、Bは右側で高さをずらす、Cは片方を立てる。全案で腰の高さより上に両方の柄と刃がある。全身1920×819、同一画像の腰上確認用`.waist-preview.png`は1920×405。 |
| UR1 | `UR1-mami-first-sheet-pose3-orbit.gpt.v2.png` | 最初の6案の3番がポーズの主参照。近い足幅と伸びた背筋、右手を腰、左手を腰〜肋骨の高さで差し出し、体と顔を右奥へ。1024×1536。 |

最終・確認用ファイル5件を上記pose-sheetsに保存。実使用プロンプト7件は同フォルダの`ally-idle-battle-facing.gpt.prompts.json`。GPT内画像生成のみを使用。UR2の腰上は生成し直さず、全身シートから確認用に切り出した。画像で確認した右奥方向・腰上の見え方は、ゲームへの反映や実画面の確認とは別。オーナー選定、実ゲームの配置と見切れ、動画化は未確認。

## 2026-12-01のポーズ案

| キャラ | 提示ファイル | 確認内容 |
| --- | --- | --- |
| UR3 | `UR3-abandoned-doll-failing-servos-six-poses.gpt.v2.png` | 灰白色の陶器外装・暗い関節・小さめの頭を引き継いだ6案。1は前傾とつま先、2は肘の固定、3は腕で均衡、4は腿で体を支える、5は大きく開いた足幅、6は後ろ足で踏ん張る。背面斜め、頭を右奥へ。1536×1024。 |
| UR1 | `UR1-mami-idle-arm-down.gpt.v2.png` | 敵を向く角度、背筋、右手を腰の姿勢を保ち、左腕を下ろした描写。初稿の重複腕を除去。左手は服に隠れる。1024×1536。 |
| UR2 | `UR2-double-striker-cross-guard.gpt.v1.png` | 胴体正面と右向きの顔・目線。右手は水平剣、左手は垂直剣。十字部分で水平剣が手前。縦剣の握りは腰付近。1024×1536。 |
| SSR4 | `SSR4-white-sword-man-shoulder-carry.gpt.v1.png` | 水平構えは取り下げ。右手で柄を握り、細身の刃を右肩の後ろから背中側へ担ぐ。左手を下ろし、片側の肩当てが刃の一部を隠す。1448×1086。 |

ファイルは`outputs/idle-animation-review/pose-sheets/`に保存。GPT内画像生成で制作し、実使用プロンプト6件は同フォルダの`ally-idle-guard-ideas.gpt.2026-12-01.prompts.json`。全て静止画で目視・寸法確認済み。採用、ゲーム内の見切れ、透過と動画化は未確認。

## 2026-12-02の原カード寄せとバトル向き

| キャラ | 提示ファイル | 確認内容 |
| --- | --- | --- |
| UR3 | `UR3-abandoned-doll-cel-battle-six-poses.gpt.v2.png` | 原カードの磁器外装、頭の形、暗い機構と赤い配線を参照。ダブルストライカーの輪郭とまとまったセル影に揃え、6案の足・腰・肩・頭を右奥へ。1536×1024。 |
| UR1 | `UR1-mami-confident-battle-idle.gpt.v2.png` | 原カードの青黒髪、深い青緑の首布、生成りの衣装を参照。足幅を広げ、右手は腰、左手は低く開く。細かな線・粒状感を整理。1024×1536。 |
| UR2 | `UR2-double-striker-x-guard.gpt.v2.png` | 原カードの髪とエメラルド系の布色を参照。背面斜めから、両手が別々の柄を握り、刃がX字に一度だけ重なる。1448×1086。 |
| SSR4 | `SSR4-white-sword-man-waist-downstroke.gpt.v1.png` | 原カードの白金の鎧と細身の剣を参照。右手の柄は腰横、剣先は前方斜め下で床際。左手は柄を持たずに下ろす。1448×1086。 |

現行筐体の味方左手前・敵右奥の配置、保存済みのステージ対峙とR3角度参照を使った。共有プレビューへの接続はタイムアウト・接続不可。目の位置や見切れの実画面確認、透過、動画化、組み込みは未実施。最終4画像を開いて目視・寸法を確認。ファイルと実使用プロンプト7件`ally-idle-original-card-battle-facing.gpt.2026-12-02.prompts.json`は`outputs/idle-animation-review/pose-sheets/`。GPT内画像生成を使用。

## 2026-12-03の選定と剣の修正

- マミの`UR1-mami-confident-battle-idle.gpt.v2.png`はオーナーOK。待機静止画の採用判断として記録。
- UR2は原カードの短い腰布と青緑の脚衣に戻し、目を閉じた設定で目元が隠れるように背面寄りへ。`UR2-double-striker-card-x-guard.gpt.v1.png`はまだ交差で刃の軸にずれが見えるため、ご指定どおり腰より下の二刀`UR2-double-striker-card-low-guard.gpt.v1.png`を優先。1199×1312。
- SSR4は`SSR4-white-sword-man-cheek-guard.gpt.v2.png`を提示。顔の横で両手が同じ柄を握り、一本の細身の剣が右奥の方向へ伸びる。1448×1086。構えの参考は[Cod.44.A.8 folio 1v](https://wiktenauer.com/wiki/Starhemberg_Fechtbuch_(Cod.44.A.8))の右側のOchsと、その[挿絵](https://journals.openedition.org/aes/docannexe/image/6184/img-1.jpg)、[Meyerの記述](https://wiktenauer.com/images/7/76/Meyer_1570_sword_draft_translation_%28Garber-Chidester%29.pdf#page=15)。手と剣の位置関係を参照し、ゲームのカメラに合わせて描き直した。
- UR3は前回6案の3番が一番近いとのオーナー評価。`UR3-abandoned-doll-cel-battle-pose03.review.png`は同じ絵から枠と番号を避けて切り出したもの。455×505。採用・再描画は未実施。

上記画像と実使用プロンプト4件`sora-blade-stance-revisions.gpt.2026-12-03.prompts.json`は`outputs/idle-animation-review/pose-sheets/`に保存。SSR4とUR2の剣を目視し、刃の中央色を検査して直線からの最大差がSSR4約2.5px、UR2左右約0.8px・3.3pxであることを確認（色による概算、各刃の中ほどのみ）。新規画像の選定、透過化、動画化、ゲーム内表示は未確認。
