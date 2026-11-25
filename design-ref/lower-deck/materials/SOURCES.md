# 素材の出典・ライセンス・制作区分

2026-11-26。参照・制作向けの資料。ゲームへの採用・組み込みは未実施。実物写真と生成／手続き的素材を分ける。

## A：パネル

- A1-left/right-generated-native.v1.png：内蔵image_genによる生成、1254×1254。入力はプロジェクトの lower-cabinet-led-on-v2-source.png。元絵からの単純切り出しではなく再制作案。元のキャラ・構図との完全一致、採用承認は未確認。全文プロンプトは A-generation-prompts.txt。
- A1-left/right-print-redraw.v1.png：上記の中央を翼の縦横比で切り取り、Lanczos3で4096×2542へ補間。ネイティブ4Kの細部があるという意味ではない。原寸は別途保存。既存ゲーム画像は上書きしていない。
- A2-left/right-backlight.v1.png：A1から作った背面発光色の案。物理測定ではない。
- A3-left/right-led-band.v1.png・A4-left/right-outline.v1.png：v2 WING_OUTLINEから数式で作った白黒マスク。生成画像ではない。共通UVは A-uv-layout.json。v2の印刷面の内側ポリゴン基準UVとは違うので、そのまま貼って済ませない。
- A1-*-masked-preview：上記マスクを重ねたレビュー専用。
- A5-game-on/off.png：public/images/battle-ui/lower-cabinet-led-v3/ の既存2Dレビュー画像を複製。ゲーム内の既存の絵と消灯の見え方の参考。実物写真ではない。原制作物の外部ライセンスは不明、プロジェクト内参照。
- A6-lighting.md：現行CSSを読み取った設定と、未承認の光の提案。

## B：実物写真

写真は以下の著作者の実物撮影。JPEG等をPNGへ可逆デコード。トリミング・色調整・シャープ化なし。CC BY/CC BY-SAは著者名・ライセンス・リンクを維持する。ゲームのテクスチャへ直接貼るためではなく、材質・組み方の参照。元ページ側で以前に加工された履歴はあり得る。

| ローカルファイル | 著者 | ライセンス | 出典・条件 |
|---|---|---|---|
| [01-edge-lit.png](B1-acrylic/01-edge-lit.png) | Thatbrock (talk) | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0) | [元ページ](https://commons.wikimedia.org/wiki/File:Edge_lit.JPG)、PNG変換のみ |
| [02-edge-led-panel.png](B1-acrylic/02-edge-led-panel.png) | Cellbad | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0) | [元ページ](https://commons.wikimedia.org/wiki/File:Edge-lit_LED_Panel.jpg)、PNG変換のみ |
| [03-edge-backlight.png](B1-acrylic/03-edge-backlight.png) | Raimond Spekking | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0) | [元ページ](https://commons.wikimedia.org/wiki/File:Motorola_TFT_LED_Display_72014152001AA_-_part_of_the_backlight_edge-lit-1164.jpg)、PNG変換のみ |
| [04-drilled-led-hole.png](B1-acrylic/04-drilled-led-hole.png) | Renato.pierri | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0) | [元ページ](https://commons.wikimedia.org/wiki/File:Acrylic_drilling_a_hole_for_a_led.jpg)、PNG変換のみ |
| [01-table.png](B2-felt/01-table.png) | Kurt Kaiser | [CC0](http://creativecommons.org/publicdomain/zero/1.0/deed.en) | [元ページ](https://commons.wikimedia.org/wiki/File:Billiards_table_2.jpg)、PNG変換のみ |
| [02-table.png](B2-felt/02-table.png) | Kurt Kaiser | [CC0](http://creativecommons.org/publicdomain/zero/1.0/deed.en) | [元ページ](https://commons.wikimedia.org/wiki/File:Billiards_table_4.jpg)、PNG変換のみ |
| [03-room.png](B2-felt/03-room.png) | Moonik | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0) | [元ページ](https://commons.wikimedia.org/wiki/File:Ch%C3%A2teau_de_Malmaison_-_Salle_de_billard_001.jpg)、PNG変換のみ |
| [01-hinge-open.png](B3-brass/01-hinge-open.png) | Infrogmation of New Orleans | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0) | [元ページ](https://commons.wikimedia.org/wiki/File:Maple_St_HouseDetails_Brass_Hinge_Open.jpg)、PNG変換のみ |
| [02-hinge-closed.png](B3-brass/02-hinge-closed.png) | Infrogmation | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0) | [元ページ](https://commons.wikimedia.org/wiki/File:MapleSt_HouseDetails_Brass_Hinge_Closed_2_Carrollton,_New_Orleans.jpg)、PNG変換のみ |
| [03-hinge-knuckles.png](B3-brass/03-hinge-knuckles.png) | Infrogmation of New Orleans | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0) | [元ページ](https://commons.wikimedia.org/wiki/File:Carrollton_New_Orleans_hinge_brass_inside.jpg)、PNG変換のみ |
| [01-phillips-head.png](B4-fasteners/01-phillips-head.png) | en:User:Cburnett | [CC BY-SA 3.0](http://creativecommons.org/licenses/by-sa/3.0/) | [元ページ](https://commons.wikimedia.org/wiki/File:Phillips_screw_head.jpg)、PNG変換のみ |
| [02-phillips-screw.png](B4-fasteners/02-phillips-screw.png) | Ssawka at Polish Wikipedia | [CC BY-SA 3.0](http://creativecommons.org/licenses/by-sa/3.0/) | [元ページ](https://commons.wikimedia.org/wiki/File:Phillips_screw.jpg)、PNG変換のみ |
| [03-black-leather-closeup.png](B5-leather/03-black-leather-closeup.png) | Photos Public Domain (individual photographer unknown; site admin) | [Public domain](https://www.photos-public-domain.com/2012/01/11/black-leather-close-up-texture/) | [元ページ](https://www.photos-public-domain.com/2012/01/11/black-leather-close-up-texture/)、PNG変換のみ |
| [04-black-leather-texture.png](B5-leather/04-black-leather-texture.png) | Ian L | [CC0](https://creativecommons.org/publicdomain/zero/1.0/) | [元ページ](https://www.publicdomainpictures.net/en/view-image.php?image=49619&picture=black-leather-texture)、PNG変換のみ |
| [03-black-case-mesh.png](B6-coated-metal/03-black-case-mesh.png) | Photos Public Domain (individual photographer unknown; site admin) | [Public domain](https://www.photos-public-domain.com/2017/04/04/black-metal-with-holes-texture/) | [元ページ](https://www.photos-public-domain.com/2017/04/04/black-metal-with-holes-texture/)、PNG変換のみ |
| [04-black-painted-grid.png](B6-coated-metal/04-black-painted-grid.png) | Photos Public Domain (individual photographer unknown; site admin) | [Public domain](https://www.photos-public-domain.com/2012/04/11/black-metal-cross-grid-texture/) | [元ページ](https://www.photos-public-domain.com/2012/04/11/black-metal-cross-grid-texture/)、PNG変換のみ |
| [01-black-grain.png](B5-leather/01-black-grain.png) | W.carter | [CC0](http://creativecommons.org/publicdomain/zero/1.0/deed.en) | [元ページ](https://commons.wikimedia.org/wiki/File:Black_worn_leather_jacket_detail_1.jpg)、PNG変換のみ |
| [02-black-grain.png](B5-leather/02-black-grain.png) | W.carter | [CC0](http://creativecommons.org/publicdomain/zero/1.0/deed.en) | [元ページ](https://commons.wikimedia.org/wiki/File:Black_worn_leather_jacket_detail_3.jpg)、PNG変換のみ |
| [01-case.png](B6-coated-metal/01-case.png) | FASTILY | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0) | [元ページ](https://commons.wikimedia.org/wiki/File:Cooler_Master_Elite_Midnight_Black_Mini-ITX_Case_3_2019-02-16.jpg)、PNG変換のみ |
| [02-case.png](B6-coated-metal/02-case.png) | FASTILY | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0) | [元ページ](https://commons.wikimedia.org/wiki/File:Cooler_Master_Elite_Midnight_Black_Mini-ITX_Case_4_2019-02-16.jpg)、PNG変換のみ |

写真取得数：20。詳細メタデータと原画像URLは B-photo-sources.json。B-reference-notes.mdで用途と不足を区別。

B2-felt/04-green-felt-scan.png：実物の緑フェルトのスキャン、jbp4444、[Felt Backgrounds / OpenGameArt](https://opengameart.org/content/felt-backgrounds)、[CC0](https://creativecommons.org/publicdomain/zero/1.0/)。2048×2048。無加工スキャンとして配布されたJPEGをPNG化。原アーカイブは outputs/lower-deck-design/codex-material-review/felt.tar.gz。自動タイル用PBRではない。

## C：PBRとHDRI

ambientCGの配布素材は[CC0](https://docs.ambientcg.com/license/)。色・法線等のPNGは元ファイルを複製。制作方法は公式APIの各assetの値と[制作方法説明](https://docs.ambientcg.com/creation-methods/)で確認。下記のProceduralを実写スキャンとして扱わない。

| 納品フォルダ | 公式素材 | 制作方法 | 変更 |
|---|---|---|---|
| C1-felt | [Fabric034](https://ambientcg.com/a/Fabric034) | PBRApproximated | 2K PNGマップを無加工複製。色替えは未適用 |
| C2-leather | [Leather026](https://ambientcg.com/a/Leather026) | PBRProcedural | 2K PNGマップを無加工複製。色替えは未適用 |
| C3-brushed-metal | [Metal009](https://ambientcg.com/a/Metal009) | PBRProcedural | 2K PNGマップを無加工複製。色替えは未適用 |
| C4-coated-metal | [Metal027](https://ambientcg.com/a/Metal027) | PBRProcedural | 2K PNGマップを無加工複製。色替えは未適用 |
| C6-wear | [Metal048B](https://ambientcg.com/a/Metal048B) | PBRProcedural | 2K PNGマップを無加工複製。色替えは未適用 |

C5はC3を弱く使う材質案で、新規の実物素材ではない。C6は独立した指紋の二値マスクではなく、汚れが含まれる粗さマップ。

C7-studio/studio_small_09_2k.hdr：[Studio Small 09](https://polyhaven.com/a/studio_small_09)、Poly Haven（Sergej Majboroda、公式APIで照合）、[CC0](https://polyhaven.com/license)。2KのHDRを無加工保存。撮影したスタジオ環境をスティッチしたHDRIで、カジノ撮影ではない。技術情報は配布API https://api.polyhaven.com/files/studio_small_09 。

## D・E・F

- D1〜D4のSVG/PNG：Codexが既存CG座標と設計案から作った図。生成画像・実測図ではない。数値の承認状態はD-dimension-status.md。
- D5-v2-underside.png：Claudeのv2のレンダーを複製。写真ではない。元は outputs/lower-deck-design/blender-v2/stills/19-underside.png。
- E3-card-front-R1.png：既存 public/images/cards/player/R1/card.v2.webp をPNG化。E3-card-back.png：既存 public/images/cards/player/card-back-latest.png を複製。プロジェクト素材、第三者向けのライセンス指定は不明。
- E1/E2：承認済み外観の読取りを文章化。新しい印刷柄は作っていない。
- F1-comparison-redline.v1.png：Claudeの cmp-concept.png に依頼どおり赤い番号・線を加えたもの。撮影写真ではない。元画像の左右は、左＝承認済み生成外観、右＝Claudeのv2レンダー。指摘はCodexの目視。
- F2：照明比較の制作方針。実機での最終色・Safari性能は未確認。

## 採用しなかった参照元

Texturelabsは原素材の再配布・第三者への受け渡しに制約があるため取得していない。メーカーのアクリル資料はB-reference-notes.mdのURL参照に留め、再配布権を推測して写真を転載していない。

B-preview/ は一覧画面だけに使う縮小画像。原寸写真とは別保存で、原寸の写真は上表のパスにある。
