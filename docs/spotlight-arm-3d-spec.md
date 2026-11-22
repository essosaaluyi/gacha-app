# スポットアーム（折れる足つきミニスポットライト）3D 制作資料

2026-11-22。オーナー指示による。依頼主はオーナー、資料作成は Claude。

**進め方（オーナー決定 2026-11-22）**：先に Codex が画像を2枚（第7章）作り、それで完成形を決める。Blender でのモデリングは、決まった画像に合わせてこの資料を直してから始める。第2〜6章・第8〜9章の寸法や形は、画像が出来るまでの仮の案。

## 1. 何を作るか

バトル画面の上下左右の縁（影になっている隙間）から、折りたたまれた足（アーム）が伸びてきて、その先にスポットライトのヘッドが付いている器具。少しコミカルに「組み立てられるように」出てくる。

- ヘッドの見た目は小型ムービングヘッド（参考：ADJ Pocket Pro）。丸みのある箱形のヘッドを、コの字の金具（ヨーク）が両側から挟む形。
- 足の構造は卓上アームライト（参考：Poly Haven「Desk Lamp Arm 01」、CC0）。2本の腕が肘で折れ、バネで支える。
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
| 伸びきった時の長さ（取付板の面からレンズ先端まで） | 約 0.58 m |
| たたんだ時の長さ（隙間に入る状態） | 0.30 m 以下 |
| ヘッド | 幅 0.090 × 高さ 0.082 × 奥行 0.100 |
| レンズ | 外径 0.056、ガラス面の径 0.046 |
| アームの太さ | 平行に並んだ丸棒 2本、それぞれ直径 0.007、間隔 0.022 |
| 取付ボックス（縁に埋まる部分） | 幅 0.140 × 奥行 0.060 × 深さ 0.050 |

画面上の大きさの目安（ゲームのステージ座標で、画面は 1250×618 px）：
- 伸びきった器具の長さは、画面の高さの約 20%（約 125 px）。
- ヘッドの幅は約 20 px。
- 細く小さく見えることを優先する。

## 3. 部品構成（親子関係）

上から順に親 → 子。可動部は Blender のボーン（アーマチュア）で動かす。名前は英語で統一し、メッシュとボーンを同じ名前にする。

| # | 名前（メッシュ／ボーン） | 部品 | 形の説明 |
|---|---|---|---|
| 0 | `SA_Root` | 原点 | 取付ボックスの開口面の中心。縁の面に一致させる。 |
| 1 | `SA_Box` | 取付ボックス（固定） | 縁に埋まる浅い箱。内側は黒の艶消し。開口の縁に細い面取り。 |
| 2 | `SA_Flap` | 開閉ふた（2枚、観音開き） | 箱の開口をふさぐ薄い板（厚み 0.004）。外側の面は画面の縁の色に合わせて、閉じると縁に溶け込む。 |
| 3 | `SA_Turret` | 旋回台 | 直径 0.050 × 高さ 0.018 の円盤。ふたが開いた後、箱の底からせり上がる。 |
| 4 | `SA_Shoulder` | 肩の関節 | 旋回台の上のコの字金具と、直径 0.010 の軸。軸の両端に小さなナット。 |
| 5 | `SA_LowerArm` | 下腕 | 丸棒 2本（長さ 0.240）。片側にバネ 2本（直径 0.008、巻き 18回）と、それを留める小さな金具。 |
| 6 | `SA_Elbow` | 肘の関節 | 丸みのある接続部（ナックル）。軸の直径 0.010、両側に締め付けノブ（直径 0.016、ギザ付き）。 |
| 7 | `SA_UpperArm` | 上腕 | 丸棒 2本（長さ 0.220）。下腕と同じ作り（バネなし）。 |
| 8 | `SA_Wrist` | 手首の関節 | 小さなナックル。ここからヨークの軸が出る。 |
| 9 | `SA_Yoke` | ヨーク（コの字の金具） | 平たい板を曲げたコの字。板の幅 0.016、厚み 0.004。左右の腕の先にヘッドの回転軸と締め付けノブ。 |
| 10 | `SA_Head` | ヘッド | 角の丸い箱（角の半径 0.018）。背面に放熱用の溝（縦に 7本）。側面に通気用の細い穴の列。上面に小さな状態表示の LED。 |
| 11 | `SA_Lens` | レンズ一式 | 前面のリング（ベゼル、少し出っ張る）、ガラスのレンズ、奥の反射板（すり鉢状）、光る LED の円盤。 |
| 12 | `SA_Cable` | 電源ケーブル | 直径 0.004 のカーブ（ベベル）。旋回台からアームに沿って 3か所のクリップで留まり、ヘッドの背面へ。アームの動きに合わせてたるむ（フックか、カーブの頂点をボーンに付ける）。 |

対称：左右対称の部品（ヨーク、ノブ、丸棒、バネ）はミラーで作る。

## 4. 関節と動く範囲

軸の向きは、器具を「床から上へ生える向き（下の縁に付いた状態）」で置いたときの向き。Blender のワールドでは Z が上、−Y が画面の中心の方向（ライトを向ける方向）。

| 関節 | 回転軸 | 動く範囲 | たたんだ時 | 伸びた時（基本） |
|---|---|---|---|---|
| ふた（左右それぞれ） | 開口の長い辺 | 0〜110° | 0° | 105° |
| 旋回台 | Z（上下の軸） | ±170° | 0° | 0°（向きはヨークで決める） |
| 肩 | X | −10〜95° | 90°（寝かせて箱の中） | 35° |
| 肘 | X | 0〜160° | 160°（たたむ） | 70° |
| 手首 | X | −90〜90° | −60° | 20° |
| ヨーク | Z（手首の軸） | ±270° | 0° | 画面の中心を向く |
| ヘッド | ヨークの左右の腕を結ぶ線 | ±135° | 0° | 画面の中心を向く |

- バネは伸び縮みする（長さを肩と肘の間の距離に追従させる。Stretch To か、シェイプキー）。
- 締め付けノブは見た目だけ。肘が止まる瞬間に 1回だけ少し回すと「カチッ」と締めた感じが出る。

## 5. 4つの縁での向き

同じモデルを回転して使う。ヘッドは画面の中心を向く。

| 縁 | 置き方 | アームが伸びる向き |
|---|---|---|
| 下 | そのまま（床から生える） | 上 |
| 上 | 180° 回転（天井から吊る） | 下 |
| 左 | 90° 回転 | 右 |
| 右 | −90° 回転 | 左 |

位置は縁の真ん中より少し外寄りにする。上下はそれぞれ左寄りと右寄りに 1台ずつ、左右はそれぞれ上寄りに 1台。4台がぴったり同じ動きにならないよう、出る時間を 60〜90ms ずつずらす。

## 6. 出てくる動き（約 0.9 秒、24fps で約 22 コマ）

コミカルに、パーツが順番に「組み上がる」ように動かす。どの段も少し行き過ぎてから戻る（オーバーシュート）。

| 時間 | 動き |
|---|---|
| 0.00〜0.12 秒 | ふたがパカッと開く（行き過ぎて 115° まで開いてから 105° に戻る）。隙間の奥がほんのり光る。 |
| 0.12〜0.30 秒 | 旋回台がせり上がり、手首とヘッドが先にひょこっと顔を出す（のぞき込む感じ）。 |
| 0.30〜0.62 秒 | 肩が起き、肘が 2段階で伸びる（カチ、カチと 1度ずつ止まる）。バネが伸びる。 |
| 0.62〜0.80 秒 | ヨークが回ってヘッドが画面の中心を向く。小さく 2回揺れて止まる。肘のノブが少し回る。 |
| 0.80〜0.90 秒 | レンズの LED が点く（2回ちらついてから点灯）。 |

- 光の筋（ビーム）はゲーム側（今の 2D のスポットライト）で描く。モデルが光るのはレンズの LED の円盤だけ。
- LED の色は場面ごとに変わる（白・赤・青・紫）。ゲーム側の `drawLampStore` と同じ 4色。
- 引っ込む動きは逆の順番で、速く（約 0.5 秒）。最後にふたがパタンと閉じる。
- 待機中は、ヘッドがゆっくり首を振る（ヨーク ±6°、周期 3秒）。

## 7. Codex への画像生成の依頼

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
| ふたの外側 | 画面の縁の色に合わせる | 0.5 | 0.45 | |

## 9. モデリングの決まり

- 1台あたり 15,000 三角形以内（4台同時に表示するため）。ノブのギザや放熱の溝はノーマルマップで表してもよい。
- 原点と各ボーンの付け根は関節の軸の中心に置く。スケールは適用済み（1,1,1）。
- 光る部分（LED の円盤）は別のマテリアルに分ける。ゲーム側で色と明るさを変えるため。
- テクスチャは最大 1024 px、WebP でも PNG でもよい（ゲームに入れる時に WebP に変換する）。
- 元のファイル（.blend）と Poly Haven 等からダウンロードした素材は `D:\asset-sources\gacha-app` に置き、Git に入れない。

## 10. ゲームへの入れ方（未決定）

次の 2つのどちらにするか、モデルが出来てから決める。

1. **Three.js でそのまま動かす（GLB で書き出し）**：LED の色、ヘッドの向き、4台の時間差をゲーム側で自由に変えられる。描画は少し重くなる。
2. **Blender で連番画像にする（WebP の連番かスプライトシート）**：軽い。ただし LED の色は 4色分の画像か、色を後から乗せる工夫が要る。

どちらの場合も Safari（iPhone）で表示できる形にする。透過の動画（WebM）は使わない。

## 11. 未決定・確認待ち

- Poly Haven「Desk Lamp Arm 01」（CC0、約 23MB）をアームの下地に使うか（ダウンロードにはオーナーの許可が要る）。
- 完成形（Codex の 2枚を見てオーナーが決める）。決まったら第2〜6章・第8〜9章を画像に合わせて直す。
- ゲームへの入れ方（第10章）。
