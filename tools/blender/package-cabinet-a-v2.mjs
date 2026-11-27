// Finalizes drawings and adds documentation to the read-only Blender reference export.
import { copyFile, mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const repo = fileURLToPath(new URL("../../", import.meta.url));
const output = path.join(repo, "design-ref/cabinet-upgrade/production-v2");
const sources = "outputs/cabinet-a-claude/ext1/variant-A/cabinet-a-claude-A.blend";
const concept = path.join(output, "../mechanism-tilt-cradle.v11-socket-axis.png");
const measured = JSON.parse(await readFile(path.join(output, "measured.json"), "utf8"));
const model = JSON.parse(await readFile(path.join(output, "material-data.json"), "utf8"));

const detail = {
  G1: ["全体", "Cabinet_Root。X左右、Y後、Z上。画面は水平から62°、鉛直から後傾28°。天板は後ろ上がり13°で休止、3°〜23°を検証域。横軸は局所X。左右翼は固定。"],
  P01: ["固定土台・白い盆・側板", "白塗装の床と盆、暗いライナーを別部品に。床・側板・背の柱へ荷重を流す。盆の縁と通風開口の位置は明細の Front tray、Tray vent。天板を外した状態で支柱の下側継手に工具が入る空間を残す。"],
  P02: ["白外装・銀ベゼル・ポケット", "画面開口1250×618px、正面原点(330,88)。銀肩外R0.095・内R0.052。ガスケット外R0.045、黒い目地外R0.105。側22px、上13pxは開口からの張り出し範囲。下の銀の見付け約4pxは仮。銀肩 z=-0.004〜0.050（元の膜面座標）、面取り0.016。白外装→目地→銀肩→暗い斜面→黒ガスケット。翼へは白い曲面を連続させ、左右翼を固定座に別付け。"],
  "P02-TOP": ["表示ピルとラウンドの線", "全寸は後掲。合成面の中心とサイズpxは QUIT (191,42;172×44)、TOTAL (406,43;198×52)、R1 (705,47;74×36)、R2〜R5 (840,46;80×38)、(975,46;80×38)、(1110,46;80×38)、(1243,46;80×38)、EXTRA (1377,46;82×38)、COUNTER (1592,43;151×50)。角切り9px、囲み+0.005u、接続バー5px。ピル・枠・トラックは3D、表示値と現在枠の発光状態はDOM。"],
  "P02-SPOT": ["四隅のスポット", "図は左上の代表。基準画面の取付中心(392,122)・(1518,122)・(400,662)・(1522,662)px。黒筒半径17px・長さ40px、銀縁外R18px・内R13px、レンズR13px。取付金具幅10px、厚さ6px。頭部は上下で±72°、左右で±28°。画面内の例は見本であり、ゲーム表示を隠す面積は正面で再確認。"],
  P03: ["キャラカード読取器", "銀枠の外R0.050、内R0.040、z=-0.004〜0.044、面取り0.012。窓R0.024、内側発光帯0.006。透明カバー、縁光、カード、暗い井戸を別にする。PLAYER CARDとCARD OUTLETは固定の文字。排出口の上辺をカバーの面と一体化しない。"],
  P04: ["DRAW・DATA・AUTO・ログ", "窪みの外(1740,362;236×258)、内(1740,345;200×200)px。z=0→−0.070、八角の斜面は辺ごとに異なる。外・内の差と深さで斜面を作り、単一角度に丸めない。DATA板186×40、AUTO板220×40、ログ226×132px。ローレット胴径0.4462、長さ0.180、72本のリブ。銀環外径0.4784、内径0.3588、厚0.040。スモークキャップ径0.3588・厚0.012。押下軸は座の局所−Z、-24°の取付、ストローク0.025。"],
  "P05-L": ["左翼 曲面ライトボックス", "外形は投影を参照。前縁R0.153、ほぼ垂直になる位置から端まで約0.151u。厚み0.006のクリアカバーと半径0.018の透明縁を分けたCG案。外からカバー・絵・導光・遮光・白い台座。内側の逃げは平面図と隣接部を確認。取付の開口・実隙間は検証し、造形差を出す場合は両翼へ鏡映。"],
  "P05-R": ["右翼 曲面ライトボックス", "左の鏡映形状。前縁R0.153、カバー0.006、透明縁R0.018。右の青竜の絵柄は正立。画像の上原点Vは上面6〜63%、曲面63〜76%、前面76〜94%、上下6%は裁ち落とし。境目の発光線と印刷絵を別材質に。"],
  P06: ["横軸とドラム軸受け", "横軸はX方向。全幅はドラム・付属トラニオンを含む寸法と、Front cross shaft一品の寸法を区別。端は内外で別の段と溝、回転軸の受けと化粧キャップを別部品に。"],
  P07: ["2本の伸縮アクチュエーター", "下の固定継手、上の可動継手、外筒・ロッドを別部品に。世界位置と休止長・検証域での長さはG2を参照。取り付け角が変わっても筒と杆の軸が共線。"],
  P08: ["可動天板の支持枠", "前角を0.070、奥角を0.100切り落とす。銀の外枠とグラファイトの支持枠、奥のポケットへ入る唇を別として描く。外周6点のネジは位置・取付穴を後掲で確認。天板の絶対角13°は比較用。"],
  P09: ["天板ガラスと発光回路", "三穴は貫通。ガラス、走査線、暗い下層を分ける。回路は線半径0.0021、端子R0.0075、パルス別制御。実際の線配置は同梱トレース図。反射目標は青を帯びた鋼色、ガラスの穴やカード文字に発光が張り出さない。"],
  P10: ["ソケットのクロム枠・井戸", "代表は中央、左右同じ開口0.4512×0.4480。外0.590×0.606、外角R0.024、クロム z=.018〜.057、面取り.012。暗い返し z=-.012〜.046。四隅のネジ中心±.263×±.271、頭R.011。井戸底-0.40、前後の軸受けは沈み込みヨークへ接続。現公差はCG検証用。"],
  P11: ["回転板・カード表裏", "代表は中央CHANCE。受け板0.444×0.440、厚0.014。手前と奥の中心を結ぶ局所Y軸、表の絵柄、薄いクロム、下の別文字帯、裏面を分ける。物理板と開口の縦横比は現試作値で仮。縦長案では180°掃引と井戸、前後軸受けを再設計する。"],
  P12: ["ターゲットバー", "中央の代表図。試作の中心は固定枠ローカル(0,.287,.022)。奥の縁に載せる案を仮置き。銀縁、黒い座、透明拡散体は別部品。参照静止画は中央アンバー、隣の2本はシアン。ゲームでは既存ターゲット信号に合わせる。"],
  P13: ["ネジ・留め具・角カバー", "ネジ座、頭・工具溝、軸、外れる留め具を別部品に。留め具が外れても井戸と軸を保持。角カバーは未採用案で、図には実装済みの手前中央の代表を載せる。"],
  P14: ["後ろの外装と整備口", "外装と背の支持壁の包絡。配線経路、ヒンジ付き裏蓋、通風・交換口の詳細メッシュは ext1 未設計。開口やねじ位置を固定できないので設計未定として残す。既存旧案の背面部材図は補助参照。"],
};

const fmt = (values) => values.map((n) => n.toFixed(4)).join(" / ");
const xml = (text) => String(text).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
const go = (dir, filename, data) => writeFile(path.join(output, dir, filename), data, "utf8");
const raster = (dir, name) => sharp(path.join(output, dir, name + ".svg"))
  .png().toFile(path.join(output, dir, name + ".png"));

async function documentation(part) {
  const key = part.group;
  const [title, note] = detail[key];
  const box = [part.width_x, part.depth_y, part.height_z];
  const meshes = part.mesh_parts.map((item) => {
    const dimensions = item.max.map((v, i) => v - item.min[i]);
    const centre = item.max.map((v, i) => (v + item.min[i]) / 2);
    return `| ${item.name.replaceAll("|", "∣")} | ${fmt(dimensions)} | ${fmt(centre)} | ${item.materials.map(x=>x.replaceAll("|","∣")).join(" / ")} |`;
  });
  await go(key, "dimensions.md", [
    `# ${key} ${title}`, "", note, "",
    "**外形（X / Y / Z）** " + fmt(box) + " CG単位。",
    "**座標基準** `" + part.coordinates + "`。上部フェイシア部品の図面では X＝右、Y＝外殻の内側、Z＝文字の上。天板部品は天板ローカル。",
    "図面は同倍率の正投影と局所X中央の断面。細線には隠れた線が含まれる。複数の面を持つ部品は、網羅性のため外形の範囲と中心を表示する。",
    "仕上げの[全材質表](../G3/catalog.md)にここで使用している材質名の設定がある。色の見え方と濃さの目標は[承認v11](../../mechanism-tilt-cradle.v11-socket-axis.png)を優先。",
    "", "[寸法図SVG](drawing.svg) · [寸法図PNG](drawing.png) · [仕上げ見本](finishes.webp)", "",
    "| メッシュ部品 | X / Y / Z 寸法 | 取付中心の参考座標 | 材質 |",
    "|---|---|---|---|", ...meshes, "",
  ].join("\n"));
  let extra="";
  if (key.startsWith("P05")) {
    const png=`wing-${key.at(-1)}-v11-print-4096.png`;
    extra=`翼の絵柄は [v11復元PNG](../../../../outputs/cabinet-a-claude/codex-review-1/${png})。1254pxの生成画像を4096pxへ拡大。承認CGの隠れた原画は未発見。上面のUV 6〜63%、丸み63〜76%、前面76〜94%。各区間は弧長で配分。`;
  }
  if (key==="P03" || key==="P11") extra="カード画像はゲームのプロジェクト素材。販売・配布用ライセンスは別途確認。";
  const extras = key==="P09" ? "- 配線図と座標は \`tools/blender/cab_a_build.py\` の TRACES。" : "";
  await go(key, "SOURCES.md", `# ${key} 出典\n\n- 形と反射のレンダーは \`${sources}\` のフレーム1。Claude/Codexのプロジェクト内部資料。モデル保存なし。数値は同一メッシュから採寸。\n- 外観の比較基準と詳細PNGは [A案 v11](../../mechanism-tilt-cradle.v11-socket-axis.png)。各方向は同一モデルのレンダー。仕上げ値はCGの試作設定。\n${extra ? "- "+extra+"\n" : ""}${extras ? extras+"\n" : ""}`);
  await raster(key,"drawing");
}

function finishLabel(name) {
  return name.replace(".png","").replace("oblique-45","3/4 +45°")
    .replace("-finish","").replace("-on"," · ON").replace("-off"," · OFF").toUpperCase();
}

async function board(part) {
  const folder = path.join(output,part,"finish");
  const states = (await readdir(folder)).some(name=>name.endsWith("-on.png")) ? ["on","off"] : ["finish"];
  const names=states.flatMap(state=>["front","oblique-45","right","rear"].map(dir=>dir+"-"+state+".png"));
  const cell=326, top=62, padding=19, width=4*cell+2*padding;
  const height=top+states.length*(cell+22)+padding;
  const content=await Promise.all(names.map(async(name,i)=>({
    input:await sharp(path.join(folder,name)).resize(cell-12,cell-12).toBuffer(),
    left:padding+i%4*cell,top:top+Math.floor(i/4)*(cell+22)+28,
  })));
  const labels=names.map((name,i)=>`<text x="${padding+i%4*cell}" y="${top+Math.floor(i/4)*(cell+22)+19}">${xml(finishLabel(name))}</text>`);
  const title=`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><g font-family="Arial,sans-serif" fill="#e5eef7" font-size="17"><text x="19" y="36" font-weight="bold" font-size="22">CABINET A / ${part} / FINISH REFERENCE</text>${labels.join("")}</g></svg>`;
  await sharp({create:{width,height,channels:3,background:"#141e2a"}})
    .composite([...content,{input:Buffer.from(title),left:0,top:0}])
    .webp({quality:92}).toFile(path.join(output,part,"finishes.webp"));
}

const swatch = (item) => item.base_linked ? item.base + "（テクスチャ入力）" : item.base;
const sheen = (roughness) => roughness <= .08 ? "強光沢" : roughness <= .27 ? "光沢〜半光沢" : roughness <= .5 ? "半光沢" : "つや消し";

async function catalog() {
  const builder = new Map();
  for (const group of measured.parts.filter((p)=>p.group!=="G1")) {
    for (const part of group.mesh_parts) {
      for (const material of part.materials) {
        if(!builder.has(material)) builder.set(material,new Set());
        builder.get(material).add(group.group);
      }
    }
  }
  for (const part of measured.parts.find(group=>group.group==="G1").mesh_parts) {
    const extraGroup = /^Target[_ ]/.test(part.name) ? "P12" :
      /^Outcome /.test(part.name) ? "P11" : /^Battle aperture/.test(part.name) ? "G5" : "G1";
    for (const material of part.materials) {
      if (!builder.has(material)) builder.set(material,new Set([extraGroup]));
    }
  }
  const grid=[...builder].sort(([a],[b])=>a.localeCompare(b)).map(([name,parts])=>{
    const m=model.material_nodes[name];
    return [name,[...parts].join(" / "),m ? swatch(m) : "ノード値なし",
      m ? sheen(m.roughness) : "未抽出",m?.roughness ?? "",m?.metallic ?? "",m?.transmission ?? "",
      m?.ior ?? "",m && m.emission_strength ? `${m.emission_linked ? "画像" : m.emission_hex} × ${m.emission_strength}` : "0"];
  });
  const keys=["材質","部品","色 HEX","つや","Roughness","Metallic","Transmission Weight","IOR","Emission（色・相対強度）"];
  await go("G3","catalog.md",[
    "# G3 仕上げカタログ", "",
    "Claude外装修正1・案AのBlender材質を抽出。数値はフレーム1のシェーダー値。HEXは線形値からsRGBに変換。透過ウェイト・EmissionはBlenderのパラメーターで、可視光透過率・ルーメンの実測ではない。",
    "仕上げはv11で確認。現試作と差が残る箇所は [主な差分](../README.md) と [照明](../M3/lighting.md)。",
    "", `| ${keys.join(" | ")} |`, `| ${keys.map(()=> "---").join(" | ")} |`,
    ...grid.map(z=>`| ${z.map(x=>String(x).replaceAll("|","∣")).join(" | ")} |`),"",
  ].join("\n"));
  const quote = (x) => '"'+String(x).replaceAll('"','""')+'"';
  await go("G3","catalog.csv","\uFEFF"+[keys,...grid].map(row=>row.map(quote).join(",")).join("\r\n"));
  await go("G3","SOURCES.md",`# G3 出典\n\n- \`${sources}\` の Principled BSDF。プロジェクト内部。ログの色・表示内容はゲーム実装／試写の区別をG5で確認。\n`);
}

async function targets() {
  const bounds = {
    P02:[260,65,1140,570], "P02-TOP":[95,0,1455,83], "P02-SPOT":[274,68,130,115],
    P03:[24,73,261,490], P04:[1373,74,273,491], "P05-L":[13,646,471,280],
    "P05-R":[1183,641,479,284], P08:[385,599,901,342], P09:[385,599,901,342],
    P10:[614,650,461,270], P11:[614,650,461,270], P12:[574,644,533,117],
  };
  await Promise.all(Object.entries(bounds).map(([id,[left,top,width,height]])=>
    sharp(concept).extract({left,top,width,height}).png().toFile(path.join(output,id,"v11-detail.png"))));
}

async function traces() {
  const scale=440;
  const center=610;
  const planX=x=>center+x*scale;
  const planY=y=>76-(y+.215)*scale;
  const colors={cyan:"#35D8FF", violet:"#B07BFF", amber:"#FFC354", green:"#5FFF91"};
  const section=measured.parts.find(part=>part.group==="P08").mesh_parts;
  const screws=section.filter(part=>part.name.startsWith("Table perimeter screw")).map(part=>{
    const x=planX((part.min[0]+part.max[0])/2);
    const y=planY((part.min[1]+part.max[1])/2);
    return `<circle cx="${x}" cy="${y}" r="5" fill="#dbe8f2"/>`;
  }).join("");
  const sockets=measured.parts.find(part=>part.group==="G1").mesh_parts;
  const local=measured.parts.find(part=>part.group==="P10").mesh_parts
    .find(part=>part.name==="Socket C chrome frame");
  const xOffsets=sockets.filter(part=>/^Socket [LCR] chrome frame$/.test(part.name))
    .map(part=>(part.min[0]+part.max[0])/2);
  const frames=xOffsets.map(offset=>`<rect x="${planX(offset+local.min[0])}" y="${planY(local.max[1])}" width="${(local.max[0]-local.min[0])*scale}" height="${(local.max[1]-local.min[1])*scale}" rx="12" fill="#0a1421" stroke="#abbae0" stroke-width="1.5"/>`).join("");
  const circuits=model.traces.map(([color,points,end],index)=>{
    const coord=points.map(([x,y])=>[planX(x),planY(y)]);
    const [startX,startY]=coord[0];
    const [endX,endY]=coord.at(-1);
    return `<g fill="${colors[color]}" stroke="${colors[color]}"><polyline points="${coord.map(pair=>pair.join(",")).join(" ")}" fill="none" stroke-width="${.0042*scale}"/><circle cx="${startX}" cy="${startY}" r="${.0075*scale}"/>${end ? `<circle cx="${endX}" cy="${endY}" r="${.0075*scale}"/>`:""}<text x="${startX-14}" y="${startY-6}" stroke="none">${index}</text></g>`;
  }).join("");
  const outline=[[-1.106,-1.107],[1.106,-1.107],[1.176,-1.037],[1.176,-.315],[1.076,-.215],[-1.076,-.215],[-1.176,-.315],[-1.176,-1.037]];
  await go("P09","traces.svg",`<svg xmlns="http://www.w3.org/2000/svg" width="1220" height="594"><rect width="1220" height="594" fill="#152333"/><g font-family="Arial" fill="#e1eef9" font-size="16"><text x="34" y="41" font-size="27">P09 / UNDER-GLASS TRACE PLAN</text><text x="890" y="46">DISPLAY / +Y</text><polygon fill="#15283b" stroke="#b9d0e8" points="${outline.map(([x,y])=>[planX(x),planY(y)].join(",")).join(" ")}"/>${frames}${screws}${circuits}<text x="34" y="536">TABLE LOCAL XY   /   BOARD PLANE Z = 0.002   /   TRACK DIAMETER 0.0042   /   NODE DIAMETER 0.015</text><path d="M35 575v-10h220v10" stroke="#e1eef9" fill="none"/><text x="35" y="559">0.50 CG units</text><text x="890" y="536">PLAYER / -Y</text></g></svg>`);
  await go("P09","traces.json",JSON.stringify(model.traces.map(([color,xy,endNode],id)=>
    ({id,color:colors[color],xy,endNode,centre_z:.002,width:.0042,nodeDiameter:.015})),null,2)+"\n");
  await raster("P09","traces");
}

async function g5() {
  const folder = path.join(output,"G5");
  await sharp(concept).extract({left:302,top:83,width:1067,height:533}).png()
    .toFile(path.join(folder,"v11-battle-aperture.png"));
  await copyFile(path.join(repo,"public/images/battle-assets/stage-day-field-cabinet.v2.webp"),
    path.join(folder,"live-background-candidate.webp"));
  const zones=[
    [1,"#58cafa",25,73,266,465,"reader, outlet & shells"],
    [1,"#58cafa",1367,70,278,490,"DRAW assembly and fixed windows"],
    [1,"#58cafa",7,619,1650,315,"wings and deck"],
    [2,"#5fe397",310,84,1055,526,"battle surface: live Pixi/Canvas"],
    [2,"#5fe397",85,7,1365,56,"HUD, counters and buttons"],
    [2,"#5fe397",1420,446,198,103,"live log"],
    [3,"#ffbf67",1320,720,340,220,"composited review hand"],
  ];
  const marks=zones.map(([n,c,x,y,w,h,desc])=>
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12" stroke="${c}" stroke-width="4" fill="none"/><circle cx="${x+14}" cy="${y+15}" r="11" fill="${c}"/><text x="${x+14}" y="${y+21}" fill="#142036" text-anchor="middle">${n}<title>${xml(desc)}</title></text>`).join("");
  const overlay=Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1669" height="1045"><g font-family="Arial" font-weight="bold" font-size="17">${marks}<text x="30" y="975" fill="#58cafa">1  PHYSICAL CABINET</text><text x="430" y="975" fill="#5fe397">2  LIVE UI / DOM OR PIXI</text><text x="878" y="975" fill="#ffbf67">3  REVIEW COMPOSITE</text><text x="30" y="1010" fill="#e5edf4">Player card data and socket face art are replaceable display textures. Hand cards become a live overlay in game.</text></g></svg>`);
  await sharp({create:{width:1669,height:1045,channels:3,background:"#172333"}})
    .composite([{input:concept,left:0,top:0},{input:overlay,left:0,top:0}]).png()
    .toFile(path.join(folder,"v11-layers.png"));
  await writeFile(path.join(folder,"v11-layer-drawing.svg"),`<svg xmlns="http://www.w3.org/2000/svg" width="1669" height="1045" viewBox="0 0 1669 1045"><image width="1669" height="942" href="../../mechanism-tilt-cradle.v11-socket-axis.png"/><g font-family="Arial" font-size="17">${marks}<text x="40" y="990">1 Physical • 2 Live game • 3 Review composite</text></g></svg>`,"utf8");
}

async function exploded() {
  const marks=[
    ["P02-TOP",737,186,664,114],["P02",565,253,451,195],["P02-SPOT",982,332,1046,250],
    ["P14",1231,362,1335,339],["P03",321,384,205,392],["P04",1144,539,1290,601],
    ["P05-L",266,666,97,627],["P05-R",1085,844,1308,851],
    ["P11",703,576,643,507],["P12",868,566,941,524],["P10",689,631,947,649],
    ["P09",617,681,458,647],["P08",697,751,633,764],["P13",638,715,596,833],
    ["P06",602,829,451,765],["P07",768,852,864,789],["P01",941,971,1011,1040],
  ];
  const flags=marks.map(([name,x,y,tx,ty])=>`<path d="M${x},${y} L${tx},${ty}" stroke="#9af3ff" fill="none" stroke-width="2.3"/><circle cx="${x}" cy="${y}" r="4" fill="#9af3ff"/><rect x="${tx-43}" y="${ty-15}" width="86" height="27" rx="6" fill="#15273b" stroke="#9af3ff"/><text x="${tx}" y="${ty+4}" text-anchor="middle">${name}</text>`).join("");
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="1450" height="1080"><g font-family="Arial" fill="#e7f4ff" font-size="15" font-weight="bold">${flags}<text x="32" y="44" font-size="25">CABINET A / G4 EXPLODED ASSEMBLY</text></g></svg>`;
  await sharp(path.join(output,"G4/exploded-3q.png")).composite([{input:Buffer.from(svg)}])
    .png().toFile(path.join(output,"G4/exploded-labelled.png"));
  await go("G4","exploded.svg",svg.replace("<g font-family",'<image href="exploded-3q.png" width="1450" height="1080"/><g font-family'));
}

for (const dir of ["G3","G5"]) await mkdir(path.join(output,dir),{recursive:true});
for (const part of measured.parts) {
  await documentation(part);
  await board(part.group);
}
await Promise.all([raster("G2","section"),catalog(),g5(),exploded(),targets(),traces()]);
