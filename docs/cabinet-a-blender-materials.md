# A筐体の素材と撮影・レンダー参照

## 参照の区分

完成筐体の実物は存在しない。四方向と上面は、保管中の既存試作から新たに撮った正投影レンダー。別に収録した写真は、透明板や締結部品などの実物の写真。承認済みの外観と各写真・レンダーは使う目的が異なる。

| 向き | 画像 | 確認すること |
|---|---|---|
| 正面 | [front](../design-ref/cabinet-upgrade/production-v1/views/front.webp) | 開口、3つのソケットの配置、左右翼の高さ |
| 右 | [right](../design-ref/cabinet-upgrade/production-v1/views/right.webp) | DRAWの前後位置、下パネルの丸い前縁、ベゼル・外装の厚み |
| 背面 | [rear](../design-ref/cabinet-upgrade/production-v1/views/rear.webp) | 裏蓋の位置の参考。通風口や固定点の形状は仮 |
| 左 | [left](../design-ref/cabinet-upgrade/production-v1/views/left.webp) | 左の読取器、カバー、天板・固定翼の前後位置 |
| 上面 | [top](../design-ref/cabinet-upgrade/production-v1/views/top.webp) | 3枠の中心、翼の対称、可動部の隙間 |
| ゲーム画角 | [v11 承認画像](../design-ref/cabinet-upgrade/mechanism-tilt-cradle.v11-socket-axis.png) | 正面の見た目を最終判断する画像 |

四方向は通常姿勢、天板0°・板0°・左右点灯。同じ正投影倍率で撮影。HUD手札の確認用オーバーレイは除外。v11とは画角が異なる。左右翼の外形、ベゼルの細部、背面や裏側の取り回しはClaudeが詰める余地がある。四方向画像のピクセルから実寸を決めない。

## 実物写真の参照先

[写真まとめ](../design-ref/cabinet-upgrade/production-v1/materials-photo-board.webp)。ローカル原本・著者・再配布条件は [SOURCES.md](../design-ref/lower-deck/materials/SOURCES.md) に記載。下記の写真は光り方、部品の見え方、組み方の参照。個々の写真を筐体のテクスチャに貼る場合は、別途利用条件を確認する。

受け渡しZIPの実物写真は長辺最大1400pxの確認用。元の写真はリポジトリに保存されている。

| 写真 | 見る箇所 | クレジット |
|---|---|---|
| [透明板の縁発光](../design-ref/lower-deck/materials/B1-acrylic/01-edge-lit.png) | 透明面の奥とエッジが別の明るさになること | Thatbrock、CC BY-SA 3.0 |
| [LED導光板](../design-ref/lower-deck/materials/B1-acrylic/02-edge-led-panel.png) | 光源・導光・透明面の層分け | Cellbad、CC BY-SA 4.0 |
| [画面バックライト](../design-ref/lower-deck/materials/B1-acrylic/03-edge-backlight.png) | 光源の位置、反射板、光の漏れ止め | Raimond Spekking、CC BY-SA 4.0 |
| [ヒンジの組み方](../design-ref/lower-deck/materials/B3-brass/03-hinge-knuckles.png) | 巻き込みと軸支持の読み取り。色はA案の銀と黒で作る | Carlotton、CC BY-SA 3.0 |
| [ネジ頭](../design-ref/lower-deck/materials/B4-fasteners/01-phillips-head.png)・[軸付きネジ](../design-ref/lower-deck/materials/B4-fasteners/02-phillips-screw.png) | 頭、工具溝、軸と穴を別に描く | Cburnett、Ssawka。ともにCC BY-SA 3.0 |
| [外装・通風口](../design-ref/lower-deck/materials/B6-coated-metal/01-case.png) | 裏蓋、筐体の板端や通風口の作り方 | FASTILY、CC BY-SA 4.0 |

硬質樹脂の鋭い反射を決める基準はv10とv11。上の導光板写真は組み方の参照であり、A案のポリカーボネートで測定した資料ではない。

## 採用する材質と層

以下の粗さはBlenderで当たりをつけるための目安。同じ照明でv11と見比べ、カードや文字を読める状態で決める。

| 対象 | 材質と見え方 | テスト |
|---|---|---|
| 白外装 | サテン仕上げの白い塗装を基準。粗さ0.22〜0.34の初期値。広い面は清潔な白、稜線は面取りで細い反射 | 正面、斜め、下からの反射で白が均一に飛ばない |
| 銀縁、枠、横軸 | サテン銀と滑らかな切削部を分ける。粗さ0.15〜0.32。切削目は機械加工の向きに沿う | 枠・軸受け・ネジ頭の反射の違いが分かる |
| 左右下パネル | **外から中へ** 透明な硬質ポリカーボネート想定、印刷絵、導光／拡散、左右別LED、遮光、台座。透明カバーは粗さ0.04〜0.10を起点。絵柄・UVは丸い縁と下向きの面まで連続 | 曲面へ回り込む細く硬い白い反射。消灯時にLEDと背面発光が消え、環境光で印刷とカバーのみ見える |
| 中央天板 | スモークガラス、薄い間隔、発光する多色回路、暗い裏材。粗さ0.08〜0.14。3穴の周囲でガラスを面取り | 走査線が反射の下に見える。穴に透明面が張り出さず、板が回れる |
| キャラカード読取器 | 透明ガラス、縁の読取光、カード、暗い受け材。反射を縁へ寄せる | カードの顔、能力、数字を読める |
| DRAW操作部 | スモークガラス面、裏側の白い文字、同心円の部品、細い縁光、銀環、黒いローレット胴、窪んだ固定台座。光は中心を白く埋めない | 押す部分だけが動く。斜めから内部が透ける。正面の文字が消えない |

## Blenderで使える原画と照明

- **左翼絵**　[生成原寸](../design-ref/lower-deck/materials/A1-left-generated-native.v1.png)と[既存の補間・裁ち落とし版](../design-ref/lower-deck/materials/A1-left-print-redraw.v1.png)。旧案の平面向けUVマスクは、前縁に回り込むA筐体の形状に合わせ直す。
- **右翼絵**　[青いドラゴンの原画](../design-ref/cabinet-upgrade/cabinet-a-right-wing-art.v1.jpg)。v11右下を基に作った生成原画。透明カバーと発光はBlender側で付ける。
- **消灯の見本**　[現行点灯](../design-ref/lower-deck/materials/A5-game-on.png)と[現行消灯](../design-ref/lower-deck/materials/A5-game-off.png)。旧画面の明暗比較に使い、Aの曲面にそのまま転用しない。
- **金属と照明**　[ブラッシュ金属 Metal009](../design-ref/lower-deck/materials/C3-brushed-metal/)、[コート金属 Metal027](../design-ref/lower-deck/materials/C4-coated-metal/)、[Studio Small 09](../design-ref/lower-deck/materials/C7-studio/studio_small_09_2k.hdr)。配布元とCC0の記録は [SOURCES.md](../design-ref/lower-deck/materials/SOURCES.md)。正面用の長い細光源を別に置き、ガラスの中央へ大きい面光源を直接映さない。カラーと発光はColor、粗さ・金属度・法線はNon-Color。
- **カードと画面**　`public/images/cards/player/R1/card.v2.webp`、`public/images/cards/player/card-back.webp`、`public/images/battle-symbols/production-rounded/{attack,chance,reply}.webp`。試写用。バトル面はアスペクト固定の張り替え面。画面やカードを筐体の光沢テクスチャに焼き込まない。

画像の読み取りに制約があるClaude環境では、v11・四方向・分解図を添付で渡す。テキストだけでも、制作仕様書の部品表と機能表で組み方を追える。素材パックに収まらない大判マップは、必要になった時点で本表のパスから個別に渡す。
