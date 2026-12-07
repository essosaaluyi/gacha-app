# R1の2Dアニメーション制作

## 試写

- [専用プレビュー](http://127.0.0.1:3000/r1-rig-preview) で原画と9.6秒の待機モーションを並べて確認できる。バトル背景は現行ループ動画のポスター。ゲーム内サイズでは、筐体の表示枠と現在のR1配置設定を使う。
- [実バトル](http://127.0.0.1:3000/battle?start=summon&ally=R1&enemy=1&r1-rig=1) で **BATTLE START** → 必要なら **SKIP** → 手札先頭のR1を召喚する。キーボードではR1の手札で **Shift+Enter** → **Yes 召喚する**。召喚完了後にR1だけがRigby2Dへ切り替わる。`start=summon` は既設の開発用入口。`r1-rig=1` は通常バトルでR1を選んだ場合にも使える。
- `tools/rigby2d/projects/r1-idle.v1.rigby` は画像を同梱したRigby2D原本。エディターで開き、Animateで `idle` を選ぶ。元の連番は通常表示と読み込み失敗時の表示に使う。

## Windowsで再現

必要なものはGit、Node.js 20以降、Windows x64のWebView2。原画分割を再実行する場合はPython 3.11も使う。この端末ではBlender同梱のPythonを利用した。エディター、CLI、MCP、PixiJSランタイムはRigby2D **0.6.2**（ソース `5ff5936`）に固定した。作者のライセンスはMITまたはApache-2.0。エディターはリリースのSHA-256で照合したポータブル版を使う。バイナリの実行にはWindowsの環境に応じたWebView2が必要。 [配布元](https://github.com/jaisurya-dev-art/rigby2d/releases/tag/v0.6.2) · [導入手順](https://rigby2d.com/docs/installation.html)

```powershell
./tools/rigby2d/setup.ps1 -RegisterMcp
node tools/rigby2d/smoke.mjs
$rigbyHome = Join-Path $env:LOCALAPPDATA 'GachaBattle/Rigby2D/v0.6.2'
$rigby = Join-Path $rigbyHome 'source/bin/rigby.js'
node $rigby inspect tools/rigby2d/projects/r1-idle.v1.rigby
node $rigby validate tools/rigby2d/projects/r1-idle.v1.rigby
```

セットアップはユーザー領域にポータブル版・ソース・CLI依存を用意する。`-RegisterMcp` はCodexに `rigby2d` を登録し、ファイル操作の対象をこのリポジトリの `outputs/rigby2d/` に限定する。Codexで操作するときは編集元をそのフォルダーにコピーする。登録済みサーバーの反映には新しいセッションを使う。公式サンプルMammothでは標準入出力で接続し、ツール一覧取得、ボーン追加、アニメーションと回転キーの追加、ポーズ評価、構造検証を実行した。CLIでも同じ操作群を呼び出せる。 [MCP](https://rigby2d.com/docs/mcp.html) · [CLI](https://rigby2d.com/docs/cli.html)

```powershell
$python = 'C:/Program Files/Blender Foundation/Blender 5.0/5.0/python/bin/python.exe'
& $python -m pip install --target outputs/rigby2d/python -r tools/rigby2d/requirements.txt
$env:PYTHONPATH = (Resolve-Path outputs/rigby2d/python).Path
./tools/rigby2d/rebuild-r1.ps1 -Python $python
```

上の再生成は現行バトルの `idle.v2/0000.webp`（1112×834）を読み、`outputs/rigby2d/r1-build` に切り出しPNG、編集原本、ゲーム用JSONとアトラスを生成する。原画のSHA-256は `262f6ff5bd1c95e1776239bdf228099dec8af733a5f9c0f846078feacfd7ebc4`。2026-12-04の別アングルは採用待ちのため、今回の原画はゲーム採用済みのものを選んだ。

## リグと書き出し

- 三つ子それぞれに腰、胸、首、頭、顔横のひれ、背びれ、腿、前脚2本、接地ターゲットを用意。1つの頂点に最大4ボーンのウェイトを設定し、輪郭付近だけメッシュを残した。3つの前脚IKが接地を支え、3つのばね制約が顔横のひれを追従させる。
- 5スロットの描画順は籠奥・左・中央・右・籠手前。透過輪郭を残し、首が動いて見える空隙と籠に隠れていた狭い範囲を近接画素で補完した。目の閉じ絵は元の表情と輪郭に合わせ、同じメッシュを使う切替用画像とした。
- 呼吸の周期と位相、頭の警戒動作、まばたきの間隔を三つ子ごとに設定した。現行の待機構図では翼膜・尾・遠側の脚・口の内部が見えないため、独立した絵とモーションは未制作。別アングルや大きな動作には、見えない側の絵を含むレイヤー原画が必要。
- 4.2形式のJSONとロスレスPNGアトラスを、Rigby2D公式の `@rigby2d/pixi-js` 0.6.2で描画。4.3再読込の完全一致チェックに警告があり、0.6.2の `.skel` は今回使う物理mixに対応していない。Mammothでも一部のIK設定がバイナリ化できなかった。 [ランタイム](https://rigby2d.com/docs/runtimes.html) · [ファイル形式](https://rigby2d.com/docs/runtime-spec.html)
- 実験用の透過キャンバスを既存R1の表示枠に挿入し、準備完了まで従来画像を維持する。通常のバトルURLでは実験のアセットや描画器を読み込まない。読み込みやWebGLに失敗した場合はWebP連番で表示する。

編集は `.rigby` 原本を版として保存する。次のアセットは `v2` など新しいベース名で、JSON・アトラス・PNGをまとめて書き出し、その名前を `components/battle/rigby/r1Assets.ts` に反映する。原画から作り直すときだけ `build_r1.py` を使う。エディターで調整した制作版からは直接 `rigby export` を使う。

## Spine Professionalとの比較

| 観点 | 今回確認できたこと | 次に必要な確認 |
| --- | --- | --- |
| 機能 | ボーン、ウェイト付きメッシュ、2ボーンIK、物理、切り替えスロット、編集原本、Webへの書き出し。 | 多方向の攻撃素材、スキンの運用、大規模リグ、バージョン更新時の互換性。 |
| 品質 | 採用済み原画を維持し、現行バトル上で三つ子が異なるタイミングで動く。 | ファントムパレード級の目標には、描き足しを含む別角度の全身リグ、モーションのレビューと追加制作が必要。今回の計測・試写は待機と可視パーツが対象。 |
| 制作効率 | MCP編集、CLI、エディターと共通のPython API、再生成スクリプトを使える。 | 原画の境界指定と隠れ面の作画には手作業が残る。複数体で工数を計測してからAutoRigやリターゲットの得失を判断する。 |

同じドラゴン系では部位名と制御の階層を再利用し、別の輪郭・関節位置・ウェイトを与える。口パクや攻撃、被弾、勝敗は同じ原本に別のアニメーションとして追加し、表示側で既存の演出状態を受け取って切り替える形を想定している。 [Rigby2Dの比較資料](https://rigby2d.com/vs/spine/) · [Spineの機能一覧](https://esotericsoftware.com/spine-features)

## 検証結果

- Windows版エディターがRTX 3060で原本をPNGにレンダー。公式ランタイムを60Hzで3周評価し、境界の前後1フレームで頭の位置差は最大0.11原画ピクセル。前脚のIKターゲットに対する最大誤差は0.09原画ピクセル。三つ子のまばたきと、1,060頂点・1,842三角形のウェイトを照合した。
- 共有開発サーバーのEdgeで、実際の手札・召喚・敵との対峙、停止と速度変更、オーバーレイ、アセット取得失敗時の原画表示を確認。通常バトルでは実験用アセットへのリクエストは0件。対象ファイルのLintは既存の画像警告4件、別フォルダーに展開した本番ビルドは成功。
- Edgeの実バトルで300フレームを計測した一例では、Rigby2D表示で平均60.0fps、従来連番で59.1fps。DevToolsのページ全体のJSヒープ使用量はそれぞれ約37.3MiBと26.7MiB。画像等の転送前のファイル合計は実験用の3ファイルが1.51MB、現行待機連番94枚が9.98MB。ランタイムJSと読み込み中の連番はこの合計の対象外。RGBA換算でアトラス1枚は8MiB。GPUを含む総メモリは未計測。
- iPhone 15相当のWindows WebKitで、専用プレビューと、実バトルでの召喚・Rigby2D描画を確認。60フレームの比較では実バトル全体の描画がRigby2Dで約2.3fps、従来連番で約2.4fpsだった。この環境での専用プレビューは約14fps。iPhone実機のフレームレートとメモリは未確認。
