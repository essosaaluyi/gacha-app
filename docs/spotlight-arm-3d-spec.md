# スポットアーム（折れる足つきミニスポットライト）3D 制作資料

2026-11-22。オーナー指示による。依頼主はオーナー、資料作成は Claude。

**進め方（オーナー決定 2026-11-22）**：先に Codex が画像を2枚（第7章）作り、それで完成形を決める。Blender でのモデリングは、決まった画像に合わせてこの資料を直してから始める。

**完成形（オーナー決定 2026-11-22）**：Codex の2枚（`design-ref/spotlight-arm/spotlight-arm-turnaround.v1.png`・`spotlight-arm-exploded.v1.png`）で決定。2枚の間で食い違う所は次のように決めた（第2〜6章はこれに合わせて直してある）。
- ヘッドの形：1枚目の正面のとおり、角の丸い四角（分解図の筒形は使わない）。
- 足の長さ：画像のまま。1枚目の正面の絵をヘッド幅 0.090 m に合わせて測ると、下腕 約 0.26 m、上腕 約 0.23 m。
- たたんだ時：最初は「ヘッドがはみ出してよい」としたが、v6 の「何もない所から伸び出てくる」に合わせ、ヘッドまで全部が箱に収まる形にした（モデリング時、2026-11-23）。箱は枠の中に隠れて見えないので、大きさは自由。
- 関節のノブ：1枚目のとおり、平たいアルミの丸いキャップ（分解図のギザ付きつまみは使わない）。
- 置き場所と出方（オーナーの参考画像 `spotlight-arm-battle-mockup.v6.png`）：画面の四隅近く、左右の枠の側面から、何もない所から伸び出てくる。箱やふたは見せない（第5章）。

## 1. 何を作るか

バトル画面の上下左右の縁（影になっている隙間）から、折りたたまれた足（アーム）が伸びてきて、その先にスポットライトのヘッドが付いている器具。少しコミカルに「組み立てられるように」出てくる。

- ヘッドの見た目は小型ムービングヘッド（参考：ADJ Pocket Pro）。角の丸い四角のヘッドを、コの字の金具（ヨーク）が下から両側を挟む形。背面は縦の放熱フィン。
- 足の構造は卓上アームライト（参考：Poly Haven「Desk Lamp Arm 01」、CC0）。平たい黒の板2本で組んだ平行リンクの腕が肘で折れ、下腕の横のバネ2本で支える。
- 製品をそのまま写すのではなく、オリジナルのデザインにする。ロゴや社名、製品名の文字は入れない。

参考画像は `outputs/spotlight-refs/` にある（Git 管理外）。
- `4-moving-head-adj-pocket-pro.png`：ヘッドの形の参考
- `B-polyhaven-desk-lamp-arm-01-free.png`：アームの構造の参考
- `A-articulated-arm-spotlight-1stdibs.png`：折れるアームの先にスポットが付いた実例
- `C-neewer-magic-arm-st07c.png`：関節部品の質感の参考

Codex が作るイメージ画像は `design-ref/spotlight-arm/` に置く（第7章）。

## 2. 全体寸法（Blender 単位：メートル、実物大）

| 項目 | 値 |
|---|---|
1枚目の正面の絵を、ヘッドの幅 0.090 m に合わせて測った値（1 px ≒ 1.07 mm）。

| 項目 | 値 |
|---|---|
| 基本の姿勢（画像の姿勢）の高さ（箱の底からヘッドの上まで） | 約 0.49 m |
| ヘッド | 幅 0.090 × 高さ 0.088 × 奥行 0.100（角の半径 0.018） |
| レンズ | ベゼル外径 0.058、ガラス面の径 0.046 |
| 下腕（肩の軸〜肘の軸） | 0.260 |
| 上腕（肘の軸〜手首の軸） | 0.230 |
| 腕の板 | 平たい黒の板。幅 0.011 × 厚み 0.004、両端に丸い肉厚の部分。下腕は y=±0.018、上腕は y=±0.010（たたむと内と外ですれ違う）。平行リンクの板は 0.020（下腕）／0.018（上腕）離れた所 |
| 肘のキャップ | 直径 0.032 |
| 肩のキャップ | 直径 0.028 |
| 旋回台 | 直径 0.055 × 高さ 0.030 |
| 取付ボックス | 長さ 0.390 × 幅 0.128 × 深さ 0.210（たたんだ器具が全部入る大きさ。画面では見せない）。旋回台は底から 0.172 せり上がる（下の筒に入る昇降ピストン）。 |

画面上の大きさの目安（ゲームのステージ座標で、画面は 1250×618 px）：
- ヘッドの幅は約 20 px、基本の姿勢で器具全体は約 110 px。
- 参考画像（オーナー）の四隅のライトくらいの大きさ。

## 3. 部品構成（親子関係）

上から順に親 → 子。ボーンは使わず、動く部品ごとに 1つのメッシュにして、その原点を回る関節の軸に置き、親子でつないだ（全部が硬い部品なので変形は不要。GLB にするとそのままノードになり、Three.js で回しやすい）。名前は英語。関節の名前は、その関節で回る部品の名前で呼ぶ（肩＝`SA_LowerArm`、肘＝`SA_UpperArm`、手首＝`SA_Wrist`、首振り＝`SA_Yoke`、上下＝`SA_Head`）。

| # | 名前（メッシュ／ボーン） | 部品 | 形の説明 |
|---|---|---|---|
| 0 | `SA_Root` | 原点 | 取付ボックスの開口面の中心。縁の面に一致させる。 |
| 1 | `SA_Box` | 取付ボックス（固定） | 枠の中に埋まる浅い長方形の箱。内側は黒の艶消し。画面では見せない（第5章）。 |
| 2 | `SA_Flap` | 開閉ふた（2枚） | 箱の短い辺に蝶番、外へ大きく開く（画像では約 150°）。厚み 0.004。外側の面は枠の金色に合わせ、閉じると枠の一部に見える。 |
| 3 | `SA_Turret` | 旋回台 | 直径 0.055 × 高さ 0.030 の円柱に、ネジ留めのフランジ。ふたが開いた後、箱の底からせり上がる。 |
| 4 | `SA_Shoulder` | 肩の関節 | 旋回台の上のコの字金具（クレビス）と軸。軸の外側に平たいアルミの丸キャップ（直径 0.028）。 |
| 5 | `SA_LowerArm` | 下腕 | 平たい板 2本の平行リンク（軸間 0.260）。横にクロムのバネ 2本（直径 0.008、巻き 30回くらい）と、それを留める小さな金具。 |
| 6 | `SA_Elbow` | 肘の関節 | 板どうしをつなぐ丸い接続部。外側に平たいアルミの丸キャップ（直径 0.032、一番目立つ）。 |
| 7 | `SA_UpperArm` | 上腕 | 平たい板 2本の平行リンク（軸間 0.230）。下腕と同じ作り（バネなし）。 |
| 8 | `SA_Wrist` | 手首の関節 | 上腕の先の小さな軸。その上にヨークを回す短い円柱（直径 0.022 × 高さ 0.012、アルミの帯）。 |
| 9 | `SA_Yoke` | ヨーク（コの字の金具） | 平たい板を曲げたコの字。板の幅 0.016、厚み 0.004。左右の腕の先にヘッドの回転軸と、平たいアルミの丸キャップ（直径 0.020）。 |
| 10 | `SA_Head` | ヘッド | 角の丸い四角の箱（角の半径 0.018）。正面から見てほぼ正方形。背面は縦の放熱フィン（9枚くらい）。 |
| 11 | `SA_Lens` | レンズ一式 | 前面のリング（ベゼル、少し出っ張る）、ガラスのレンズ、奥の反射板（すり鉢状）、光る LED の円盤。 |
| 12 | ケーブル | 電源ケーブル | 直径 0.004。下腕と上腕にそれぞれ 1本ずつ、板の間を通してクリップ 3個で留める（別の部品にせず腕のメッシュに含める）。関節の所では軸の中へ入る見た目にして、動いてもちぎれないようにした。 |

対称：左右対称の部品（ヨーク、キャップ、バネ）はミラーで作る。

## 4. 関節と動く範囲

軸の向き（`tools/blender/spotlight_arm_build.py` の作り）：器具を「床から上へ生える向き（下の縁に付いた状態）」で置き、Z が上。腕は XZ 面の中で折れ（肩・肘・手首は Y 軸で回る）、伸ばした時のヘッドは −Y を向く。角度は親の部品に対する値。

| 関節 | 回転軸 | 動く範囲 | たたんだ時 | 伸びた時（基本） |
|---|---|---|---|---|
| ふた（`SA_FlapA`/`B`） | Y（短い辺の蝶番） | 0〜160° | 0° | ∓150° |
| 旋回台のせり上がり（`SA_Turret`） | Z 方向の移動 | 0〜0.172 m | 0 | 0.172 |
| 旋回台の回転（`SA_Turret`） | Z | ±170° | 0° | 0°（向きはヨークで決める） |
| 肩（`SA_LowerArm`） | Y | −10〜95° | 90°（寝かせる） | 35.5° |
| 肘（`SA_UpperArm`） | Y | −165〜0° | −161°（たたむ） | −111.7° |
| 手首（`SA_Wrist`） | Y | −90〜90° | −19° | 76.2° |
| 首振り（`SA_Yoke`） | Z（手首の上） | ±270° | 90° | 0°（画面の中心を向ける） |
| ヘッドの上下（`SA_Head`） | ヨークの左右の腕を結ぶ線（X） | ±90° | 0°（レンズは上向き） | 0°（画面の中心を向ける） |

- バネは下腕に固定（下腕といっしょに動く。伸び縮みはさせない）。
- キャップは見た目だけ。肘が止まる瞬間に 1回だけ少し回すと「カチッ」と締めた感じが出る。

## 5. 置き場所と出方（オーナー決定 2026-11-22）

オーナーの参考画像：`design-ref/spotlight-arm/spotlight-arm-battle-mockup.v6.png`（Codex の仮画像。オーナーが「最終的にはこの形」と指定）。腕の形は仮画像の曲がったパイプではなく、第2〜4章のアームで作る。

バトル画面の四隅、左右の金色の枠の側面（上寄りと下寄り）に 1台ずつ、計 4台。ヘッドは画面の中心へ斜めに光を向ける。

- **何もない所から伸び出てくる**：取付ボックスとふたは枠の中に隠し、画面には見せない。枠の側面に細い隙間が開き、そこから腕が伸び出てくるように見せる。閉じたふたは枠の一部に見える（第8章、ふたの外側は枠の金色）。
- 同じモデルを回転して使う。

| 台 | 付く所 | 腕が伸びる向き | ヘッドの向き |
|---|---|---|---|
| 左上 | 左の枠の側面、上寄り | 右（画面の内側へ） | 右下 |
| 左下 | 左の枠の側面、下寄り | 右 | 右上 |
| 右上 | 右の枠の側面、上寄り | 左 | 左下 |
| 右下 | 右の枠の側面、下寄り | 左 | 左上 |

- 腕は画面の内側へ短く出るだけにする（キャラクターに重ならない長さ）。画像の姿勢より肘を深めに曲げてよい。
- 4台がぴったり同じ動きにならないよう、出る時間を 60〜90ms ずつずらす。
- ゲーム側の今の 2D のスポットライト（`SlotCabinetLights`、四隅のレンズ＋光の筋）の位置に合わせる。光の筋はこれまでどおりゲーム側で描く。

## 6. 出てくる動き（約 0.9 秒、24fps で約 22 コマ）

コミカルに、パーツが順番に「組み上がる」ように動かす。どの段も少し行き過ぎてから戻る（オーバーシュート）。

| 時間 | 動き |
|---|---|
| 0.00〜0.12 秒 | 枠の側面に隙間がパカッと開く（ふたが行き過ぎて 160° まで開いてから 150° に戻る）。隙間の奥がほんのり光る。 |
| 0.12〜0.30 秒 | 旋回台がせり上がり、手首とヘッドが先にひょこっと顔を出す（のぞき込む感じ）。 |
| 0.30〜0.62 秒 | 肩が起き、肘が 2段階で伸びる（カチ、カチと 1度ずつ止まる）。バネが伸びる。 |
| 0.62〜0.80 秒 | ヨークが回ってヘッドが画面の中心を向く。小さく 2回揺れて止まる。肘のキャップが少し回る。 |
| 0.80〜0.90 秒 | レンズの LED が点く（2回ちらついてから点灯）。 |

- 光の筋（ビーム）はゲーム側（今の 2D のスポットライト）で描く。モデルが光るのはレンズの LED の円盤だけ。
- LED の色は場面ごとに変わる（白・赤・青・紫）。ゲーム側の `drawLampStore` と同じ 4色。
- 引っ込む動きは逆の順番で、速く（約 0.5 秒）。最後にふたがパタンと閉じる。
- 待機中は、ヘッドがゆっくり首を振る（ヨーク ±6°、周期 3秒）。

## 7. Codex への画像生成の依頼

**完了（Codex、2026-11-22、d61770a）。** オーナーが完成形として採用。以下は記録として残す。

完成形を決めるために、Codex が先に次の 2枚を作る（オーナー決定）。1枚目で全方向の見た目、2枚目で部品の作りを決める。Codex のクレジットを節約するため、この 2枚から始め、直しが要る時だけ追加する。

置き場所：`design-ref/spotlight-arm/`
- `spotlight-arm-turnaround.v1.png`（1枚目）
- `spotlight-arm-exploded.v1.png`（2枚目）

### 1枚目：ターンアラウンド（プロンプト）

```
Product design turnaround sheet of one original miniature stage spotlight on a folding arm, photorealistic studio product render, neutral mid-grey seamless background, soft even lighting, no text, no logos, no brand names.

The object: a compact moving-head style spotlight head (a rounded rectangular box about 9 cm wide with a round front lens, a thin protruding bezel ring, a glowing white LED disc behind clear glass, vertical cooling fins on the back) held from both sides by a flat U-shaped yoke bracket with knurled lock knobs at each pivot. The yoke sits on a small wrist knuckle at the tip of a two-segment articulated arm like an architect's desk lamp: each segment is a pair of thin parallel black steel rods, joined by a rounded elbow knuckle with knurled knobs, with two chrome tension springs along the lower segment. The arm rises from a small round turret on top of a shallow rectangular recessed mounting box with two hinged flaps opened outward. A thin black cable runs along the arm held by small clips.

Materials: matte black powder-coated steel arm and yoke, satin dark gunmetal head housing, brushed aluminium knuckles and knobs, chrome springs, clear glass lens.

Layout: six views of the same object in a 3 x 2 grid, all at the same scale and the same pose (arm extended, head facing forward): front, back, left side, right side, three-quarter front view from above-left, three-quarter back view from above-right. Plus one small extra view in the corner of the arm fully folded down inside its open mounting box.
```

### 2枚目：分解図（プロンプト）

```
Exploded-view technical illustration of the same miniature folding-arm spotlight, photorealistic render on a neutral mid-grey background, no text, no logos. Parts separated along their assembly axes in this order from bottom to top: recessed mounting box with two hinged flaps, round turret, shoulder clevis with axle, lower arm (two parallel rods with two tension springs), elbow knuckle with knurled knobs, upper arm (two parallel rods), wrist knuckle, U-shaped yoke with knobs, spotlight head housing, lens bezel ring, glass lens, reflector cup, LED disc, cable with clips. Same materials and design as the turnaround sheet.
```

### 守ってほしいこと

- 1枚目のヘッドとアームのデザインを 2枚目でも変えない（2枚目は 1枚目を参照画像として渡す）。
- 文字・ロゴ・製品名を入れない。
- 実在の製品にそっくりにしない（参考はあくまで形の雰囲気）。
- 2枚がそろったらオーナーに見せ、完成形をオーナーが決める。決まったら Claude がこの資料の寸法・部品・材質を画像に合わせて直し、それから Blender で作る。

## 8. 材質（Blender の Principled BSDF の目安）

| 部位 | 色 | 金属度 | 粗さ | その他 |
|---|---|---|---|---|
| アーム・ヨーク（黒の焼き付け塗装） | #141518 | 0.2 | 0.55 | 縁にだけ細かい傷（Roughness のノイズ） |
| ヘッドの外装（ガンメタル） | #2a2e34 | 0.7 | 0.38 | |
| 関節・ノブ（ヘアラインのアルミ） | #b8bcc2 | 1.0 | 0.30 | 異方性 0.5 |
| バネ（クロム） | #e6e8ec | 1.0 | 0.12 | |
| レンズのガラス | 白 | 0 | 0.02 | Transmission 1.0、IOR 1.5 |
| LED の円盤 | 発光 | — | — | Emission の強さ 0〜25。色はゲーム側で変える |
| 取付ボックスの内側 | #07080a | 0 | 0.9 | |
| ふたの外側 | バトル画面の金色の枠に合わせる | 0.9 | 0.35 | 閉じると枠に溶け込む |

## 9. モデリングの決まり

- 1台あたり 15,000 三角形以内（4台同時に表示するため）。ノブのギザや放熱の溝はノーマルマップで表してもよい。
- 原点は関節の軸の中心に置く。スケールは適用済み（1,1,1）。
- 光る部分（LED の円盤）は別のマテリアルに分ける。ゲーム側で色と明るさを変えるため。
- テクスチャは最大 1024 px、WebP でも PNG でもよい（ゲームに入れる時に WebP に変換する）。
- 元のファイル（.blend）と Poly Haven 等からダウンロードした素材は `D:\asset-sources\gacha-app` に置き、Git に入れない。

## 10. ゲームへの入れ方（未決定）

次の 2つのどちらにするか、モデルが出来てから決める。

1. **Three.js でそのまま動かす（GLB で書き出し）**：LED の色、ヘッドの向き、4台の時間差をゲーム側で自由に変えられる。描画は少し重くなる。
2. **Blender で連番画像にする（WebP の連番かスプライトシート）**：軽い。ただし LED の色は 4色分の画像か、色を後から乗せる工夫が要る。

どちらの場合も Safari（iPhone）で表示できる形にする。透過の動画（WebM）は使わない。

## 11. 未決定・確認待ち

- ゲームへの入れ方（第10章）。

## 12. 制作状況（2026-11-23、Claude）

- モデル v1：`D:asset-sourcesgacha-applenderspotlight-armspotlight-arm.v1.blend`（Blender 5.3、Git 管理外）。Poly Haven 等の素材は使わず、すべてスクリプトで作った。
- 作り直し用のスクリプト：`tools/blender/spotlight_arm_build.py`（組み立て、たたんだ／伸ばした姿勢、突き抜けの確認 `sa_audit()`）、`tools/blender/spotlight_arm_render.py`（6方向＋たたんだ状態のレンダー）。
- 三角形 7,060（上限 15,000）。
- 確認：たたむ→ふたが開く→せり上がる→腕が伸びる→首を向ける、の順の動きを 241 段に分けて調べ、部品どうしの突き抜けは 0。たたんだ時は全部が箱の中（一番上が開口面より 7.5mm 下）。
- Codex の画像との違い：Codex の1枚目は、左右や斜めから見た絵でも腕が同じ Z 字に見えていて、立体として一つに揃っていない。モデルは正面の絵を正として、他の向きは実際の形から決めた。ヘッドの背面は画像より角ばっている。

### バトル画面での試し（2026-11-23）

- オーナー指示：ゲーム画面の静止画を Blender に入れ、それを背景に、何もない所から出てきてスポットライトが当たるまでを約 1.5 秒で作る。
- 静止画：`tools/blender/capture_battle_still.mjs`（ヘッドレスの Edge で `/battle?start=summon&ally=R1&enemy=1` を開き、味方を召喚した 1920×1080 を保存。開発サーバーは起動済みのものを使う）。
- 場面：`tools/blender/spotlight_arm_battle_preview.py`（.blend の場面 `SA_BattlePreview`）。正面からの平行投影カメラ。バトル画面の外側（枠・パネル）を器具の手前にもう一度描き、器具は枠と画面の境目から出てくるように見せる（箱・ふたは枠に隠れる）。
- 4台：左右の枠の上寄り（y=205px）と下寄り（588px）。大きさ 0.45 倍（ヘッドの幅 約 41px）。肘は近い角の方へ曲がる。伸びた姿勢は IK で手首の位置から決め、レンズの向きは手首・首振り・ヘッドの上下で狙う（ヘッドの上下は ±40° まで。50° を超えるとヨークの底板に当たる）。
- 1台の動き（1.3 秒、4台を 0.06 秒ずつずらして全体 1.5 秒）：0〜0.28 秒 せり出す／0.22〜0.80 秒 肩が起きる／肘は 0.22〜0.52 秒で半分 → 一瞬止まる（カチッ）→ 0.90 秒で伸びきる／0.70〜1.15 秒 首を向ける（少し行き過ぎて戻る）／1.08〜1.24 秒 LED が 2回ちらついて点き、光の筋と床の明かりが出る。
- 光の筋と床の明かりは平たい加算の形（ゲームの 2D の描き方と同じ）。
- 確認：63 コマ × 4台で部品の突き抜け 0。動画 `outputs/spotlight-refs/preview-v1/`（等速・1/4 速、Git 管理外）。

### バトル画面での試し v2：参照画像の位置に合わせた（2026-11-23）

- オーナー指示（必須）：スポットライトの出てくる位置・置かれる位置は、参照画像（`spotlight-arm-battle-mockup.v6.png`）のとおりにする。v1 は位置が違ったのでやり直し。
- 参照画像を 1920 幅にして 20px の方眼で測った位置：ヘッドの中心は左 x=395／右 x=1515、上 y=140／下 y=653（バトル画面の四隅のすぐ内側）。腕は枠の角から出て、上下の枠の縁に沿って伸び、ヘッドが画面側へぶら下がる。ヘッドの幅 約 38px（0.42 倍）。
- 作り：下腕は枠の中に隠したまま、上腕とヘッドだけが枠の継ぎ目から振り出してくる。左右のパネルと上下の HUD の帯を器具の手前にもう一度描くので、何もない所から出てくるように見える。器具は、上腕の平行リンクが枠側に来る向きに回して置く（逆向きだとヨークの底板が当たる）。
- 光の筋：参照に合わせて短めでやわらかく、床の明かりはなし。レンズは少し手前を向け、光る面が見えるようにした。
- 動き（1台 約 1.15 秒、4台を 0.06 秒ずつずらす）：0〜0.36 秒 上腕が枠の陰から振り出す → 一瞬止まる（カチッ）→ 0.64 秒で水平に → 0.52〜1.0 秒 首を向ける → 1.0〜1.14 秒 LED がちらついて点き、光の筋が出る。
- 確認：63 コマ × 4台で部品の突き抜け 0。向きのずれ 3°。動画 `outputs/spotlight-refs/preview-v2/`（Git 管理外）。
