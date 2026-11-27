# Destiny Wars A筐体 v11 制作資料

[承認v11](../mechanism-tilt-cradle.v11-socket-axis.png) がゲーム画角での外観基準。図面の寸法と4方向の仕上げ見本は、Claude「外装修正1・案A」の同じBlenderモデルから採寸・撮影した。v11で見えない側面・背面・内部は、この試作の形を暫定の制作基準とする。仕上げ見本は色・光・光沢に修正前の差が残るので、正面の見え方はv11の原寸切り出しと照合する。

## 1. 全体

| ID | 図面・資料 | Blenderで合わせる項目 |
|---|---|---|
| G1 | [正面・上・左右・背面 PNG](G1/drawing.png) · [SVG](G1/drawing.svg) · [寸法](G1/dimensions.md) · [点灯／消灯](G1/finishes.webp) | 外形、画面、天板、横軸、左右翼 |
| G2 | [中心断面 PNG](G2/section.png) · [SVG](G2/section.svg) · [取付座標と可動域](G2/section-notes.md) | 天板後端、ベゼル下の逃げ、井戸と支柱 |
| G3 | [仕上げカタログ](G3/catalog.md) · [CSV](G3/catalog.csv) | 材質ごとのHEX、粗さ、金属度、透過、発光 |
| G4 | [分解図 PNG](G4/exploded-labelled.png) · [SVG](G4/exploded.svg) · [取付・分離順](G4/assembly.md) | 固定部、可動部、ネジと外れる部品 |
| G5 | [物理部品／ライブ表示／試写合成の色分け](G5/v11-layers.png) · [画面の原寸切り出し](G5/v11-battle-aperture.png) · [表示の分担](G5/layers.md) | 画面構図の照合と実装レイヤーの切り分け |

外形は幅 **4.8400**、奥行き **2.2228**、高さ **2.5948** CG単位。画面は鉛直から後傾28°。天板は後ろ上がり13°で休止、3°〜23°を可動域とする。図面は各シート内で全方向同じ縮尺。画面の平面のみ400px＝1 CG単位。実機mm換算は未定。形状・可動域・数値は `measured.json` でも参照できる。

## 2. 部品

寸法リンク内に取付中心と材質名を併記。各 `finish/` に個別の正面・斜め45°・真横・裏。発光を持つ部品は点灯と消灯で同じカメラを使う。翼は左右別。ソケット、カード面、ターゲットバーは中央の詳細と全体図上の左右取付位置を併用する。

| 部品 | 寸法と図面 | 仕上げ見本 | v11の比較 |
|---|---|---|---|
| P02 白外装・銀ベゼル | [寸法](P02/dimensions.md) | [4方向](P02/finishes.webp) | [正面](P02/v11-detail.png) |
| P02-TOP 表示ピル | [寸法](P02-TOP/dimensions.md) | [4方向](P02-TOP/finishes.webp) | [正面](P02-TOP/v11-detail.png) |
| P02-SPOT 四隅スポット | [寸法](P02-SPOT/dimensions.md) | [点灯／消灯](P02-SPOT/finishes.webp) | [左上](P02-SPOT/v11-detail.png) |
| P03 読取器・排出口 | [寸法](P03/dimensions.md) | [点灯／消灯](P03/finishes.webp) | [正面](P03/v11-detail.png) |
| P04 DRAW・窪み・表示窓 | [寸法](P04/dimensions.md) | [点灯／消灯](P04/finishes.webp) | [正面](P04/v11-detail.png) |
| P05-L 左翼 | [寸法](P05-L/dimensions.md) | [点灯／消灯](P05-L/finishes.webp) | [正面](P05-L/v11-detail.png) |
| P05-R 右翼 | [寸法](P05-R/dimensions.md) | [点灯／消灯](P05-R/finishes.webp) | [正面](P05-R/v11-detail.png) |
| P08 天板キャリア・縁 | [寸法](P08/dimensions.md) | [4方向](P08/finishes.webp) | [天板](P08/v11-detail.png) |
| P09 ガラス・回路 | [寸法](P09/dimensions.md) · [回路配置](P09/traces.png) | [点灯／消灯](P09/finishes.webp) | [天板](P09/v11-detail.png) |
| P10 ソケット枠・井戸 | [寸法](P10/dimensions.md) | [4方向](P10/finishes.webp) | [中央](P10/v11-detail.png) |
| P11 回転板・カード面 | [寸法](P11/dimensions.md) · [表裏の割り付け](P11/face-layout.md) | [4方向](P11/finishes.webp) | [中央](P11/v11-detail.png) |
| P12 ターゲットバー | [寸法](P12/dimensions.md) | [点灯／消灯](P12/finishes.webp) | [中央](P12/v11-detail.png) |
| P01 土台・白い盆・側板 | [寸法](P01/dimensions.md) | [4方向](P01/finishes.webp) | |
| P06 横軸・ドラム | [寸法](P06/dimensions.md) | [4方向](P06/finishes.webp) | |
| P07 支柱 | [寸法](P07/dimensions.md) | [4方向](P07/finishes.webp) | |
| P13 ネジ・留め具 | [寸法](P13/dimensions.md) | [4方向](P13/finishes.webp) | |
| P14 背面・裏蓋の範囲 | [寸法](P14/dimensions.md) · [整備・配線の設計範囲](P14/service-envelope.md) | [4方向](P14/finishes.webp) | |

## 3. 材質・光・動き

[M1 実物の写真・メーカー見本](M1/materials.md) · [M2 2K PBRマップ](M2/maps.md) · [M3 照明とHDRI](M3/lighting.md) · [M4 発光値](M4/emission.md) · [A1 動きの参照](A1/motion.md) · [A2 キーと秒数](A2/timing.md)

外観の修正順は、白外装と丸い銀ベゼル、左右翼の透明ハードカバーと縁、天板とクロムの明るい反射、奥行きのあるDRAW、読取器と文字の可読性。立体の差を評価するときは、画角・画面の開口・露出・点灯状態を比較画像で揃える。ソケットは天板ローカルの手前と奥を結ぶ軸で回し、可動中の角度をゲーム画角と真横の両方から確認する。

## オーナー確認待ち

| 項目 | 暫定案 |
|---|---|
| P12 ターゲットバー | 3か所とも固定枠の奥側上面。バーを画面から見通せて回転板から離せる。 |
| P02 画面下の銀 | 見付け約4px（1920×1080の試写）。天板を通し、太い上辺・側辺との差は角Rでつなぐ。 |
| P11 カードの縦横比 | v11の縦長を優先する案。枠・井戸・前後の軸受けを一体で見直し、全傾斜で再検証。いまの図面は試作寸法のまま。 |
| 最終表示 | Three.jsを候補。iPhone Safariでガラスの反射・透過と上部DOMの読みやすさを先に検証し、Blenderを外観比較用に使う。 |

## 制作前に確認する箇所

- v11のバトル素材は見えている画素を採取した。合成前のクリーンなv11バトル画と隠れた翼原画は未取得。
- 裏蓋の開閉・配線・換気、角カバーの採用、物理部品の公差は未決定。図の外形から穴位置などを確定しない。
- 現在のCG用ネジ脱落・振動は演出。荷重計算や電気・量産仕様の承認は範囲外。

[全体の出典](SOURCES.md) · [再出力手順](reproduction.md)
