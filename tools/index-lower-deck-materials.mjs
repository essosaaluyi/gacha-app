// Record provenance, request coverage and image dimensions for this authoring-only delivery.
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import sharp from 'sharp';
const dir='design-ref/lower-deck/materials';
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
const plain=s=>String(s||'不明').replace(/<[^>]*>/g,'').replaceAll('&amp;','&').replaceAll('&#039;',"'");
async function walk(p){let a=[];for(const e of await fs.readdir(p,{withFileTypes:true})){const f=path.join(p,e.name);if(e.isDirectory())a.push(...await walk(f));else a.push(f);}return a;}
const files=await walk(dir);
const photos=JSON.parse(await fs.readFile(path.join(dir,'B-photo-sources.json'),'utf8'));
const meta=JSON.parse(await fs.readFile(path.join(dir,'C-material-metadata.json'),'utf8'));
const photoCount=n=>photos.filter(x=>x.file.includes('/'+n+'/')).length;
await fs.mkdir(path.join(dir,'B-preview'),{recursive:true});
for(const p of photos){const rel=p.file.replace('design-ref/lower-deck/materials/','');await sharp(p.file).resize(600,400,{fit:'inside',withoutEnlargement:true}).png().toFile(path.join(dir,'B-preview',rel.replaceAll('/','-')));}
let sources=`# 素材の出典・ライセンス・制作区分\n\n2026-11-26。参照・制作向けの資料。ゲームへの採用・組み込みは未実施。実物写真と生成／手続き的素材を分ける。\n\n## A：パネル\n\n- A1-left/right-generated-native.v1.png：内蔵image_genによる生成、1254×1254。入力はプロジェクトの lower-cabinet-led-on-v2-source.png。元絵からの単純切り出しではなく再制作案。元のキャラ・構図との完全一致、採用承認は未確認。全文プロンプトは A-generation-prompts.txt。\n- A1-left/right-print-redraw.v1.png：上記の中央を翼の縦横比で切り取り、Lanczos3で4096×2542へ補間。ネイティブ4Kの細部があるという意味ではない。原寸は別途保存。既存ゲーム画像は上書きしていない。\n- A2-left/right-backlight.v1.png：A1から作った背面発光色の案。物理測定ではない。\n- A3-left/right-led-band.v1.png・A4-left/right-outline.v1.png：v2 WING_OUTLINEから数式で作った白黒マスク。生成画像ではない。共通UVは A-uv-layout.json。v2の印刷面の内側ポリゴン基準UVとは違うので、そのまま貼って済ませない。\n- A1-*-masked-preview：上記マスクを重ねたレビュー専用。\n- A5-game-on/off.png：public/images/battle-ui/lower-cabinet-led-v3/ の既存2Dレビュー画像を複製。ゲーム内の既存の絵と消灯の見え方の参考。実物写真ではない。原制作物の外部ライセンスは不明、プロジェクト内参照。\n- A6-lighting.md：現行CSSを読み取った設定と、未承認の光の提案。\n\n## B：実物写真\n\n写真は以下の著作者の実物撮影。JPEG等をPNGへ可逆デコード。トリミング・色調整・シャープ化なし。CC BY/CC BY-SAは著者名・ライセンス・リンクを維持する。ゲームのテクスチャへ直接貼るためではなく、材質・組み方の参照。元ページ側で以前に加工された履歴はあり得る。\n\n| ローカルファイル | 著者 | ライセンス | 出典・条件 |\n|---|---|---|---|\n`;
for(const p of photos){const i=p.info,e=i.extmetadata||{};sources+=`| [${p.file.split('/').pop()}](${p.file.replace('design-ref/lower-deck/materials/','')}) | ${plain(e.Artist?.value).replaceAll('|','/')} | [${plain(e.LicenseShortName?.value)}](${e.LicenseUrl?.value||i.descriptionurl}) | [元ページ](${i.descriptionurl})、PNG変換のみ |\n`;}
sources+=`\n写真取得数：${photos.length}。詳細メタデータと原画像URLは B-photo-sources.json。B-reference-notes.mdで用途と不足を区別。\n\nB2-felt/04-green-felt-scan.png：実物の緑フェルトのスキャン、jbp4444、[Felt Backgrounds / OpenGameArt](https://opengameart.org/content/felt-backgrounds)、[CC0](https://creativecommons.org/publicdomain/zero/1.0/)。2048×2048。無加工スキャンとして配布されたJPEGをPNG化。原アーカイブは outputs/lower-deck-design/codex-material-review/felt.tar.gz。自動タイル用PBRではない。\n\n## C：PBRとHDRI\n\nambientCGの配布素材は[CC0](https://docs.ambientcg.com/license/)。色・法線等のPNGは元ファイルを複製。制作方法は公式APIの各assetの値と[制作方法説明](https://docs.ambientcg.com/creation-methods/)で確認。下記のProceduralを実写スキャンとして扱わない。\n\n| 納品フォルダ | 公式素材 | 制作方法 | 変更 |\n|---|---|---|---|\n`;
for(const [folder,id] of [['C1-felt','Fabric034'],['C2-leather','Leather026'],['C3-brushed-metal','Metal009'],['C4-coated-metal','Metal027'],['C6-wear','Metal048B']])sources+=`| ${folder} | [${id}](https://ambientcg.com/a/${id}) | ${meta[id].creationMethod} | 2K PNGマップを無加工複製。色替えは未適用 |\n`;
sources+=`\nC5はC3を弱く使う材質案で、新規の実物素材ではない。C6は独立した指紋の二値マスクではなく、汚れが含まれる粗さマップ。\n\nC7-studio/studio_small_09_2k.hdr：[Studio Small 09](https://polyhaven.com/a/studio_small_09)、Poly Haven（Sergej Majboroda、公式APIで照合）、[CC0](https://polyhaven.com/license)。2KのHDRを無加工保存。撮影したスタジオ環境をスティッチしたHDRIで、カジノ撮影ではない。技術情報は配布API https://api.polyhaven.com/files/studio_small_09 。\n\n## D・E・F\n\n- D1〜D4のSVG/PNG：Codexが既存CG座標と設計案から作った図。生成画像・実測図ではない。数値の承認状態はD-dimension-status.md。\n- D5-v2-underside.png：Claudeのv2のレンダーを複製。写真ではない。元は outputs/lower-deck-design/blender-v2/stills/19-underside.png。\n- E3-card-front-R1.png：既存 public/images/cards/player/R1/card.v2.webp をPNG化。E3-card-back.png：既存 public/images/cards/player/card-back-latest.png を複製。プロジェクト素材、第三者向けのライセンス指定は不明。\n- E1/E2：承認済み外観の読取りを文章化。新しい印刷柄は作っていない。\n- F1-comparison-redline.v1.png：Claudeの cmp-concept.png に依頼どおり赤い番号・線を加えたもの。撮影写真ではない。元画像の左右は、左＝承認済み生成外観、右＝Claudeのv2レンダー。指摘はCodexの目視。\n- F2：照明比較の制作方針。実機での最終色・Safari性能は未確認。\n\n## 採用しなかった参照元\n\nTexturelabsは原素材の再配布・第三者への受け渡しに制約があるため取得していない。メーカーのアクリル資料はB-reference-notes.mdのURL参照に留め、再配布権を推測して写真を転載していない。\n`;
sources+='\nB-preview/ は一覧画面だけに使う縮小画像。原寸写真とは別保存で、原寸の写真は上表のパスにある。\n';
await fs.writeFile(path.join(dir,'SOURCES.md'),sources);

const rows=[
 ['A1','必須','一部充足・採用確認待ち','左右印刷絵','A1-left-print-redraw.v1.png','4096納品、生成原寸1254から補間。元絵と完全一致しない再制作案。'],
 ['A2','必須','試作用あり','背面発光マップ','A2-left-backlight.v1.png','左右共通UV、物理輝度未計測。'],
 ['A3','必須','試作用あり','LED帯マスク','A3-left-led-band.v1.png','左右共通UV。実形状の内側オフセットへ調整が必要。'],
 ['A4','必須','試作用あり','外形マスク','A4-left-outline.v1.png','v2の6頂点輪郭。外観図からの厳密な計測ではない。'],
 ['A5','必須','提供','消灯の参考','A5-game-off.png','現行ゲームの2D原画比較。'],
 ['A6','推奨','現行値＋提案','LED色と消え方','A6-lighting.md','現在は通常90ms、deck消灯は即時。新色は確認待ち。'],
 ['B1','必須','一部充足','発光アクリル実物','B-reference-notes.md',`${photoCount('B1-acrylic')}枚。筐体カバーの同一対象ON/OFFの組写真は不足。`],
 ['B2','必須',photoCount('B2-felt')>=3?'提供・対象差あり':'一部充足','緑フェルト実物','B2-felt/04-green-felt-scan.png',`引き写真${photoCount('B2-felt')}枚＋実物スキャン1枚。カジノ製品同定なし。`],
 ['B3','必須',photoCount('B3-brass')>=3?'提供・仕上げ差あり':'取得待ち','真鍮金具実物','B-reference-notes.md',`${photoCount('B3-brass')}枚。古い真鍮蝶番。新品ヘアラインの近接は不足。`],
 ['B4','必須',photoCount('B4-fasteners')>=2?'提供・穴は併用参照':'取得待ち','ネジ・留め具実物','B-reference-notes.md',`${photoCount('B4-fasteners')}枚＋B3の蝶番／穴＋D3。`],
 ['B5','必須',photoCount('B5-leather')>=2?'提供':'取得待ち','黒革実物','B-reference-notes.md',`${photoCount('B5-leather')}枚。使用感は参考、ゲームは新品寄り。`],
 ['B6','必須',photoCount('B6-coated-metal')>=4?'提供・対象差あり':'取得待ち','黒塗装筐体実物','B-reference-notes.md',`${photoCount('B6-coated-metal')}枚。PC筐体2枚＋塗装面の近接2枚。塗装組成は不明。`],
 ['B7','推奨','未取得','実物の筐体下段','B-reference-notes.md','パチスロ下皿の再配布可能な写真は未取得。'],
 ['B8','推奨','一部充足','指紋・ほこり・擦れ実物','B-reference-notes.md','B3のくすみ・B5の革の擦れを参照。アクリル指紋・ほこりの実物は未取得。'],
 ['C1','必須','提供・色付け前','フェルトPBR','C-material-usage.md','Fabric034、2K。灰色。Approximation。'],
 ['C2','必須','提供','黒革PBR','C-material-usage.md','Leather026、2K。Procedural。'],
 ['C3','必須','提供・真鍮色は材質側','ヘアライン金属PBR','C-material-usage.md','Metal009、2K。銀色鋼、Procedural。'],
 ['C4','必須','提供','黒粉体塗装PBR','C-material-usage.md','Metal027、2K。Procedural。'],
 ['C5','推奨','材質案のみ','黒クロム','C5-black-chrome.md','専用実物スキャンなし。'],
 ['C6','推奨','代替素材あり','汚れ・指紋マップ','C-material-usage.md','Metal048B、2K粗さ等。指紋だけを分離したマスクではない。'],
 ['C7','推奨','提供','反射用HDRI','C7-studio/studio_small_09_2k.hdr','中立スタジオ、2K、CC0。'],
 ['D1','必須','図あり・提案寸法','土台の正投影','D1-chassis-orthographic.v1.png','側面は別図。実製造寸法でなくCG単位。'],
 ['D2','必須','図あり・確認待ち','枠の断面','D2-socket-section.v1.png','開口位置は現行維持。段差の形は試作。'],
 ['D3','必須','図あり・確認待ち','ネジ／金具部品図','D3-fastener-parts.v1.png','v2の11本を起点。最終承認本数ではない。'],
 ['D4','必須','図あり・確認待ち','パネル断面','D4-wing-stack-section.v1.png','真鍮案・カバー厚等は回答待ち。'],
 ['D5','推奨','現状図＋方針','天板裏と支持','D5-v2-underside.png','v2レンダーと支持具の文章。'],
 ['E1','必須','回答案あり','天板の柄','E1-E2-surface-art.md','読取り：無地。新しいロゴを追加しない。'],
 ['E2','必須','回答案あり','プレートの柄','E1-E2-surface-art.md','読取り：黒革＋細い縁取り。'],
 ['E3','推奨','提供','試写カード表裏','E3-card-front-R1.png','R1表＋現行裏。'],
 ['F1','必須','提供','比較赤ペン','F1-comparison-redline.v1.png','6点の優先順位はF1-priorities.md。'],
 ['F2','推奨','方針あり・実機未確認','ゲーム照明との合わせ方','F2-lighting-target.md','中立照明→LED→背景合成の順で比較。'],
];
if(rows.length!==31)throw new Error('Request coverage count mismatch');
let md='# 31項目の納品状況\n\n2026-11-26。提供済みと、提案・一部充足・未取得を区別。オーナーの6点回答と、A1再制作案の採用は未確認。必須が全て承認済み／完成したという報告ではない。\n\n| 番号 | 優先 | 状態 | 内容 | 参照 | 補足 |\n|---|---|---|---|---|---|\n';
for(const[id,p,s,t,f,n]of rows)md+=`| ${id} | ${p} | ${s} | ${t} | [ファイル](${f}) | ${n} |\n`;
md+='\nA1〜A4の右側ファイル、D1側面、E3裏、PBRの各マップは同じフォルダにある。全ファイルの大きさ・ハッシュ・画像寸法はdelivery-manifest.json。\n\nClaudeへの次の作業：この表とSOURCES.mdを読み、仮案の外装・再制作絵を勝手に完成版へ置換せず、受け取ったPBRと既存絵を使う中立照明の素材見本から始める。オーナー未決定の6点は確認後に反映。\n';
await fs.writeFile(path.join(dir,'DELIVERY.md'),md);

let html=`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>下段デッキ v3 素材</title><style>body{font:16px/1.7 system-ui;margin:36px auto;max-width:1200px;padding:0 24px;background:#111b21;color:#e8eff1}a{color:#9ce2dd}h1{font-size:28px}img{max-width:100%;background:#1e2c32;border-radius:8px}.panels{display:grid;grid-template-columns:1fr 1fr;gap:16px}table{border-collapse:collapse;width:100%;font-size:14px}td,th{padding:10px;border-bottom:1px solid #34434b;text-align:left;vertical-align:top}.note{padding:18px;background:#29383d;border-left:4px solid #e7bd72}figure{margin:20px 0}.photos{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:16px}.photos img{height:170px;object-fit:contain;width:100%}</style><h1>下段デッキ v3：素材・形状・比較資料</h1><p>2026-11-26 / Codex</p><p class="note">制作資料です。モデルとゲームは変更していません。パネル絵は新しい再制作案で、元の絵と完全一致しません。4096pxの納品画像は1254pxの生成原寸から補間しています。6点の方針はオーナー回答待ちです。</p><p><a href="SOURCES.md">出典とライセンス</a> · <a href="DELIVERY.md">31項目の状況</a> · <a href="DECISIONS.md">6点の推奨案</a> · <a href="C-material-usage.md">PBRの使い方</a> · <a href="F2-v2-material-findings.md">v2の材質設定の改善候補</a></p><h2>平面の絵柄：採用確認待ち</h2><div class="panels"><img src="A1-left-masked-preview.v1.png" alt="左パネル再制作案"><img src="A1-right-masked-preview.v1.png" alt="右パネル再制作案"></div><h2>比較の優先順位</h2><img src="F1-comparison-redline.v1.png" alt="v2比較への赤ペン"><p><a href="F1-priorities.md">番号別の指摘</a></p><h2>形状と部品</h2><div class="panels">`;
for(const f of ['D1-chassis-orthographic.v1.png','D1-chassis-side.v1.png','D2-socket-section.v1.png','D3-fastener-parts.v1.png','D4-wing-stack-section.v1.png','D5-v2-underside.png'])html+=`<a href="${f}"><img src="${f}" alt="${f}"></a>`;
html+='</div><h2>実物の参照</h2><p>撮影写真とフェルトのスキャン。対象や撮影状態が異なるので、同一製品の測定値としては扱いません。</p><div class="photos">';
for(const p of photos){const rel=p.file.replace('design-ref/lower-deck/materials/','');html+=`<figure><a href="${rel}"><img loading="lazy" decoding="async" src="B-preview/${rel.replaceAll('/','-')}" alt="${esc(p.title)}"></a><figcaption>${esc(p.title.replace('File:',''))}<br>${esc(plain(p.info.extmetadata?.Artist?.value))} / ${esc(plain(p.info.extmetadata?.LicenseShortName?.value))}</figcaption></figure>`;}
html+='<figure><img src="B2-felt/04-green-felt-scan.png" alt="実物フェルトスキャン"><figcaption>実物スキャン / jbp4444 / CC0</figcaption></figure></div><h2>全31項目</h2><table><tr><th>番号</th><th>内容</th><th>状態</th><th>補足</th></tr>';
for(const[id,p,s,t,f,n]of rows)html+=`<tr><td>${id}<br>${p}</td><td><a href="${f}">${t}</a></td><td>${s}</td><td>${n}</td></tr>`;
html+='</table>';
await fs.writeFile(path.join(dir,'index.html'),html);

// Content manifest: exclude generated manifests/index to avoid self-referential hashes.
const manifest=[];
for(const f of (await walk(dir)).sort()){
 if(/(delivery-manifest.json|index.html)$/.test(f))continue;
 const bytes=await fs.readFile(f);const item={file:path.relative(dir,f).replaceAll('\\','/'),bytes:bytes.length,sha256:crypto.createHash('sha256').update(bytes).digest('hex')};
 if(f.endsWith('.png')){const m=await sharp(bytes).metadata();item.width=m.width;item.height=m.height;item.channels=m.channels;item.depth=m.depth;}
 manifest.push(item);
}
await fs.writeFile(path.join(dir,'delivery-manifest.json'),JSON.stringify(manifest,null,2));
console.log('Indexed',manifest.length,'files /',photos.length,'photo references / 31 request items.');
