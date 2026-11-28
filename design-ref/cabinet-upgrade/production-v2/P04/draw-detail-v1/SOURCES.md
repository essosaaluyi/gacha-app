# 出典と実物資料

- [オーナー添付のDRAW接写](owner-draw-reference.png)。外観、層の順序、幅の比、反射の基準。生成されたコンセプトで、実物の品番や寸法は未確認。
- [Claude外装修正5の撮影12](ext5-draw-close-34.png)。現行比較用。出典は `outputs/cabinet-a-claude/ext5/review/captures/12-draw-close-34.png` と同階層の測定表。取付は `tools/blender/cab_a_shell.py` の `build_draw`。
- 多方向レンダーと図面はCodexの制作案。`spec.json` の幾何から作成。正面・斜め・裏は同じ3D形状。完成時の質感は添付を基準に評価する。

## 実物部品から参照する箇所

| メーカー資料 | 参照する構成 |
|---|---|
| [EAO 82-6552.1124 製品](https://www.eao.com/component/82-6552.1124/en/illuminated-push-button-22mmsilvercontact) · [製品PDF](https://farnell.eao.com/api/action/component/datasheet?lang=en&objectID=82-6552.1124) | 金属ベゼル、青リング、モーメンタリ押し込み、裏側の取付と寸法図。ローカル同梱 `vendor/EAO-82-6552.1124.pdf`（5ページ）。 |
| [ELESA IZP製品](https://www.elesa.com/en/elesab2bstoreus/Control-elements--Control-knurled-knobs--IZP-K) · [図面PDF](https://www.elesa.com/siteassets/PDF/PDF_FI/IZP..pdf) | 黒い樹脂の指掛かり、外周の滑らかな上下、素材と外形の図。ローカル同梱 `vendor/ELESA-IZP.pdf`（2ページ）。製品は回すノブ。DRAWでは外周の仕上げを参照する。 |
| [SCHURTER MSM II PDF](https://www.schurter.com/en/datasheet/typ_MSM_II.pdf) · [消灯でも暗い導光環の実例](https://www.schurter.com/en/news/new-design-line-of-switches) | モーメンタリ・金属ベゼル・回り止め・消灯時の暗い導光材。外部リンク。 |
| [VCC Light Pipe Design Guide](https://vcc.co/light-pipe-design-guide/) · [LEDiL Lightguides](https://www.ledil.com/product-landing/lightguides/) | LEDを隠し、導光と出射面を分離する例。環の幅やLED数はこのDRAW用に設定した。 |

メーカーPDFは配布元の原本をローカル受け渡しZIPに同梱。資料の権利は各社に帰属。製品の寸法値はmmで、筐体のCG尺度とは別。ゲームへの取り込みに使う形状は本資料の図面から作る。
