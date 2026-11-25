// Fetch selected openly licensed photographs from cached Commons metadata.
// Respect server rate limits. This is a manual authoring utility, not runtime code.
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
const dir='outputs/lower-deck-design/codex-material-review';
const dest='design-ref/lower-deck/materials';
const all=(await Promise.all((await fs.readdir(dir)).filter(n=>n.startsWith('commons-')).map(async n=>JSON.parse(await fs.readFile(path.join(dir,n),'utf8'))))).flat();
const wanted=[
 ['B1-acrylic/01-edge-lit','File:Edge lit.JPG'],
 ['B1-acrylic/02-edge-led-panel','File:Edge-lit LED Panel.jpg'],
 ['B1-acrylic/03-edge-backlight','File:Motorola TFT LED Display 72014152001AA - part of the backlight edge-lit-1164.jpg'],
 ['B1-acrylic/04-drilled-led-hole','File:Acrylic drilling a hole for a led.jpg'],
 ['B2-felt/01-table','File:Billiards table 2.jpg'],
 ['B2-felt/02-table','File:Billiards table 4.jpg'],
 ['B2-felt/03-room','File:Château de Malmaison - Salle de billard 001.jpg'],
 ['B3-brass/01-hinge-open','File:Maple St HouseDetails Brass Hinge Open.jpg'],
 ['B3-brass/02-hinge-closed','File:MapleSt HouseDetails Brass Hinge Closed 2 Carrollton, New Orleans.jpg'],
 ['B3-brass/03-hinge-knuckles','File:Carrollton New Orleans hinge brass inside.jpg'],
 ['B4-fasteners/01-phillips-head','File:Phillips screw head.jpg'],
 ['B4-fasteners/02-phillips-screw','File:Phillips screw.jpg'],
 ['B5-leather/01-black-grain','File:Black worn leather jacket detail 1.jpg'],
 ['B5-leather/02-black-grain','File:Black worn leather jacket detail 3.jpg'],
 ['B6-coated-metal/01-case','File:Cooler Master Elite Midnight Black Mini-ITX Case 3 2019-02-16.jpg'],
 ['B6-coated-metal/02-case','File:Cooler Master Elite Midnight Black Mini-ITX Case 4 2019-02-16.jpg'],
];
let out=[];
for(const[name,title]of wanted){
 const page=all.find(a=>a.title===title&&a.imageinfo?.[0]);
 if(!page){console.log('MISSING METADATA',title);continue;}
 const info=page.imageinfo[0];
 const license=info.extmetadata?.LicenseShortName?.value||'';
 if(!/CC0|CC BY|Public domain/.test(license))throw new Error('Unverified licence '+title);
 const file=path.join(dest,name+'.png');
 if(!await fs.access(file).then(()=>true,()=>false)){
  const response=await fetch(info.url,{headers:{'User-Agent':'GachaAppMaterialResearch/1.0 (local reference preparation)'}});
  if(response.status===429){console.log('RATE LIMIT; Retry-After:',response.headers.get('retry-after'));break;}
  if(!response.ok){console.log('HTTP',response.status,title);continue;}
  const bytes=Buffer.from(await response.arrayBuffer());
  await fs.mkdir(path.dirname(file),{recursive:true});
  await sharp(bytes,{limitInputPixels:160000000}).png().toFile(file);
  console.log('SAVED',name,bytes.length);
  await new Promise(resolve=>setTimeout(resolve,5000));
 }
 out.push({file:file.replaceAll('\\','/'),title,info,conversion:'Lossless PNG decode; no crop, sharpening, exposure or color grading. Source metadata retained here.'});
}
// Preserve earlier successes if a subsequent run is rate-limited.
const manifest=path.join(dest,'B-photo-sources.json');
const previous=await fs.readFile(manifest,'utf8').then(JSON.parse,()=>[]);
const merged=new Map(previous.map(x=>[x.file,x]));for(const r of out)merged.set(r.file,r);
await fs.writeFile(manifest,JSON.stringify([...merged.values()],null,2));
console.log('Total references',merged.size);
