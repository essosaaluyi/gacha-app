# 図面・仕上げの再出力

正規リポジトリから、Blender 5.0で既存の外装修正1のモデルを開いて書き出す。以下はPowerShellの例。BlenderをPATHへ登録していない場合はフルパス指定。

```powershell
blender.exe --factory-startup -b outputs/cabinet-a-claude/ext1/variant-A/cabinet-a-claude-A.blend --python-exit-code 1 --python tools/blender/cabinet_a_reference_views.py -- design-ref/cabinet-upgrade/production-v2
node tools/blender/package-cabinet-a-v2.mjs
node tools/blender/cabinet-a-material-maps.mjs
```

Blender側は `draw`、`render`、`explode`、`data` で処理を絞れる。部品を絞るときは例えば `render P04`。レンダーも元のモデルへ書き戻さない。SVGをPNGにする処理と切り出しはNodeの既存依存 `sharp` を使う。M1の写真ボード、M3のHDRI、A1の動画は各出典ファイルに記載の素材を同梱。

ローカル配信の一覧は `outputs/local-handoff/cabinet-a-production-v2/`。`node tools/blender/stage-cabinet-a-v2-handoff.mjs` で生成し、`node tools/serve-local-handoff.mjs 8766` で同じPC向けに起動。[資料一覧](http://127.0.0.1:8766/cabinet-a-production-v2/)を開く。ZIPを再作成する場合、同フォルダーの `design-ref` と `outputs` を同じ相対パスで含める。別環境で作業する場合はリポジトリのこのフォルダーを起点にする。
