# P09 天板ガラスと発光回路

三穴は貫通。ガラス、走査線、暗い下層を分ける。回路は線半径0.0021、端子R0.0075、パルス別制御。実際の線配置は同梱トレース図。反射目標は青を帯びた鋼色、ガラスの穴やカード文字に発光が張り出さない。

**外形（X / Y / Z）** 2.3520 / 0.8920 / 0.0291 CG単位。
**座標基準** `Table_Impact`。上部フェイシア部品の図面では X＝右、Y＝外殻の内側、Z＝文字の上。天板部品は天板ローカル。
図面は同倍率の正投影と局所X中央の断面。細線には隠れた線が含まれる。複数の面を持つ部品は、網羅性のため外形の範囲と中心を表示する。
仕上げの[全材質表](../G3/catalog.md)にここで使用している材質名の設定がある。色の見え方と濃さの目標は[承認v11](../../mechanism-tilt-cradle.v11-socket-axis.png)を優先。

[寸法図SVG](drawing.svg) · [寸法図PNG](drawing.png) · [仕上げ見本](finishes.webp)

| メッシュ部品 | X / Y / Z 寸法 | 取付中心の参考座標 | 材質 |
|---|---|---|---|
| Table glass ∣ smoked, three open sockets | 2.3520 / 0.8920 / 0.0180 | 0.0000 / -0.6610 / 0.0200 | Table ∣ smoked glass top |
| Trace 0 cyan | 0.2070 / 0.7042 / 0.0042 | -0.9635 / -0.6800 / 0.0020 | Trace ∣ cyan |
| Trace 1 cyan | 0.4100 / 0.0342 / 0.0042 | -0.8250 / -1.0450 / 0.0020 | Trace ∣ cyan |
| Trace 2 violet | 0.3869 / 0.7492 / 0.0042 | -0.5665 / -0.6325 / 0.0020 | Trace ∣ violet |
| Trace 3 violet | 0.0042 / 0.4000 / 0.0042 | -0.3550 / -0.6600 / 0.0020 | Trace ∣ violet |
| Trace 4 amber | 0.3514 / 0.0387 / 0.0042 | 0.2157 / -0.2722 / 0.0020 | Trace ∣ amber |
| Trace 5 amber | 0.5100 / 0.0342 / 0.0042 | -0.0350 / -1.0200 / 0.0020 | Trace ∣ amber |
| Trace 6 amber | 0.3821 / 0.0421 / 0.0042 | 0.1089 / -1.0560 / 0.0020 | Trace ∣ amber |
| Trace 7 green | 0.6071 / 0.6720 / 0.0042 | 0.6764 / -0.7060 / 0.0020 | Trace ∣ green |
| Trace 8 green | 0.2071 / 0.6721 / 0.0042 | 0.9635 / -0.6440 / 0.0020 | Trace ∣ green |
| Trace 9 green | 0.1615 / 0.0336 / 0.0042 | 0.5007 / -0.3047 / 0.0020 | Trace ∣ green |
| Trace node | 0.0150 / 0.0150 / 0.0030 | -0.8600 / -0.3300 / 0.0020 | Trace pulse ∣ cyan |
| Trace node.001 | 0.0150 / 0.0150 / 0.0030 | -0.9800 / -1.0300 / 0.0020 | Trace pulse ∣ cyan |
| Trace node.002 | 0.0150 / 0.0150 / 0.0030 | -1.0300 / -1.0600 / 0.0020 | Trace pulse ∣ cyan |
| Trace node.003 | 0.0150 / 0.0150 / 0.0030 | -0.6200 / -1.0300 / 0.0020 | Trace pulse ∣ cyan |
| Trace node.004 | 0.0150 / 0.0150 / 0.0030 | -0.6200 / -0.2600 / 0.0020 | Trace pulse ∣ violet |
| Trace node.005 | 0.0150 / 0.0150 / 0.0030 | -0.7600 / -1.0050 / 0.0020 | Trace pulse ∣ violet |
| Trace node.006 | 0.0150 / 0.0150 / 0.0030 | -0.3550 / -0.4600 / 0.0020 | Trace pulse ∣ violet |
| Trace node.007 | 0.0150 / 0.0150 / 0.0030 | -0.3550 / -0.8600 / 0.0020 | Trace pulse ∣ violet |
| Trace node.008 | 0.0150 / 0.0150 / 0.0030 | 0.0400 / -0.2550 / 0.0020 | Trace pulse ∣ amber |
| Trace node.009 | 0.0150 / 0.0150 / 0.0030 | -0.2900 / -1.0350 / 0.0020 | Trace pulse ∣ amber |
| Trace node.010 | 0.0150 / 0.0150 / 0.0030 | 0.2200 / -1.0050 / 0.0020 | Trace pulse ∣ amber |
| Trace node.011 | 0.0150 / 0.0150 / 0.0030 | -0.0800 / -1.0350 / 0.0020 | Trace pulse ∣ amber |
| Trace node.012 | 0.0150 / 0.0150 / 0.0030 | 0.3000 / -1.0750 / 0.0020 | Trace pulse ∣ amber |
| Trace node.013 | 0.0150 / 0.0150 / 0.0030 | 0.3750 / -0.3700 / 0.0020 | Trace pulse ∣ green |
| Trace node.014 | 0.0150 / 0.0150 / 0.0030 | 0.9800 / -1.0100 / 0.0020 | Trace pulse ∣ green |
| Trace node.015 | 0.0150 / 0.0150 / 0.0030 | 0.8600 / -0.3100 / 0.0020 | Trace pulse ∣ green |
| Trace node.016 | 0.0150 / 0.0150 / 0.0030 | 1.0650 / -0.9800 / 0.0020 | Trace pulse ∣ green |
| Trace node.017 | 0.0150 / 0.0150 / 0.0030 | 0.4200 / -0.2900 / 0.0020 | Trace pulse ∣ green |
| Trace node.018 | 0.0150 / 0.0150 / 0.0030 | 0.5800 / -0.3200 / 0.0020 | Trace pulse ∣ green |
| Trace pulse 0 | 0.0060 / 0.0060 / 0.0040 | -0.8600 / -0.3300 / 0.0020 | Trace pulse ∣ cyan |
| Trace pulse 1 | 0.0060 / 0.0060 / 0.0040 | -1.0300 / -1.0600 / 0.0020 | Trace pulse ∣ cyan |
| Trace pulse 2 | 0.0060 / 0.0060 / 0.0040 | -0.6200 / -0.2600 / 0.0020 | Trace pulse ∣ violet |
| Trace pulse 3 | 0.0060 / 0.0060 / 0.0040 | -0.3550 / -0.4600 / 0.0020 | Trace pulse ∣ violet |
| Trace pulse 4 | 0.0060 / 0.0060 / 0.0040 | 0.0400 / -0.2550 / 0.0020 | Trace pulse ∣ amber |
| Trace pulse 5 | 0.0060 / 0.0060 / 0.0040 | -0.2900 / -1.0350 / 0.0020 | Trace pulse ∣ amber |
| Trace pulse 6 | 0.0060 / 0.0060 / 0.0040 | -0.0800 / -1.0350 / 0.0020 | Trace pulse ∣ amber |
| Trace pulse 7 | 0.0060 / 0.0060 / 0.0040 | 0.3750 / -0.3700 / 0.0020 | Trace pulse ∣ green |
| Trace pulse 8 | 0.0060 / 0.0060 / 0.0040 | 0.8600 / -0.3100 / 0.0020 | Trace pulse ∣ green |
| Trace pulse 9 | 0.0060 / 0.0060 / 0.0040 | 0.4200 / -0.2900 / 0.0020 | Trace pulse ∣ green |
