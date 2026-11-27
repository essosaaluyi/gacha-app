// Publish only the approved reference image and the curated production package to localhost.
import { copyFile, cp, mkdir, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repo=fileURLToPath(new URL("../../",import.meta.url));
const handoff=path.join(repo,"outputs/local-handoff/cabinet-a-production-v2");
const project="design-ref/cabinet-upgrade";
const packagePath=project+"/production-v2";
const modelFolder=path.join(repo,packagePath);
const concept=project+"/mechanism-tilt-cradle.v11-socket-axis.png";
const sources="design-ref/lower-deck/materials/SOURCES.md";
const artFolder="outputs/cabinet-a-claude/codex-review-1";
const artNames=["wing-L-v11-print-4096.png","wing-R-v11-print-4096.png"];
const sections=[
  ["G1","全体図",["drawing.png","drawing.svg","dimensions.md","finishes.webp"]],
  ["G2","縦断面",["section.png","section.svg","section-notes.md"]],
  ["G3","仕上げカタログ",["catalog.md","catalog.csv"]],
  ["G4","分解図",["exploded-labelled.png","exploded.svg","assembly.md"]],
  ["G5","v11の表示レイヤー",["v11-layers.png","v11-layer-drawing.svg","v11-battle-aperture.png","layers.md"]],
  ["M1","実物の仕上げ",["materials.md","materials-photo-board.webp"]],
  ["M2","2K PBR",["maps.md"]],
  ["M3","照明",["lighting.md","studio_small_09_2k.hdr"]],
  ["M4","発光",["emission.md"]],
  ["A1","動きの試写",["motion.md","ext1-tilt-flip.mp4","cabinet-a-mechanism.mp4","lower-deck-v2.mp4"]],
  ["A2","動きの時間",["timing.md"]],
];
const partNames={
  "P02":"白外装・銀ベゼル","P02-TOP":"表示ピル","P02-SPOT":"スポットライト",
  "P03":"読取器","P04":"DRAWと操作部","P05-L":"左翼","P05-R":"右翼",
  "P08":"天板キャリア","P09":"ガラス・回路","P10":"ソケット枠・井戸",
  "P11":"回転板・カード","P12":"ターゲットバー","P01":"土台・白い盆",
  "P06":"横軸・ドラム","P07":"支柱","P13":"ネジ・留め具","P14":"裏蓋の設計範囲",
};

await mkdir(handoff,{recursive:true});
await cp(modelFolder,path.join(handoff,packagePath),{recursive:true});
for (const relative of [concept,sources,...artNames.map(name=>artFolder+"/"+name)]) {
  const destination=path.join(handoff,relative);
  await mkdir(path.dirname(destination),{recursive:true});
  await copyFile(path.join(repo,relative),destination);
}

const link=(url,label)=>`<a href="${url}">${label}</a>`;
const fileLinks=(id,files)=>files.map(file=>link(`${packagePath}/${id}/${file}`,file)).join(" · ");
const rows=sections.map(([id,label,files])=>`<li><b>${id} ${label}</b>　${fileLinks(id,files)}</li>`);
const partRows=await Promise.all(Object.entries(partNames).map(async ([id,label])=>{
  const files=await readdir(path.join(modelFolder,id));
  const selected=["dimensions.md","drawing.png","drawing.svg","finishes.webp","v11-detail.png",
    "traces.png","traces.svg","face-layout.md","service-envelope.md"].filter(name=>files.includes(name));
  return `<li><b>${id} ${label}</b>　${fileLinks(id,selected)}</li>`;
}));
const html=`<!doctype html><html lang="ja"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>A筐体 v11 制作資料</title>
<style>body{background:#152130;color:#eef5fc;font:16px/1.65 system-ui}main{max-width:78ch;margin:auto;padding:2rem 1rem}a{color:#8ce6ff}li{margin:.6rem 0}ul{padding-left:1.5rem}</style>
<main><h1>A筐体 v11 制作資料</h1>
<p>${link(packagePath+"/README.md","制作資料の目次")} · ${link(concept,"承認v11")} · ${link("cabinet-a-production-v2.zip","一式 ZIP")}</p>
<p>Blenderの制作資料。寸法は外装修正1のCG試作、ゲーム画角の見た目は承認v11が基準です。</p>
<h2>全体・材質・動き</h2><ul>${rows.join("")}</ul>
<h2>部品</h2><ul>${partRows.join("")}</ul>
<h2>翼の再作画</h2><p>4K PNG。元のv11で隠れている箇所を補った既存の再作画です。</p>
<ul>${artNames.map(name=>`<li>${link(artFolder+"/"+name,name)}</li>`).join("")}</ul>
</main></html>`;
await writeFile(path.join(handoff,"index.html"),html,"utf8");
