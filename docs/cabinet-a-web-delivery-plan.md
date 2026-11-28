# A筐体を Web のゲームに載せる方式（調査と提案）

2026-11-27、Claude。オーナー指示：「いちばんリアルで、パフォーマンスを損なわない設定・形式を調べて、やってほしい」。

## 結論：止まっている部分は「Cycles で描いた絵」、動く部分だけ「Three.js で実時間に描く」
- ゲームのカメラは固定されている。画面の開口は (330,88) 1250×618 から動かない。カメラが動かないので、筐体の大部分は毎フレーム描き直す必要がない。
- **止まっている部分**：白い外装、くぼみの銀、翼、読取器、上段、下の土台、ドラムと横棒など。
  - Blender の Cycles で、ゲームのカメラから1枚の絵として書き出す。
  - 実行時は画像を1枚置くだけなので、GPU の負担はほぼ 0 で、見た目はいちばんリアルになる。
- **動く部分**：天板の傾き、3枚のカードの反転、DRAW の押し込み、スポットアーム、アクチュエーターだけ。
  - Three.js で描き、Blender と同じカメラ（同じ画角・同じ位置）に合わせる。
  - プロジェクトには、Three.js の DRAW ボタン（`lib/button-3d`）と 3D カードの試作（`app/card-3d-lab`）がすでにある。
- **画面の上に重ねる文字**：今の DOM のまま重ねる（G5 の分担どおり）。

## 形式と設定
| 対象 | 形式・設定 | 理由 |
|---|---|---|
| 背景の絵（筐体） | Cycles で描く。1920×1080 と 2560×1440 の2種類（iPhone の高精細画面用）。AVIF を基本にし、WebP も用意する。ファイル名には版を付ける（`cabinet-a.bg.v1.avif`） | Safari でも表示できる。immutable キャッシュの決まり（同じ名前で上書きしない）に合わせる |
| 光り方の差分 | 翼の点灯・消灯、ターゲットバー、回路の光は、別の透過 WebP として重ね、明るさを加算する | 光の状態を、絵を描き直さずに切り替えられる |
| 動く部品の形 | glTF（.glb）。形は meshopt で圧縮する | 展開が速く、アニメーションと相性がよい（Draco は小さいが、展開が遅い） |
| 動く部品の材質 | PBR の材質に、Cycles で焼き込んだ陰影（AO と柔らかい光）を付ける。反射は M3 の HDRI を PMREM で使う | 実時間の光の計算を軽くしながら、背景の絵と同じ光り方にそろえる |
| 動く部品のテクスチャ | KTX2：色は ETC1S、法線は UASTC。最大 1024px | GPU のメモリを小さくできる。モバイルでの展開時間は実機で計測する |
| ガラス | Three.js の透過（transmission）は使わない。半透明と、縁の反射の合成で表す | transmission は、いちばん重い材質。一部の端末では表示されない例もある |
| カードの絵 | 既存の 600×900 WebP をそのまま貼る | もう 2:3 なので、新しい素材は要らない |

## 重ね合わせの注意
- 背景の絵からは、動く部品を抜いておく（Blender のホールドアウト）。
- 天板の影は、止まっている位置の分を背景に焼き込む。傾けたときは、近似で許す。
- 天板は翼や土台より手前にあるので、「背景の絵 → 動く部品 → DOM の文字」の順に描くだけでよい。
- 前に出ているものとして、スポットアームの上腕は Three.js 側で描く。
- カメラの合わせ方：Blender の `Cam_Game` から、焦点距離・センサー・位置をそのまま書き出し、Three.js の PerspectiveCamera に移す。

## 進め方の案（オーナーの承認後）
1. Blender から、背景の絵（ホールドアウト付き）、光の差分、動く部品の .glb（焼き込み付き）を書き出すスクリプトを作る。
2. 圧縮ツール（gltf-transform の meshopt と KTX2）を入れる。npm のパッケージを足すので、許可が必要。
3. 試作のページで、ゲームの開口とずれがないこと、iPhone Safari で 60fps 近く出ることを確かめる。そのあとで、本番の画面に組み込む。

## 参考
- [Choosing texture formats for WebGL and WebGPU applications（Don McCurdy）](https://www.donmccurdy.com/2024/02/11/web-texture-formats/)
- [glTF compression: Draco / meshopt / KTX2](https://jvinhit.github.io/blog/threejs-16-gltf-compression-draco-meshopt-ktx2/)
- [How to bake lighting for web](https://www.svilenkovic.com/3d/how-to-bake-lighting-for-web)
- [MeshPhysicalMaterial の重さ（three.js forum）](https://discourse.threejs.org/t/meshphysicalmaterial-can-i-measure-how-much-more-expensive-it-is/60398)
- [transmission が一部の Android で表示されない（three.js forum）](https://discourse.threejs.org/t/transmission-of-meshphysicalmaterial-doesnt-work-on-some-android-devices/28836)
- [事前に描いた背景と、実時間の前景の組み合わせ（three.js forum）](https://discourse.threejs.org/t/three-js-mixed-360-groundedskybox-environment/87354)
