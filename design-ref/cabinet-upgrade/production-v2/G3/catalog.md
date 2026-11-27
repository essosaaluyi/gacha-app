# G3 仕上げカタログ

Claude外装修正1・案AのBlender材質を抽出。数値はフレーム1のシェーダー値。HEXは線形値からsRGBに変換。透過ウェイト・EmissionはBlenderのパラメーターで、可視光透過率・ルーメンの実測ではない。
仕上げはv11で確認。現試作と差が残る箇所は [主な差分](../README.md) と [照明](../M3/lighting.md)。

| 材質 | 部品 | 色 HEX | つや | Roughness | Metallic | Transmission Weight | IOR | Emission（色・相対強度） |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Battle aperture ∣ replaceable review image | G5 | #000000 | 半光沢 | 0.37 | 0 | 0 | 1.5 | 画像 × 1.12 |
| Bezel ∣ polished silver | P02 / P02-TOP / P02-SPOT / P03 / P04 / P05-L / P05-R | #DFE4EA | 光沢〜半光沢 | 0.1 | 1 | 0 | 1.5 | 0 |
| Bezel ∣ satin silver side | P02-TOP / P02-SPOT / P03 / P04 | #B3BCC6 | 光沢〜半光沢 | 0.24 | 0.95 | 0 | 1.5 | 0 |
| Black powder coating | P06 / P07 / P10 | #131923 | 半光沢 | 0.31 | 0.24 | 0 | 1.5 | 0 |
| Black rubber / brush seal | P02 | #050608 | つや消し | 0.78 | 0 | 0 | 1.5 | 0 |
| Card ∣ label band | P11 | #05070A | 半光沢 | 0.3 | 0.2 | 0 | 1.5 | 0 |
| Card ∣ label ink | P11 | #F5FBFF | 光沢〜半光沢 | 0.24 | 0 | 0 | 1.5 | #F5FBFF × 3 |
| Card back | P11 | #FFFFFF（テクスチャ入力） | 半光沢 | 0.37 | 0 | 0 | 1.5 | 画像 × 0.09 |
| Card carrier ∣ pale silver gold | P11 | #C8AC74 | 光沢〜半光沢 | 0.23 | 0.71 | 0 | 1.5 | 0 |
| Chrome ∣ mirror | P04 | #F4F7FA | 強光沢 | 0.04 | 1 | 0 | 1.5 | 0 |
| DRAW ∣ knurled black | P04 | #15181C | 半光沢 | 0.32 | 0.75 | 0 | 1.5 | 0 |
| DRAW ∣ ring light | P04 | #6FE6FF | 光沢〜半光沢 | 0.24 | 0 | 0 | 1.5 | #6FE6FF × 2.4 |
| DRAW ∣ smoked glass cap | P04 | #8E99A6 | 強光沢 | 0.02 | 0 | 1 | 1.5 | 0 |
| Fastener ∣ bright nickel | P02 / P04 | #D4D8DD | 光沢〜半光沢 | 0.18 | 1 | 0 | 1.5 | 0 |
| Garage pocket ∣ matte black flock | P02 | #030405 | つや消し | 0.92 | 0 | 0 | 1.5 | 0 |
| Gasket ∣ black rubber | P02 / P03 / P04 | #040506 | つや消し | 0.55 | 0 | 0 | 1.5 | 0 |
| Graphite anodised frame | P01 / P08 | #1B2028 | 半光沢 | 0.36 | 0.55 | 0 | 1.5 | 0 |
| Ink ∣ white print | P03 / P04 | #F4F6F5 | 光沢〜半光沢 | 0.24 | 0 | 0 | 1.5 | #F4F6F5 × 0.35 |
| Left lower LED | P05-L | #27C2FF | 光沢〜半光沢 | 0.24 | 0 | 0 | 1.5 | #27C2FF × 4.8 |
| Light seal ∣ graphite rubber | P01 / P05-L / P05-R / P11 / P13 | #07101A | つや消し | 0.59 | 0 | 0 | 1.5 | 0 |
| Machined silver | P06 / P07 / P10 | #E8F0F7 | 光沢〜半光沢 | 0.13 | 0.93 | 0 | 1.5 | 0 |
| Outcome ∣ Attack | P11 | #FFFFFF（テクスチャ入力） | 半光沢 | 0.37 | 0 | 0 | 1.5 | 画像 × 0.35 |
| Outcome ∣ Chance | P11 | #FFFFFF（テクスチャ入力） | 半光沢 | 0.37 | 0 | 0 | 1.5 | 画像 × 0.35 |
| Outcome ∣ Reply | P11 | #FFFFFF（テクスチャ入力） | 半光沢 | 0.37 | 0 | 0 | 1.5 | 画像 × 0.35 |
| Panel ∣ black gloss | P02-TOP / P02-SPOT / P03 / P04 | #07090D | 光沢〜半光沢 | 0.2 | 0.15 | 0 | 1.5 | 0 |
| Panel ∣ graphite | P02 / P04 | #151A21 | 半光沢 | 0.3 | 0.55 | 0 | 1.5 | 0 |
| Plate ∣ white enamel | P04 | #EEF3F7 | 光沢〜半光沢 | 0.22 | 0 | 0 | 1.5 | 0 |
| Porcelain white ∣ satin enamel | P01 / P05-L / P05-R / P06 / P14 | #EEEEF0 | 光沢〜半光沢 | 0.255 | 0 | 0 | 1.5 | 0 |
| Reader ∣ clear cover | P03 | #FFFFFF | 強光沢 | 0.01 | 0 | 1 | 1.2 | 0 |
| Reader ∣ edge light | P03 | #35D8FF | 光沢〜半光沢 | 0.24 | 0 | 0 | 1.5 | #35D8FF × 3.2 |
| Reader ∣ player card | P03 | #FFFFFF（テクスチャ入力） | つや消し | 0.55 | 0 | 0 | 1.5 | 画像 × 1.1 |
| Removable fasteners | P05-L / P05-R / P08 / P10 / P13 | #D8D9DD | 光沢〜半光沢 | 0.18 | 0.88 | 0 | 1.5 | 0 |
| Right lower LED | P05-R | #27C2FF | 光沢〜半光沢 | 0.24 | 0 | 0 | 1.5 | #27C2FF × 4.8 |
| Satin stainless steel | P01 / P05-L / P05-R / P06 / P07 / P10 / P13 | #ACB9C7 | 光沢〜半光沢 | 0.22 | 0.83 | 0 | 1.5 | 0 |
| Seam ∣ shadow groove | P02 | #07090C | つや消し | 0.65 | 0 | 0 | 1.5 | 0 |
| Shell ∣ porcelain white satin | P02 / P14 | #EEF0F3 | 半光沢 | 0.3 | 0 | 0 | 1.5 | 0 |
| Socket frame ∣ chrome | P08 / P10 / P11 / P12 | #EEF2F6 | 強光沢 | 0.06 | 1 | 0 | 1.5 | 0 |
| Socket frame ∣ dark inner return | P10 | #11151B | 半光沢 | 0.3 | 0.6 | 0 | 1.5 | 0 |
| Socket inner walls | P10 | #202630 | 半光沢 | 0.34 | 0.52 | 0 | 1.5 | 0 |
| Spot ∣ lens | P02-SPOT | #FFF4DC | 光沢〜半光沢 | 0.24 | 0 | 0 | 1.5 | #FFF4DC × 2.2 |
| Table ∣ brushed steel carrier | P08 | #56616E | 半光沢 | 0.3 | 0.9 | 0 | 1.5 | 0 |
| Table ∣ smoked glass top | P09 | #6F7C8A | 強光沢 | 0.035 | 0 | 0.92 | 1.5 | 0 |
| Target bar ∣ dark recess | P12 | #0A0D11 | 半光沢 | 0.35 | 0.4 | 0 | 1.5 | 0 |
| Target_C ∣ diffuser | P12 | #FFAE35 | 光沢〜半光沢 | 0.24 | 0 | 0 | 1.5 | #FFAE35 × 10 |
| Target_L ∣ diffuser | P12 | #38D6FF | 光沢〜半光沢 | 0.24 | 0 | 0 | 1.5 | #38D6FF × 6 |
| Target_R ∣ diffuser | P12 | #38D6FF | 光沢〜半光沢 | 0.24 | 0 | 0 | 1.5 | #38D6FF × 6 |
| Trace ∣ amber | P09 | #FFC354 | 光沢〜半光沢 | 0.24 | 0 | 0 | 1.5 | #FFC354 × 1.1 |
| Trace ∣ cyan | P09 | #35D8FF | 光沢〜半光沢 | 0.24 | 0 | 0 | 1.5 | #35D8FF × 1.1 |
| Trace ∣ green | P09 | #5FFF91 | 光沢〜半光沢 | 0.24 | 0 | 0 | 1.5 | #5FFF91 × 1.1 |
| Trace ∣ violet | P09 | #B07BFF | 光沢〜半光沢 | 0.24 | 0 | 0 | 1.5 | #B07BFF × 1.1 |
| Trace pulse ∣ amber | P09 | #FFC354 | 光沢〜半光沢 | 0.24 | 0 | 0 | 1.5 | #FFC354 × 9 |
| Trace pulse ∣ cyan | P09 | #35D8FF | 光沢〜半光沢 | 0.24 | 0 | 0 | 1.5 | #35D8FF × 9 |
| Trace pulse ∣ green | P09 | #5FFF91 | 光沢〜半光沢 | 0.24 | 0 | 0 | 1.5 | #5FFF91 × 9 |
| Trace pulse ∣ violet | P09 | #B07BFF | 光沢〜半光沢 | 0.24 | 0 | 0 | 1.5 | #B07BFF × 9 |
| Wing cover ∣ rounded edge | P05-L / P05-R | #EAF6FF | 強光沢 | 0.02 | 0 | 1 | 1.45 | 0 |
| Wing L ∣ v11 print + backlight | P05-L | #FFFFFF（テクスチャ入力） | 半光沢 | 0.45 | 0 | 0 | 1.5 | 画像 × 1.4 |
| Wing R ∣ v11 print + backlight | P05-R | #FFFFFF（テクスチャ入力） | 半光沢 | 0.45 | 0 | 0 | 1.5 | 画像 × 1.4 |
| Wings ∣ clear hard-coat optical plastic | P05-L / P05-R | #F8FCFF | 強光沢 | 0.015 | 0 | 1 | 1.2 | 0 |
