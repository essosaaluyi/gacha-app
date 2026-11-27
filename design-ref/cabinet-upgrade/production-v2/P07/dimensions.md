# P07 2本の伸縮アクチュエーター

下の固定継手、上の可動継手、外筒・ロッドを別部品に。世界位置と休止長・検証域での長さはG2を参照。取り付け角が変わっても筒と杆の軸が共線。

**外形（X / Y / Z）** 1.7100 / 0.4259 / 0.2261 CG単位。
**座標基準** `Cabinet_Root`。上部フェイシア部品の図面では X＝右、Y＝外殻の内側、Z＝文字の上。天板部品は天板ローカル。
図面は同倍率の正投影と局所X中央の断面。細線には隠れた線が含まれる。複数の面を持つ部品は、網羅性のため外形の範囲と中心を表示する。
仕上げの[全材質表](../G3/catalog.md)にここで使用している材質名の設定がある。色の見え方と濃さの目標は[承認v11](../../mechanism-tilt-cradle.v11-socket-axis.png)を優先。

[寸法図SVG](drawing.svg) · [寸法図PNG](drawing.png) · [仕上げ見本](finishes.webp)

| メッシュ部品 | X / Y / Z 寸法 | 取付中心の参考座標 | 材質 |
|---|---|---|---|
| Actuator foot ∣ satin steel | 0.1100 / 0.1000 / 0.0300 | -0.8000 / -0.8942 / -0.5833 | Satin stainless steel |
| Actuator foot ∣ satin steel.001 | 0.1100 / 0.1000 / 0.0300 | 0.8000 / -0.8942 / -0.5833 | Satin stainless steel |
| Strut_L lower clevis | 0.0700 / 0.0840 / 0.0840 | -0.8000 / -0.8942 / -0.5553 | Black powder coating |
| Strut_L outer tube | 0.1553 / 0.2311 / 0.1421 | -0.7478 / -0.7936 / -0.5106 | Satin stainless steel |
| Strut_R lower clevis | 0.0700 / 0.0840 / 0.0840 | 0.8000 / -0.8942 / -0.5553 | Black powder coating |
| Strut_R outer tube | 0.1553 / 0.2311 / 0.1421 | 0.7478 / -0.7936 / -0.5106 | Satin stainless steel |
| Strut_L piston | 0.1396 / 0.2311 / 0.1247 | -0.6758 / -0.6548 / -0.4489 | Machined silver |
| Strut_L upper clevis | 0.0650 / 0.0580 / 0.0580 | -0.6200 / -0.5473 / -0.4011 | Satin stainless steel |
| Strut_R piston | 0.1396 / 0.2311 / 0.1247 | 0.6758 / -0.6548 / -0.4489 | Machined silver |
| Strut_R upper clevis | 0.0650 / 0.0580 / 0.0580 | 0.6200 / -0.5473 / -0.4011 | Satin stainless steel |
