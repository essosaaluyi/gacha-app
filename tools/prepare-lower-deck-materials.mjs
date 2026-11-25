// Offline preparation of authoring references; does not touch runtime assets or Claude's model.
// Downloaded originals remain in outputs/. All derived files identify their provenance in SOURCES.md.
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const root = process.cwd();
const dest = path.join(root, 'design-ref/lower-deck/materials');
const cache = path.join(root, 'outputs/lower-deck-design/codex-material-review');
await fs.mkdir(dest, { recursive: true });
const write = async (name, text) => fs.writeFile(path.join(dest, name), text);
const copy = async (from, name) => {
  const to = path.join(dest, name);
  await fs.mkdir(path.dirname(to), { recursive: true });
  await fs.copyFile(from, to);
};
const exists = async p => fs.access(p).then(() => true, () => false);

// Only color, OpenGL normal, roughness, metalness, and displacement; no .blend production files.
const sets = [
  ['C1-felt', 'Fabric034'], ['C2-leather', 'Leather026'],
  ['C3-brushed-metal', 'Metal009'], ['C4-coated-metal', 'Metal027'],
  ['C6-wear', 'Metal048B'],
];
for (const [folder, id] of sets) {
  const from = path.join(cache, 'zips', `${id}_2K-PNG`);
  await fs.mkdir(path.join(dest, folder), { recursive: true });
  for (const file of await fs.readdir(from)) {
    if (/_2K-PNG_(Color|NormalGL|Roughness|Metalness|Displacement)\.png$/.test(file)) {
      await copy(path.join(from, file), `${folder}/${file}`);
    }
  }
}
const selected = JSON.parse(await fs.readFile(path.join(cache, 'ambient-selected.json'), 'utf8'));
await write('C-material-metadata.json', JSON.stringify(selected, null, 2));
await write('C5-black-chrome.md', '# 黒クロム軸（試作案）\n\nC3のNormalGLを弱く使う。色は青黒（sRGB #161c20）、metallic=1、roughness=0.16を試写初期値とする。黒塗装のC4はmetallic=0で区別。新しい実物スキャンではなく、既存CC0マップ＋材質定数の提案。オーナー未承認。\n');

const size = 4096;
const model = await fs.readFile(path.join(root, 'tools/blender/lower_deck_build.py'), 'utf8');
const outline = JSON.parse(model.match(/^WING_OUTLINE = (\[.*\])/m)[1].replaceAll('(', '[').replaceAll(')', ']'));
const xmin = Math.min(...outline.map(p => p[0]));
const xmax = Math.max(...outline.map(p => p[0]));
const ymin = Math.min(...outline.map(p => p[1]));
const ymax = Math.max(...outline.map(p => p[1]));
const height = Math.round(size * (ymax-ymin) / (xmax-xmin));
const polySvg = (points, body) => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${height}" viewBox="0 0 ${size} ${height}">${body(points)}</svg>`;
const inputs = [
  ['left', 'exec-a244d762-cc74-4d85-bc6e-fa387cacad87.png'],
  ['right', 'exec-82746951-3ca1-4b71-b382-284304962c2f.png'],
];
const generatedDir = 'C:/Users/essos/.codex/generated_images/01a1923b-b7c4-7713-920d-ef43a4122aa0';
const meta = {};
for (const [side, filename] of inputs) {
  const savedNative = path.join(dest, `A1-${side}-generated-native.v1.png`);
  const source = await exists(savedNative) ? savedNative : path.join(generatedDir, filename);
  const m = await sharp(source).metadata();
  if (source !== savedNative) await copy(source, `A1-${side}-generated-native.v1.png`);
  meta[side] = { source, nativeWidth: m.width, nativeHeight: m.height, deliveredWidth: size,
    deliveredHeight: height, method: 'Aspect-preserving cover crop + Lanczos3 resampling; generated redraw proposal, NOT native 4K or identical original' };
  const pixels = outline.map(([x, y]) => [
    (side === 'right' ? (x - xmin) : (xmax - x)) / (xmax - xmin) * size,
    (ymax - y) / (ymax - ymin) * height,
  ]);
  const points = pixels.map(p => p.join(',')).join(' ');
  const shape = Buffer.from(polySvg(points, p => `<rect width="4096" height="4096" fill="black"/><polygon points="${p}" fill="white"/>`));
  const band = Buffer.from(polySvg(points, p => `<rect width="4096" height="4096" fill="black"/><polygon points="${p}" fill="none" stroke="white" stroke-width="20" stroke-linejoin="round"/>`));
  await sharp(shape).greyscale().png().toFile(path.join(dest, `A4-${side}-outline.v1.png`));
  // A3 is a flat UV band proposal. Only the half inside the polygon is emitted.
  const bandRgb = await sharp(band).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const shapeRaw = await sharp(shape).removeAlpha().greyscale().raw().toBuffer();
  const outBand = Buffer.alloc(size * height);
  for (let i = 0; i < outBand.length; i++) outBand[i] = Math.round(bandRgb.data[i * bandRgb.info.channels] * shapeRaw[i] / 255);
  await sharp(outBand, { raw: { width: size, height, channels: 1 } }).png().toFile(path.join(dest, `A3-${side}-led-band.v1.png`));
  // Resampling to agreed delivery dimensions, not inventing additional native detail.
  const art = await sharp(source).resize(size, height, { fit: 'cover', position: 'centre', kernel: 'lanczos3' }).removeAlpha().toColourspace('srgb').png().toBuffer();
  await fs.writeFile(path.join(dest, `A1-${side}-print-redraw.v1.png`), art);
  const emission = await sharp(art).linear(0.60, 0).png().toBuffer();
  const maskAlpha = await sharp(shapeRaw, { raw: { width: size, height, channels: 1 } }).png().toBuffer();
  const emissionWithMask = await sharp(emission).joinChannel(maskAlpha).png().toBuffer();
  const emitted = await sharp(emissionWithMask).flatten({ background: '#000000' }).removeAlpha().png().toBuffer();
  await fs.writeFile(path.join(dest, `A2-${side}-backlight.v1.png`), emitted);
  // A masked preview only: keep the actual print master rectangular to leave UV bleed.
  const rgb = await sharp(art).raw().toBuffer();
  const masked = await sharp(rgb, { raw: { width: size, height, channels: 3 } }).joinChannel(maskAlpha).png().toBuffer();
  await sharp(masked).resize(900).png().toFile(path.join(dest, `A1-${side}-masked-preview.v1.png`));
}
await write('A-uv-layout.json', JSON.stringify({
  units: 'Blender scene units, not millimetres', coordinateSystem: 'X right; Y back; Z up',
  source: 'tools/blender/lower_deck_build.py WING_OUTLINE (v2)', rightOutline: outline,
  bounds: { xmin, xmax, ymin, ymax }, imageSize: [size, height],
  rightUV: 'u=(x-xmin)/(xmax-xmin); imageV=(ymax-y)/(ymax-ymin)',
  leftUV: 'x bounds mirrored; image left remains image left (do not mirror the artwork)',
  geometryRule: 'A4 matches v2 wing outline, not an inferred exact concept outline. Use common full-wing UV bounds for A1-A4; v2 artwork inset-bounds UV must be adapted.',
  sources: meta,
}, null, 2));
for (const state of ['on', 'off']) await copy(path.join(root, `public/images/battle-ui/lower-cabinet-led-v3/lower-cabinet-led-v3-${state}-layered-preview.png`), `A5-game-${state}.png`);
await write('A6-lighting.md', `# パネルの絵と光の使い分け\n\nA1は無枠・無反射の再制作案。元と完全一致する原画ではない。元の画面絵を維持する比較はA5を使う。生成原寸1254角を翼の縦横比で中央トリミングし、4096x${height}へ補間。ネイティブ4Kではない。A1-A4はいずれも4096x${height}、同じUV位置。縦横を引き伸ばさない。native画像も保存。採用確認待ち。\n\nA2はA1のsRGB値を0.60倍した背面発光の色柄案（黒背景）。物理的な輝度計測ではない。A3は外周のみの白黒マスク。全体を白く発光させたり、A1を二重に加算して白飛びさせない。A4の白はパネル内側。マスクはNon-Color、A1/A2はsRGBとして読む。UVの数式はA-uv-layout.json。\n\n仮のLED色は#f1f6ff（青白い白）、最終色はオーナー未決定。通常は点灯／消灯とも左右独立、絵柄は消さず照明成分のみ0にする。現在のゲーム実装はapp/globals.cssの.bcab-lower-led-state-onでopacity 90ms linear、filter 140ms ease-out、deck[data-led-state=off]ではtransition:noneで即消灯。通常時のちらつきなし。別演出.bcabPanelOnOffPulseの点滅は基準の消灯とは分ける。\n\nアクリルの鏡面反射はA1/A2に焼かず、3Dカバーにだけ持たせる。消灯後も外部光の反射と絵が残る。A5はゲーム用2D原画の比較で実機撮影写真ではない。\n`);

// Game card references, copied only to the requested reference directory; no runtime replacement.
await sharp(path.join(root, 'public/images/cards/player/R1/card.v2.webp')).png().toFile(path.join(dest, 'E3-card-front-R1.png'));
await copy(path.join(root, 'public/images/cards/player/card-back-latest.png'), 'E3-card-back.png');
await write('E1-E2-surface-art.md', '# 天板・プレートの図柄\n\nE1：承認済み外観に印刷ロゴ・刺繍・大きな模様は無し。現段階は無地の深緑繊維面と幾何学の細い縁取りを再現する案。新しいロゴは足さない。\n\nE2：プレートは黒い革しぼ、細い幾何学の縁取りのみ。キャラクター絵・文字・ロゴは無し。表裏ともこの方針で試作し、裏面は光の当たり方で区別する。これは承認済み画像からの読取りで、オーナーが新たな柄を指定したものではない。\n\nE3：表は現行R1のcard.v2.webpから可逆PNG化、裏はcard-back-latest.pngの複製。部品の動作確認用。全キャラの素材ではない。\n');

// Native technical drawings: geometrically exact labels, not generated pseudo-dimensions.
const esc = s => String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;');
const label = (x, y, s, color = '#263b4d', size = 20) => `<text x="${x}" y="${y}" font-family="Arial, sans-serif" font-size="${size}" fill="${color}">${esc(s)}</text>`;
const line = (x1,y1,x2,y2,color='#233a4c',w=2) => `<path d="M${x1} ${y1} L${x2} ${y2}" stroke="${color}" stroke-width="${w}" fill="none"/>`;
const rect = (x,y,w,h,fill='#dbe5e8',stroke='#233a4c') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" stroke="${stroke}" stroke-width="2"/>`;
const circle = (x,y,r,fill='#d5b66d') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="#233a4c" stroke-width="2"/>`;
const arrowDim = (x1,y1,x2,y2,text) => line(x1,y1,x2,y2,'#c0453d',1.5) + circle(x1,y1,2,'#c0453d') + circle(x2,y2,2,'#c0453d') + label((x1+x2)/2+6,(y1+y2)/2-8,text,'#b13a32',17);
async function sheet(name, title, body) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1800" height="1200" viewBox="0 0 1800 1200"><rect width="1800" height="1200" fill="#f8fafb"/>${label(60,65,title,'#172d3a',30)}${label(60,102,'CU = scene units. Dimensions are NOT real-world mm. Proposed details require owner review.','#9a4036',18)}${body}${label(60,1160,'Reference: approved concept + lower_deck_build.py v2 + cabinet-card-table-3d-spec.md. No runtime/model changes.', '#4a6171',17)}</svg>`;
  await write(`${name}.svg`, svg);
  await sharp(Buffer.from(svg)).png().toFile(path.join(dest, `${name}.png`));
}
const poly = (ps,fill='#dce5e7') => `<polygon points="${ps.map(p=>p.join(',')).join(' ')}" fill="${fill}" stroke="#233a4c" stroke-width="2"/>`;
// D1 three aligned orthographic views. Plan and front share X scale=300px/CU.
let b = label(80,165,'TOP: current footprint retained; black tray tapers under the wing');
const px = x => 900+x*300, py = y => 490-y*300;
for(const side of [-1,1]) b += poly(outline.map(([x,y])=>[px(side*x),py(y)]),'#d4dce4');
const table = [[-1.0573,-.1441],[-1.1646,-.8912],[-1.1041,-.9199],[1.1041,-.9199],[1.1646,-.8912],[1.0573,-.1441],[.9755,-.0844],[-.9755,-.0844]];
b += poly(table.map(([x,y])=>[px(x),py(y)]),'#22504e');
for(const x of [-.7215,0,.7215]) b += rect(px(x-.2256),py(-.3818),.4512*300,.448*300,'#343c42');
b += arrowDim(px(-2.4),810,px(2.4),810,'overall W 4.800') + label(80,865,'FRONT: reduce box silhouette; keep well floor and front shaft clearance');
b += poly([[px(-2.4),910],[px(2.4),910],[px(2.32),990],[px(1.18),990],[px(.95),1010],[px(-.95),1010],[px(-1.18),990],[px(-2.32),990]],'#495560');
b += line(px(-.821),953,px(.821),953,'#1d252d',18);
for(const x of [-.625,.625]) b += rect(px(x)-22,928,44,42,'#b69c58');
b += label(90,1048,'Visible front apron bottom -.320 CU. Hidden well pocket floor -.530 / top -.500 (v2 floor -.560/-.500).');
b += label(90,1080,'Keep well Z -0.260, shaft centre (Y -1.039, Z -0.160), radius .043. Do not flatten wells to fake thinness.');
await sheet('D1-chassis-orthographic.v1','D1 / Chassis silhouette proposal',b);
// Side view on separate sheet to preserve legibility and scale.
b = label(90,165,'SIDE: same vertical / depth scale, 700px per CU; camera side is negative Y');
const sy=y=>260+(y+1.20)*700, sz=z=>320-z*700;
b += rect(sy(-.95),sz(-.50),.9*700,.03*700,'#495560');
b += line(sy(-1.125),sz(-.08),sy(-1.125),sz(-.32),'#495560',18);
b += poly([[sy(-.92),sz(0)],[sy(-.0844),sz(0)],[sy(-.0844),sz(-.075)],[sy(-.92),sz(-.075)]],'#d8bc73');
b += rect(sy(-.8298),sz(-.012),.448*700,.248*700,'#45515b');
b += line(sy(-.8298),sz(-.26),sy(-.3818),sz(-.26),'#d14e40',3);
b += circle(sy(-1.039),sz(-.16),.043*700,'#253340');
b += line(sy(-.85),sz(-.50),sy(-.25),sz(-.087),'#596876',14);
b += arrowDim(sy(-1.19),sz(0),sy(-1.19),sz(-.53),'hidden H .530') + arrowDim(sy(-1.125),760,sy(.025),760,'centre body depth 1.150');
b += label(90,840,'Proposal only: short front apron, radiused corners, recessed deep pocket beneath wells.');
b += label(90,880,'Reduce visible bulk by recessing the deep structure, not by removing the well sweep clearance.');
b += label(90,920,'Rear supports schematic: telescoping cylinders. At -20 deg the rear well can reach about Z -.49.');
b += label(90,960,'Existing +/-10 deg clearance does NOT prove this proposal is clear. Re-run full sweep audit.');
await sheet('D1-chassis-side.v1','D1 / Chassis side section proposal',b);
b = label(90,165,'FRAME SECTION: exact current opening, revised stepped profile proposal');
b += rect(130,400,480,110,'#22504e')+rect(130,375,120,25,'#bfa663')+rect(250,350,230,50,'#22504e');
b += poly([[480,350],[610,400],[610,510],[480,510]],'#2a5551')+rect(598,480,12,420,'#45515b');
b += rect(625,485,620,16,'#30383d')+label(700,455,'moving leather plate .014 CU');
b += arrowDim(130,300,610,300,'rim total width .034 CU')+arrowDim(130,600,250,600,'brass lip .009')+arrowDim(250,650,480,650,'upper step .011')+arrowDim(480,700,610,700,'inner bevel .014');
b += label(90,960,'Frame top +.009; brass cap thickness .0012; bevel ends at -.006. Well floor -.260.');
b += label(90,1000,'Opening .4512 x .4480; pitch .7215. Four bay corners chamfer .018 (outer), .004 (inner).');
b += label(90,1040,'Profile diagram magnifies the thickness for clarity; numeric values govern. Keep double inlay lines thin.');
await sheet('D2-socket-section.v1','D2 / Socket rim and plate section',b);
b = label(90,165,'FASTENERS: v2 positions / 11 screws retained pending visibility review');
b += circle(240,320,65,'#c6ac68')+line(205,320,275,320,'#25323b',9)+line(240,285,240,355,'#25323b',9);
b += label(135,430,'cross-recess head dia .0156')+rect(540,265,160,36,'#c6ac68')+rect(600,301,40,190,'#c6ac68');
b += label(485,550,'head H .0044 / shaft dia .006, L .022');
b += rect(990,260,560,140,'#c6ac68')+rect(1070,280,400,100,'#30383d');
for(const x of [1015,1525]) b+=circle(x,330,18,'#bca668');
b += label(990,450,'front clip .155 x .038 x .012')+label(990,485,'2 screws at X +/- .066; separate barrels');
b += label(90,650,'L/C/R bay X = -.7215 / 0 / +.7215; front Y -.854; back Y -.350');
b += label(90,700,'3 front clips x 2 screws + 3 back clips x 1 + 2 front corner covers x 1 = 11');
b += label(90,750,'Back clip .096 x .018 x .008; barrel dia .017, length .080; one centre screw.');
b += label(90,800,'Front screw follows clip until detachment. Slot is recessed geometry; a black line alone is not a cut.');
b += label(90,850,'Empty hole dia .0084, visible countersink + short dark bore. Thread detail only in closeup.');
b += label(90,900,'Corner cover: separate L-shaped cap, rolled edges; fit existing corner without covering the LED.');
b += label(90,950,'Dimensions above are v2 CG values; bevel .0015 and assembly seams must remain visible.');
b += label(90,1000,'Trial motion: loosen -> lift one clip end -> detach. Keep a real seat / back face on every part.');
await sheet('D3-fastener-parts.v1','D3 / Screws, clips, corner covers',b);
b = label(90,165,'WING EDGE: proposed local section, dimensions in CU / not an engineering assembly');
const layers=[['clear acrylic cover / bevel .006',.028,'#d1e5ef'],['air gap above printed sheet',.004,'#f7fafc'],['printed artwork A1',.002,'#5c74a1'],['light-guide / diffuse backlight',.012,'#dce8ea'],['reflective backing',.002,'#cbd1d6'],['black tray floor',.012,'#36434d']];
let y=250;for(const [name,t,c] of layers){b+=rect(220,y,850,t*5000,c)+label(1100,y+25,`${name}: ${t.toFixed(3)}`);y+=t*5000+15;}
b += rect(165,235,45,y-220,'#bba263')+rect(205,250,15,100,'#eef6ff');
b += label(90,850,'Left edge: brass rim proposal, neutral white LED inset .019-.024 from outer polygon.');
b += label(90,900,'Printed sheet stays below clear cover. Reflection belongs to cover; backlight belongs to guide.');
b += label(90,950,'A3 follows full outer UV contour; final visible strip should use a geometric inset, not a stretched line.');
b += label(90,1000,'Cover thickness / LED width / brass-vs-silver require owner review. Do not bake bloom into albedo.');
await sheet('D4-wing-stack-section.v1','D4 / Acrylic panel layer stack',b);
await copy(path.join(root,'outputs/lower-deck-design/blender-v2/stills/19-underside.png'),'D5-v2-underside.png');
await write('D5-supports.md','# 天板裏と支持具\n\nD5-v2-underside.pngはClaudeのv2モデルの試写。実物写真や承認済み完成形ではない。井戸底Z=-.260、壁厚.009、前後軸Y=-1.039/Z=-.160、後部伸縮支持2本は既存モデルを起点にする。D1は見える前面を薄くし、裏の深いポケットを後退させる案。井戸の必要深さは維持する。支持具はシリンダーとロッドの2部品、両端のピンを独立。傾斜全域で伸縮と取付方向が追従すること。概算では-20度で井戸奥の底がZ約-.49まで下がるので、底上げして薄くする変更はしない。D1の新しい外装は全域で干渉確認をやり直す。\n');
let sweep='\n## 井戸底の簡易掃引計算\n\n横軸中心(Y=-1.039,Z=-.160)、井戸の前後端Y=-.8298/-.3818、底厚を含むZ=-.272をX軸回転。床の上面Z=-.500との比較で、全物体の干渉監査ではない。\n\n| 傾斜 | 井戸底の最小Z | 床までの隙間CU |\n|---|---|---|\n';
for(const angle of [-20,-10,0,10,20]){const a=angle*Math.PI/180;const min=Math.min(...[-.8298,-.3818].map(y=>-.16+(y+1.039)*Math.sin(a)-.112*Math.cos(a)));sweep+=`| ${angle}° | ${min.toFixed(4)} | ${(min+.5).toFixed(4)} |\n`;}
sweep+='\n-20°では約.01 CUしか余裕がない。振動・部品厚み・後部支持を含めると不足する可能性がある。±20°を採用済みとせず、Claudeのメッシュ干渉確認で再評価する。\n';
await fs.appendFile(path.join(dest,'D5-supports.md'),sweep);

// F1: exact pixel markers over the provided comparison, with a separate text key.
const comparison=path.join(root,'outputs/lower-deck-design/blender-v2/cmp-concept.png');
const cm=await sharp(comparison).metadata();
const markers=[[1,1490,550,1570,620],[2,1090,425,1020,385],[3,1510,278,1640,300],[4,1690,205,1805,252],[5,1290,465,1340,462],[6,1480,353,1490,380]];
let mark='';for(const[n,x,y,x2,y2]of markers){mark+=line(x,y,x2,y2,'#ed3947',4)+`<circle cx="${x}" cy="${y}" r="22" fill="#fff" stroke="#ed3947" stroke-width="4"/>`+`<text x="${x}" y="${y+7}" text-anchor="middle" font-size="23" font-family="Arial" font-weight="bold" fill="#d3263d">${n}</text>`;}
const overlay=Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${cm.width}" height="${cm.height}">${mark}</svg>`);
await sharp(comparison).composite([{input:overlay}]).png().toFile(path.join(dest,'F1-comparison-redline.v1.png'));
await write('F1-priorities.md',`# 外観差分の優先順位（Codexの目視）\n\nF1-comparison-redline.v1.pngは依頼された比較図へ番号を加えたもの。左が承認済み外観、右がv2。物理的な精度やすり抜けを今回再検証したものではない。\n\n1. 土台：右は手前の黒い箱が高く広い。外観図の低い連続した台座、斜め前面、内側へ絞る足を優先。D1は形を詰めるための提案で、井戸は浅くしない。\n2. 真鍮外周：黄色の均一な帯をやめ、細い明部・暗い側面・丸い角・細い溝で断面を読ませる。C3は銀のヘアライン形状用。真鍮色への変更は材質側で行う。\n3. ソケット枠と天板：平面的な線から段差・影・金属インレイへ。繊維と革しぼを区別し、繊維面に革のセル模様を使わない。カードと被る細部は拡大時だけで判定しない。\n4. パネル：絵・背面光・LED・カバー反射を別にする。白い太い光線と一面の白いかすみを抑える。A1再制作案は構図とキャラが変わるため、採用確認まではA5の既存絵も並べる。\n5. 軸受け：大きい直方体から、丸いカラー・段付きベース・短い脚・小さな締結部が読める形へ。横軸の黒クロムは黒塗装と反射を分ける。\n6. 留め具と試写カード：留め具の厚み・蝶番の筒・ネジ穴を作る。紫の無地カードはE3へ差し替えて質感と縮尺を比較する。ネジだけを大きくする前に留め具の持ち上がりで読む。\n\n素材を交換するだけでは1・2・3・5の形の差は解決しない。まず無発光・中立照明の通常姿勢で形を確認し、その後にゲームの光へ寄せる。\n`);
await write('F2-lighting-target.md',`# ゲーム画面へ合わせる光の目標\n\n昼ステージは上のバトル画面が明るい一方、下段は黒い筐体と深緑が基調。上方に広い中立の面光、下は黒い締まりを残す。真鍮を黄色の自己発光にしない。C7は反射確認のスタジオHDRIで、ゲームセンター撮影そのものではない。\n\n形・マップ・照明を分離して比較する。最初はBloomなし、露出固定、中立照明で確認。次にカバーとLEDだけを点灯。最後にゲームの背景と合成し、日中ステージと夜ステージで絵が白飛びしないことを確認する。反射光源の面積を大きくしすぎてアクリル全体が白くならないようにする。\n\n色の評価は同一カメラ・同一露出・同一ビュー変換の比較で行う。Blenderの試写とThree.js/glTFでは同一の見え方は自動保証されない。元の3Dを差し替える前に、ゲーム用材質で小さな比較試験を行う。\n\n表示方式の推奨はThree.jsリアルタイム＋Blender制作。任意タイミングの反転や脱落を同じ空間で重ねられるため。iPhone Safariは別途実機で性能・透過・色を検証する前提。最終決定はオーナー回答待ち。\n`);
console.log('Prepared panel maps, PBR sets, D1-D5, E1-E3 and F1-F2. Source manifest to follow.');
