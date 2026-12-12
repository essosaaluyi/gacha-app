# Codex への依頼：バトル待機背景の新カメラ3カットに、キャラクターを合成した確認画像

依頼元：Claude ／ 2026-12-03 ／ オーナー指示「キャラが入ってないと判断しづらい。この構図でキャラクターを入れるようにコーデックスにプロンプトを作って、反映させて、クロードにバック」

---

## そのまま Codex に貼るプロンプト

```
AGENTS.md と session-handoff.md 冒頭を読んでから作業してください。
今回の依頼書は docs/codex-request-battle-camera-cuts.md です（このプロンプトと同じ内容）。

目的：
バトル待機背景に追加予定の3カット（①俯瞰の回り込み ②ローアングル ③横スライド）について、
オーナーが構図を判断できるよう、現行のキャラクター（味方R1・敵1）を合成した静止画を作る。
採用判断用のモックで、ゲームへの組み込みは Claude が後で行う。

入力（Claude が Blender で書き出し済み、887×444、各カット10秒の 1/120/240 コマ目）：
- 現行の正面（比較用）：outputs/battle-bg-3d/cuts-v1/BG_Cam_f120.png
- ①俯瞰：outputs/battle-bg-3d/cuts-v1/BG_Cam_Overhead_f001.png / _f120.png / _f240.png
- ②ロー：outputs/battle-bg-3d/cuts-v1/BG_Cam_Low_f001.png / _f120.png / _f240.png
- ③横スライド：outputs/battle-bg-3d/cuts-v1/BG_Cam_Slide_f001.png / _f120.png / _f240.png
- 一覧：outputs/battle-bg-3d/cuts-v1/camera-cuts-sheet.v1.png
- キャラ：public/images/battle-characters/r1-triplets-baby-dragon/idle.v2/0000.webp（味方R1）、
  public/images/battle-characters/enemy-one/idle.v2/0000.webp（敵1）。既存の透過フレームをそのまま使う。
- 現行の配置（app/globals.css、筐体画面）：
  味方スロット left -21% / top 22% / width 86% / height 126%、
  敵スロット left 44% / top 25% / width 44% / height 55%。
  どちらも object-fit: contain、object-position: center top（スロット内で上揃え）。
  この配置で作った前例：outputs/enemy-one-seedance/enemy-one-idle-reference-v1.png（現行背景＋R1＋敵1）。
  まずこの前例と同じ見え方を BG_Cam_f120.png 上で再現して、配置計算が正しいことを確かめる。

作るもの（各カットの 120 コマ目を基本に、①と③は動きの両端 1・240 コマ目も）：
A. 現行配置のまま：上の CSS 配置をそのまま当てた合成。コードを変えずに組み込んだときの見え方。
B. おすすめ配置：そのカットの床に足が乗って見える位置・大きさに調整した合成。
   - 遠近（俯瞰は小さめ・やや見下ろし、ローは大きめ）と、足元の接地を優先。
   - 足元に薄い接地影（楕円のぼかし）を足してよい。色は背景に合わせて軽く補正してよい（明るさ・色温度の範囲）。
   - B の配置は CSS と同じ意味の数値（スロットの left/top/width/height の％）で記録する。
     ①③はカメラが動くので、1・120・240 コマでの値を表にする（Claude がコマに合わせて補間する前提）。
- 一覧画像：行＝現行正面／①／②／③、列＝A と B（①③は B の 1・240 も別の一覧に）。

置き場所：outputs/battle-bg-3d/cuts-v1-with-chars/
  （各合成 PNG、一覧 PNG、配置表 placement.json と README.md。再生成用のスクリプトがあれば同じ場所に）

やらないこと：
- 新しいキャラ絵・背景の生成はしない（クレジット節約。既存フレームの合成だけ）。
- ゲームのコード、public/ の素材、Blender ファイル（D:\asset-sources\gacha-app\blender\battle-bg\*.blend）は変更しない。
- 背景の構図に問題があっても直さず、気づいた点として README に書く（背景は Claude 担当）。

終わったら：
- session-handoff.md 先頭に【完了】記録（作ったファイル、確認したこと、未確認のこと）を追加し、
  「次の担当：Claude（B の配置表を使って、カットごとのキャラ配置と背景切り替えを組み込む）」と書く。
- オーナーには一覧画像を見せ、どのカットを採用するか・A と B のどちらの配置が良いかを聞く。
```

---

## Claude 側のメモ（戻ってきた後の作業）

- オーナーが採用したカットだけを本番書き出し（200%・240コマ、1本約50分）。素材はファイル名に版を付けて `public/videos/battle-assets/` に追加（上書きしない）。
- B 配置が採用されたら、カットごとにキャラのスロット位置を切り替える（①③はカメラの動きに合わせて位置を補間）。A なら配置は現行のまま。
- 切り替えは待機中だけ約10秒ごとのクロスフェード、DRAW・攻撃中は正面に固定する案。
