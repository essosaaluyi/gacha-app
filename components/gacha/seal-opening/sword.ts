// The sword that comes out of the depth of the picture and sticks in the screen.
//
// It lives in the space of shatter.ts: the camera looks along -x, the glass of
// the screen stands at x = 0, and what is nearer is larger because it is nearer.
import * as THREE from "three";
import { TAU, clamp01, inCubic, mix, pulse, rand, smooth, span } from "./motion";
import { STUDIO } from "./studio";

const BLADE = 3.7;
const LENGTH = 5.2;
/** It leaves the sealed gate this long before the first beat. */
export const FLIGHT = 0.3;
/** How far the point sticks out of the glass after each beat of the sound. */
const DEPTHS = [0.12, 0.32, 0.56];
const CHIPS = 150;
const STREAKS = 26;

/** Cross sections joined into a skin; every corner keeps its own flat face. */
function loft(rings: number[][][], part: number, out: { p: number[]; k: number[] }, heat?: (corner: number) => number) {
  const put = (ring: number, corner: number) => {
    const c = corner % rings[ring].length;
    out.p.push(...rings[ring][c]);
    out.k.push(part, heat ? heat(c) : 0);
  };
  for (let r = 0; r < rings.length - 1; r++) {
    for (let c = 0; c < rings[r].length; c++) {
      put(r, c); put(r + 1, c); put(r, c + 1);
      put(r, c + 1); put(r + 1, c); put(r + 1, c + 1);
    }
  }
}

/** Point at the origin, hilt towards -x; y is the width, z the thickness. */
function swordGeometry() {
  const out = { p: [] as number[], k: [] as number[] };
  // A hexagonal blade with a groove, a long point, and a waist above the guard.
  const shape: [number, number][] = [[0, 0.002], [0.10, 0.034], [0.35, 0.085], [0.8, 0.148], [1.3, 0.192], [1.75, 0.205], [2.5, 0.175], [3.02, 0.165], [3.1, 0.31], [3.3, 0.15], [BLADE, 0.14]];
  loft(shape.map(([x, w]) => {
    const t = Math.min(0.062, w * 0.34);
    const groove = x > 0.5 ? 0.35 : 1;
    return [[w, 0], [w * 0.62, t], [w * 0.17, t], [0, t * groove], [-w * 0.17, t], [-w * 0.62, t], [-w, 0], [-w * 0.62, -t], [-w * 0.17, -t], [0, -t * groove], [w * 0.17, -t], [w * 0.62, -t]].map(([y, z]) => [-x, y, z]);
  }), 0, out, (corner) => (corner === 0 || corner === 6 ? 1 : corner === 3 || corner === 9 ? -1 : 0));
  // The guard: two horns that reach forward along the blade.
  const guard: number[][][] = [];
  for (let i = -36; i <= 36; i++) {
    const s = i / 36;
    const far = Math.abs(s);
    const thick = 0.115 * (1 - far) ** 0.7 + 0.03 + 0.045 * Math.exp(-(((far - 0.8) / 0.09) ** 2));
    const size = far === 1 ? 0.002 : thick;
    const x = -BLADE - 0.05 + 0.42 * far ** 2.4;
    guard.push(Array.from({ length: 16 }, (_, c) => (c / 16) * TAU).map((a) => [x + Math.cos(a) * size, s * 0.72, Math.sin(a) * size * 0.85]));
  }
  loft(guard, 1, out);
  const round = (x: number, r: number, corners: number, twist = 0) => Array.from({ length: corners }, (_, i) => {
    const a = (i / corners) * TAU + twist;
    return [x, Math.cos(a) * r, Math.sin(a) * r];
  });
  loft(Array.from({ length: 25 }, (_, i) => round(-BLADE - 0.1 - i * 0.045, 0.072 + (i % 2) * 0.014, 10, i * 0.12)), 3, out);
  loft(Array.from({ length: 13 }, (_, i) => (i / 12) * Math.PI).map((a) => round(-LENGTH + 0.18 + Math.cos(a) * 0.16, 0.003 + Math.sin(a) * 0.155, 20)), 1, out);
  for (const side of [-1, 1]) loft([[0.1, 0.1], [0.17, 0.065], [0.21, 0.002]].map(([z, r]) => round(0, r, 14).map(([, y, x]) => [-BLADE - 0.05 + x, y, z * side])), 2, out);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(out.p, 3));
  geometry.setAttribute("kind", new THREE.Float32BufferAttribute(out.k, 2));
  return geometry;
}

const CUT = "uniform float cut;void keep(float x){if(x*cut<0.)discard;}";

export function createSword(hits: readonly number[], drive: number) {
  const body = new THREE.Scene();
  const front = new THREE.Scene();
  /** -1 draws what is still behind the glass, 1 what has come through, 0 all of it. */
  const cut = { value: 0 };
  const metal = new THREE.ShaderMaterial({
    uniforms: { after: { value: 0 }, cut, heat: { value: 0 }, burn: { value: 0 }, gleam: { value: 0 } },
    vertexShader: `attribute vec2 kind;varying vec3 w,l;varying vec2 k;
void main(){k=kind;l=position;vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}`,
    fragmentShader: `varying vec3 w,l;varying vec2 k;uniform float heat,burn,gleam;
${STUDIO}
${CUT}
void main(){
  keep(w.x);
  vec3 v=normalize(cameraPosition-w),m=normalize(cross(dFdx(w),dFdy(w)));if(dot(m,v)<0.)m=-m;
  vec3 r=reflect(-v,m),mirror=studio(normalize(r+w*vec3(.10,.35,.45)));
  float rim=pow(1.-max(dot(m,v),0.),3.),lights=dot(mirror,vec3(.333));
  vec3 c=mirror*mirror*vec3(.50,.56,.70)+vec3(.010,.013,.026)+vec3(.55,.70,1.)*rim*.5;
  if(k.x<.5){
    // Polished steel mirrors a room of soft lights; the facets break them up.
    float s=l.x*1.25+m.y*2.1+m.z*1.4+l.y*1.6;
    float band=smoothstep(.55,1.,sin(s*2.4))+.55*smoothstep(.75,1.,sin(s*6.1+1.3));
    c+=mix(vec3(.16,.23,.44),vec3(.75,.84,1.),band)*(.16+.62*band);
    c+=vec3(1.)*exp(-pow((l.x+4.2-gleam*5.5+l.y*1.2)*5.,2.))*1.3;
  }
  if(k.x>.5&&k.x<1.5){float band=smoothstep(.45,1.,sin(dot(m,vec3(2.1,3.4,4.6))+l.y*3.));c=mirror*vec3(1.15,.70,.20)*.55+vec3(.16,.075,.012)+band*vec3(1.,.80,.42)*.75+rim*vec3(1.,.7,.3)*.5;}
  if(k.x>1.5&&k.x<2.5)c=vec3(1.,.72,.25)*(.55+1.3*heat)+mirror*.6;
  if(k.x>2.5)c=mirror*vec3(.10,.09,.12)+vec3(.012)+rim*.10;
  if(k.x<.5){
    // The cutting edges burn, and so do the signs in the groove.
    float hot=smoothstep(.55,.80,k.y),groove=smoothstep(.30,.95,-k.y)*step(l.x,-.8)*step(-3.0,l.x);
    vec2 q=vec2(fract(l.x*7.)-.5,l.y*34.);float id=floor(l.x*7.);
    float sign=max(smoothstep(.10,.05,abs(q.x+.16*sin(id*7.3)*q.y)),smoothstep(.10,.05,abs(q.y*.5+.25*sin(id*3.1)))*step(abs(q.x),.34));
    c+=vec3(1.,.95,.84)*hot*(1.5+.5*heat);
    c+=vec3(1.5,.86,.28)*groove*(.25+.9*sign)*(.7+1.2*heat);
  }
  c=mix(c,vec3(2.2,1.75,1.05)*(.55+.45*max(dot(m,v),0.)),burn);
  gl_FragColor=vec4(c/(1.+.22*max(c.r,max(c.g,c.b))),1.);
}`,
    side: THREE.DoubleSide,
  });
  const geometry = swordGeometry();
  const sword = new THREE.Mesh(geometry, metal);
  sword.matrixAutoUpdate = false;
  sword.frustumCulled = false;
  body.add(sword);

  // ---- the light it drags along
  const dummy = new THREE.Object3D();
  const trail = new THREE.ShaderMaterial({
    uniforms: { a: { value: 0 } },
    vertexShader: "varying float u;void main(){u=-position.x;gl_Position=projectionMatrix*viewMatrix*modelMatrix*instanceMatrix*vec4(position,1.);}",
    fragmentShader: "uniform float a;varying float u;void main(){float k=a*(1.-u)*smoothstep(0.,.06,u);gl_FragColor=vec4(vec3(1.,.90,.62)*k,k*.35);}",
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  });
  const streaks = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(-0.5, 0, 0), trail, STREAKS);
  for (let i = 0; i < STREAKS; i++) {
    const angle = rand(i + 71) * TAU;
    const reach = 0.16 + 0.75 * rand(i + 72) ** 1.6;
    dummy.position.set(-0.3 - 2.5 * rand(i + 73), Math.cos(angle) * reach, Math.sin(angle) * reach);
    dummy.scale.set(4 + 9 * rand(i + 74), 0.006 + 0.016 * rand(i + 75), 0.006 + 0.016 * rand(i + 76));
    dummy.updateMatrix();
    streaks.setMatrixAt(i, dummy.matrix);
  }
  streaks.frustumCulled = false;
  sword.add(streaks);

  /** A star at the point while it is still far away. */
  const star = new THREE.ShaderMaterial({
    uniforms: { a: { value: 0 } },
    vertexShader: "uniform float a;varying vec2 q;void main(){q=position.xy*2.;vec4 p=viewMatrix*modelMatrix*vec4(0.,0.,0.,1.);p.xy+=position.xy*(.25-p.z*.34);p.z+=.1;gl_Position=projectionMatrix*p;}",
    fragmentShader: "uniform float a;varying vec2 q;void main(){vec2 d=abs(q);float r=length(q),k=exp(-r*9.)*1.5+.016/(d.y+.010)*max(0.,1.-d.x*1.1)*exp(-d.x*3.)+.010/(d.x+.010)*max(0.,1.-d.y*1.6)*exp(-d.y*5.);k*=a*smoothstep(1.,.5,r);gl_FragColor=vec4(vec3(1.,.93,.74)*k,min(k,1.)*.4);}",
    transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  });
  const starMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), star);
  starMesh.frustumCulled = false;
  sword.add(starMesh);

  // ---- splinters: thrown out on every beat, then nearly still in the air
  const splinter = new THREE.ShaderMaterial({
    uniforms: { after: { value: 0 } },
    vertexShader: "varying vec3 w,b;attribute vec3 corner;void main(){b=corner;vec4 p=modelMatrix*instanceMatrix*vec4(position,1.);w=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}",
    fragmentShader: `varying vec3 w,b;
${STUDIO}
void main(){
  vec3 v=normalize(cameraPosition-w),m=normalize(cross(dFdx(w),dFdy(w)));if(dot(m,v)<0.)m=-m;
  vec3 mirror=studio(reflect(-v,m));float e=min(b.x,min(b.y,b.z)),line=1.-smoothstep(.0,.035,e),lights=dot(mirror,vec3(.333));
  float a=clamp(.30+.60*lights*lights+line*.55,0.,1.);
  gl_FragColor=vec4((mirror*vec3(.62,.78,1.)*.8+line*vec3(.95,.98,1.)+vec3(.02,.06,.16))*a,a);
}`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  });
  const chipGeometry = new THREE.BufferGeometry();
  chipGeometry.setAttribute("position", new THREE.Float32BufferAttribute([-0.5, -0.35, 0, 0.6, -0.2, 0, -0.1, 0.6, 0], 3));
  chipGeometry.setAttribute("corner", new THREE.Float32BufferAttribute([1, 0, 0, 0, 1, 0, 0, 0, 1], 3));
  const chips = new THREE.InstancedMesh(chipGeometry, splinter, CHIPS);
  chips.frustumCulled = false;
  front.add(chips);

  const right = new THREE.Vector3();
  const up = new THREE.Vector3();
  const near = new THREE.Vector3(1, 0, 0);
  const entry = new THREE.Vector3();
  const along = new THREE.Vector3();
  const wide = new THREE.Vector3();
  const thick = new THREE.Vector3();
  const tip = new THREE.Vector3();
  const basis = new THREE.Matrix4();
  let tall = false;

  /** Where the point is: metres in front of (or behind) the glass. */
  const reachAt = (now: number) => {
    const first = hits[0];
    if (now < first) return -15 * (1 - inCubic(span(now, first - FLIGHT, first)) * 0.55 - 0.45 * span(now, first - FLIGHT, first));
    let reach = DEPTHS[0] * (1 - Math.exp(-(now - first) / 0.012));
    hits.slice(1).forEach((at, i) => { if (now > at) reach += (DEPTHS[i + 1] - DEPTHS[i]) * (1 - Math.exp(-(now - at) / 0.018)); });
    reach += 0.05 * span(now, hits[2], drive);
    // It tears itself loose, and everything breaks with it.
    return reach + 9 * inCubic(span(now, drive, drive + 0.42)) + 2.2 * span(now, drive, drive + 0.42);
  };

  const pose = (now: number) => {
    const reach = reachAt(now);
    const close = smooth(clamp01(1 + reach / 9));
    // Seen almost end on while it is far away, and from the side once it is here.
    const x = tall ? mix(0.02, 0.15, close) : mix(0.05, 0.40, close);
    const y = tall ? mix(0.05, 0.36, close) : mix(0.03, 0.20, close);
    along.copy(near).addScaledVector(right, -x).addScaledVector(up, -y).normalize();
    tip.copy(entry).addScaledVector(along, reach);
    let ring = 0;
    for (const at of hits) ring = Math.max(ring, pulse(now - at, 0.1));
    const strain = span(now, drive - 0.55, drive);
    const shiver = 0.020 * ring * Math.sin(now * 190) + 0.008 * strain * Math.sin(now * 140);
    wide.crossVectors(along, near).normalize();
    thick.crossVectors(along, wide).normalize();
    const roll = 0.42 + (reach < 0 ? reach * 0.09 : 0) + shiver * 1.5;
    const a = wide.clone().multiplyScalar(Math.cos(roll)).addScaledVector(thick, Math.sin(roll));
    const b = thick.multiplyScalar(Math.cos(roll)).addScaledVector(wide, -Math.sin(roll));
    // The blade rings around the point where the glass holds it.
    along.addScaledVector(a, shiver).normalize();
    basis.makeBasis(along, a, b).setPosition(tip);
    sword.matrix.copy(basis);
    sword.matrixWorldNeedsUpdate = true;
    metal.uniforms.heat.value = Math.max(ring, strain, 0.15);
    metal.uniforms.burn.value = now < hits[0] ? 0.9 : 0.9 * pulse(now - hits[0], 0.09);
    metal.uniforms.gleam.value = span(now, hits[2] + 0.35, hits[2] + 1.15);
    star.uniforms.a.value = now < hits[0] ? span(now, hits[0] - FLIGHT, hits[0] - FLIGHT * 0.7) * 1.2 : 0;
    const fast = now < hits[0] ? span(now, hits[0] - FLIGHT, hits[0] - FLIGHT * 0.5) : Math.max(1 - span(now, hits[0], hits[2] + 0.1), span(now, drive, drive + 0.1));
    trail.uniforms.a.value = 0.8 * fast;
    streaks.visible = fast > 0;
  };

  const throwChips = (now: number) => {
    for (let i = 0; i < CHIPS; i++) {
      const at = hits[i % hits.length];
      const age = now - at;
      const angle = rand(i + 200) * TAU;
      const wild = rand(i + 300);
      const speed = 0.10 + 1.0 * rand(i + 400) ** 1.7;
      // A sudden throw that the stopped world catches, and the rest when it breaks.
      const loose = Math.max(0, now - drive - 0.05);
      const travel = speed * (1 - Math.exp(-age * 11)) + 0.035 * age * speed + loose * loose * 9 * speed;
      dummy.position.copy(entry)
        .addScaledVector(right, Math.cos(angle) * travel)
        .addScaledVector(up, Math.sin(angle) * travel * 0.8)
        .addScaledVector(near, 0.03 + travel * (0.15 + 1.1 * wild));
      const spin = (1 - Math.exp(-age * 9)) * 7 + age * 0.35 + loose * 8;
      dummy.rotation.set(rand(i + 500) * 6 + spin * (wild - 0.3), rand(i + 600) * 6 + spin * 0.7, rand(i + 700) * 6);
      const size = age < 0 ? 0 : 0.010 + 0.085 * rand(i + 800) ** 4;
      dummy.scale.set(size, size * (0.22 + 0.75 * rand(i + 900)), size);
      dummy.updateMatrix();
      chips.setMatrixAt(i, dummy.matrix);
    }
    chips.instanceMatrix.needsUpdate = true;
  };

  return {
    body, front, cut, pose, throwChips, entry,
    /** Set up the corners of the picture for this screen. */
    frame: (isTall: boolean) => {
      tall = isTall;
      if (tall) { right.set(0, 0, -1); up.set(0, 1, 0); entry.set(0, -0.36, 0.13); } else { right.set(0, 1, 0); up.set(0, 0, 1); entry.set(0, -0.36, -0.15); }
    },
    dispose: () => { geometry.dispose(); metal.dispose(); starMesh.geometry.dispose(); star.dispose(); streaks.geometry.dispose(); streaks.dispose(); trail.dispose(); chipGeometry.dispose(); chips.dispose(); splinter.dispose(); },
  };
}

/** Broken glass around one point of the screen, over the picture already drawn. */
export const CRACKS = {
  vertexShader: "varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}",
  fragmentShader: `uniform sampler2D picture;uniform vec2 centre;uniform float aspect,reach,flash,pixel;varying vec2 u;
vec2 h2(vec2 p){p=vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3)));return fract(sin(p)*43758.5453);}
const float N=17.;
float spoke(float i){return (i+.75*(h2(vec2(mod(i,N),3.)).x-.5))*6.28318/N;}
float knot(float i,float k){return .030*pow(1.72,k)*(.72+.62*h2(vec2(mod(i,N),k+9.)).x);}
float apart(vec2 p,vec2 a,vec2 b){vec2 e=b-a;return (e.x*(p.y-a.y)-e.y*(p.x-a.x))/length(e);}
void main(){
  vec2 d=(u-centre)*vec2(max(aspect,1.),max(1./aspect,1.));float r=length(d)+1e-4,angle=atan(d.y,d.x);if(angle<0.)angle+=6.28318;
  // Straight cracks run out from the point, straight ones join them: a web of plates.
  float i=floor(angle*N/6.28318);
  if(angle<spoke(i))i-=1.;else if(angle>=spoke(i+1.))i+=1.;
  float from=spoke(i),to=spoke(i+1.);
  vec2 A=vec2(cos(from),sin(from)),B=vec2(cos(to),sin(to));
  float real=9.;vec2 id=vec2(mod(i,N),0.);
  for(float k=0.;k<8.;k++){
    // Here and there a plate stayed whole.
    if(h2(vec2(mod(i,N),k+40.)).y<.22)continue;
    float side=apart(d,A*knot(i,k),B*knot(i+1.,k));
    real=min(real,abs(side));if(side<0.)id.y=k+1.;
  }
  // Wide plates crack once more, off centre.
  float half_=mix(from,to,.3+.4*h2(id+21.).x),inner=knot(i,max(id.y-1.,0.));
  float split=step(.42,h2(id+17.).y)*step(2.,id.y);
  vec2 C=vec2(cos(half_),sin(half_))*inner,D=vec2(cos(mix(from,to,h2(id+23.).x)),sin(mix(from,to,h2(id+23.).x)))*inner*2.4;
  float cutAcross=apart(d,C,D);
  float spokes=min(abs(d.x*A.y-d.y*A.x),abs(d.x*B.y-d.y*B.x));
  real=min(real,spokes);
  if(split>.5){real=min(real,abs(cutAcross));if(cutAcross>0.)id+=vec2(.37,.11);}
  vec2 tilt=h2(id+7.)-.5;
  float on=smoothstep(0.,.04,reach*(.62+.7*h2(vec2(id.x,3.)).x)-r);
  float w=max(.0011,pixel*.9)*(.75+1.1*h2(id+31.).x);
  float line=(1.-smoothstep(w*.5,w*1.5,real))*on;
  float bevel=(1.-smoothstep(w,w*5.,real))*on;
  vec2 bend=tilt*(.030*smoothstep(.02,.4,r)+.006)*on;
  vec3 c=vec3(texture2D(picture,u+bend*.9).r,texture2D(picture,u+bend).g,texture2D(picture,u+bend*1.12).b);
  c*=1.+tilt.x*.42*on;
  c=mix(c,c*.35+vec3(.02,.04,.10),bevel*.35*step(0.,tilt.y));
  c+=bevel*step(tilt.y,0.)*vec3(.12,.16,.22);
  // Alternating bright and dark lines stay visible on a pale and on a dark picture.
  c=mix(c,mix(vec3(.01,.03,.12),vec3(1.),step(.38,h2(id+11.).y)),line*.95);
  // Crushed to white powder where the blade stands.
  float crush=on*smoothstep(.085,.015,r+.03*tilt.x);
  c=mix(c,vec3(.93,.97,1.)*(.65+.6*h2(id+5.).x),crush*.8);
  c+=flash*(vec3(1.,.96,.88)*exp(-r*7.)*1.6+.18);
  gl_FragColor=vec4(c,1.);
}`,
};
