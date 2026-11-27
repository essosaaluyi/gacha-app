# G5 承認v11の分解

[色分け PNG](v11-layers.png) · [SVG](v11-layer-drawing.svg) · [画面の原寸PNG](v11-battle-aperture.png)

| 色 | 実装する層 | 内訳 |
|---|---|---|
| 水色 1 | 筐体・固定3D | 外装、画面ガスケットと銀枠、4灯、読取器とカバー、DRAWリングとガラス、表示窓・蓋・枠、翼、天板とソケット |
| 緑 2 | ゲーム表示 | 戦場とキャラクターはPixi／Canvas。ラウンドとカウンタ、可変数値、AUTOの状態、ログ、ヒット領域、カード情報はライブのUI |
| 黄 3 | 試写合成 | v11右下の手札は構図の合成。ライブの手札は画面端に最大3枚。筐体に置く固定トレーにしない。 |

DRAWやPLAYER CARD、CARD OUTLETの固定表示は印刷またはガラス裏の表示として維持。DATA COUNTERとAUTOの外枠は3Dで、ラベル／状態／ヒット領域の同期はライブUI。読取器のカードは差し替えられるテクスチャ。上段のピル、ラウンドのトラック、ログ窓は3Dの外形とし、文字・発光インジケーターはライブで更新できるようにする。

## 文字と色の目安

サイズは外装修正1の1920×1080試写での設定。実装側の表示内容や数字は既存ゲームから受け取る。

| 部位 | 試写の文字 | フォント・サイズ・色 |
|---|---|---|
| 固定 P03 | PLAYER CARD、CARD OUTLET | Segoe UI Semibold、15px、#F4F6F5 |
| 固定 P04 | DRAW | Segoe UI Bold、30px、#F4F6F5。ガラスキャップの下。 |
| 上段ライブ | QUIT GAME、TOTAL、BATTLE +12、1〜5、EXTRA 1、001 G | Segoe UI Bold。QUITは17px #FF526B、得点とカウンタの数字は22px #EEF4FA〜#FFFFFF、ラウンドは19px #EDF5FA、EXTRAは13px #FFE273。 |
| 操作部ライブ | DATA COUNTER、AUTO、OFF、ON | Segoe UI Bold。DATAは16px #171D24、AUTOと状態は14px #F0F3F7、非選択OFFは #939EAA。 |
| ログのライブ表示 | Battle Initialized、Draw Cost、Draw / Target Slot | Consolas Bold、13px。開始は #FFCF4D、続くログは #4CEBF4。 |

`v11-battle-aperture.png` は承認v11の左302・上83から1067×533pxを画素そのままで切り出した。角の灯具や画面上の焼き込みを含む。合成前の原本は確認できなかった。[現行ゲームの背景候補](live-background-candidate.webp) は別資料。画面の一致を検証するときは原寸切り出しを使う。
