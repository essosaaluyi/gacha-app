// Repeatable 2K test maps. Roughness, metalness and normal are linear data.
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const size=2048;
const output=fileURLToPath(new URL("../../design-ref/cabinet-upgrade/production-v2/M2/",import.meta.url));
const modes=[
  {name:"white-satin",color:[238,240,243],roughness:.30,metalness:0,texture:.020,
    waves:[[97,69,.00025],[131,-113,.00017],[211,167,.00008]]},
  {name:"brushed-silver",color:[179,188,198],roughness:.24,metalness:.95,texture:.044,
    waves:[[2,97,.00040],[3,151,.00024],[-1,263,.00010],[5,307,.000065]]},
  {name:"black-gloss",color:[7,9,13],roughness:.20,metalness:.15,texture:.012,
    waves:[[13,26,.00025],[41,-30,.00013],[97,43,.00008]]},
  {name:"black-knurl",color:[21,24,28],roughness:.32,metalness:.75,texture:.049,
    waves:[[20,20,.0036],[20,-20,.0036],[40,40,.00068],[40,-40,.00068]]},
];
const byte=value=>Math.max(0,Math.min(255,Math.round(value*255)));

for (const mode of modes) {
  const folder=path.join(output,mode.name);
  await mkdir(folder,{recursive:true});
  const rgb=Buffer.alloc(size*size*3);
  const roughness=Buffer.alloc(size*size);
  const metalness=Buffer.alloc(size*size,byte(mode.metalness));
  const normal=Buffer.alloc(size*size*3);
  const waves=mode.waves.map(([fx,fy,amplitude],index)=>{
    const angle=2*Math.PI;
    return {sx:fx*angle/size,sy:fy*angle/size,dx:fx*angle*amplitude,
      dy:fy*angle*amplitude,phase:index*1.373,amplitude};
  });
  const weight=waves.reduce((acc,w)=>acc+w.amplitude,0);
  for (let y=0;y<size;y++) {
    for (let x=0;x<size;x++) {
      const i=y*size+x;
      let h=0;
      let dx=0;
      let dy=0;
      for (const w of waves) {
        const t=w.sx*x+w.sy*y+w.phase;
        const gradient=Math.cos(t);
        h+=w.amplitude*Math.sin(t);
        dx+=w.dx*gradient;
        dy+=w.dy*gradient;
      }
      h/=weight;
      const length=Math.hypot(dx,dy,1);
      normal[i*3]=byte(.5-dx/length*.5);
      normal[i*3+1]=byte(.5+dy/length*.5);
      normal[i*3+2]=byte(.5+1/length*.5);
      roughness[i]=byte(mode.roughness+h*mode.texture);
      for (let c=0;c<3;c++) rgb[i*3+c]=Math.round(mode.color[c]+h*2);
    }
  }
  const write=(name,data,channels)=>sharp(data,{raw:{width:size,height:size,channels}})
    .toColourspace(channels===3 ? "srgb" : "b-w").png().toFile(path.join(folder,name+".png"));
  await Promise.all([
    write("BaseColor",rgb,3),write("Roughness",roughness,1),
    write("Metallic",metalness,1),write("NormalGL",normal,3),
  ]);
}
