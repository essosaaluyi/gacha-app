// GLSL for the gacha opening. Every material shares t (seconds), c (stage
// colour), r (0 plain, 1 rainbow) and a (opacity).
import * as THREE from "three";

const COMMON = `
uniform float t,r,a; uniform vec3 c; varying vec2 v; varying vec3 w;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float fb(vec2 p){float k=.5,s=0.;for(int i=0;i<5;i++){s+=k*n(p);p=p*2.03+7.1;k*=.5;}return s;}
vec3 rb(float x){return .5+.5*cos(6.2832*(x+vec3(0.,.33,.67)));}
vec3 tone(vec3 k,float m,float x){return mix(k,rb(x)*1.25,m);}
`;
const VERTEX = `varying vec2 v; varying vec3 w;
void main(){v=uv;vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}`;

export function glow(
  fragment: string,
  uniforms: Record<string, { value: unknown }> = {},
  options: THREE.ShaderMaterialParameters = {},
) {
  return new THREE.ShaderMaterial({
    uniforms: { t: { value: 0 }, c: { value: new THREE.Color() }, r: { value: 0 }, a: { value: 1 }, ...uniforms },
    vertexShader: VERTEX,
    fragmentShader: COMMON + fragment,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    ...options,
  });
}

/** Energy streaming along the tunnel wall. */
export const TUNNEL = `uniform float z,s,flow;
void main(){
  float A=v.x,d=w.z-flow;
  float f=fb(vec2(A*9.+sin(d*.03)*.6,d*.035));
  float l=pow(n(vec2(A*150.,d*.02+t*.2)),7.)*2.6*s+pow(n(vec2(A*60.,d*.05)),5.)*1.1;
  float g=smoothstep(.42,.85,f),dist=z-w.z,fog=smoothstep(4.,26.,dist)*exp(-dist*.011);
  vec3 k=tone(c,r,A*2.+d*.01+t*.2);
  gl_FragColor=vec4((k*(g*.55+l)+vec3(1.)*l*.18)*fog*a,1.);
}`;

/** Rays from a bright point. */
export const FLARE = `
void main(){
  vec2 p=(v-.5)*2.;float l=length(p),g=atan(p.y,p.x);
  vec2 q1=vec2(cos(g+t*.10),sin(g+t*.10)),q2=vec2(cos(g-t*.16),sin(g-t*.16));
  float ry=.35+.65*pow(n(q1*7.+l*1.5-t*1.2),2.)+.9*pow(n(q2*20.+l*2.-t*1.5),5.);
  float e=smoothstep(1.,0.,l);vec3 k=tone(c,r,g/6.28+l*.6-t*.3);
  gl_FragColor=vec4((k*ry*e*e*1.6+vec3(1.)*pow(e,9.)*1.8)*a,1.);
}`;

/** The magic seal on a gate; k is how far it has cracked. */
export const SEAL = `uniform float k;
float ring(float l,float q,float z){return smoothstep(z,0.,abs(l-q));}
float tri(vec2 p,float s,float z){float d=max(dot(p,vec2(0.,-1.)),max(dot(p,vec2(.866,.5)),dot(p,vec2(-.866,.5))));return smoothstep(z,0.,abs(d-s));}
void main(){
  vec2 p=(v-.5)*2.;float l=length(p),g=atan(p.y,p.x),q=t*.35;
  mat2 m=mat2(cos(q),-sin(q),sin(q),cos(q));vec2 p1=m*p,p2=p*m;
  float o=ring(l,.96,.012)+ring(l,.90,.006)+ring(l,.70,.010)+ring(l,.355,.012)+.7*ring(l,.40,.006);
  float a1=atan(p1.y,p1.x),cell=floor(a1/6.2832*48.),f=fract(a1/6.2832*48.),yy=(l-.72)/.16;
  if(yy>0.&&yy<1.){vec2 u=vec2(f,yy);float gl=0.;
    for(int i=0;i<4;i++){float z=h(vec2(cell,float(i))),z2=h(vec2(cell+9.,float(i)+3.));
      gl=max(gl,z>.5?smoothstep(.07,.02,abs(u.x-.2-.6*z2))*step(.12,u.y)*step(u.y,.88):smoothstep(.09,.02,abs(u.y-.15-.7*z2))*step(.15,u.x)*step(u.x,.85));}
    o+=gl*.75;}
  o+=tri(p2,.35,.009)+tri(-p2,.35,.009);
  o+=.6*smoothstep(.12,.03,abs(fract(g/6.2832*72.)-.5))*step(.62,l)*step(l,.67);
  float soft=exp(-abs(l-.80)*9.)*.10+exp(-l*6.)*.18;vec3 kk=tone(c,r,g/6.2832+l-t*.3);
  float cr=0.;
  if(k>0.){float e=1e3;
    for(int i=0;i<13;i++){float b=float(i)*.4833+h(vec2(float(i),2.))*.4;
      float wv=(n(vec2(l*7.,float(i)*5.))-.5)*.42+(n(vec2(l*26.,float(i)*9.))-.5)*.10;
      float d=abs(sin((g-b-wv)*.5))*l*2.;if(cos(g-b-wv)>0.)e=min(e,d);}
    float re=k*(.75+.25*n(vec2(g*4.,1.)));
    cr=smoothstep(.016*k+.004,0.,e)*smoothstep(re,re-.15,l)+.35*smoothstep(.07*k,0.,e)*smoothstep(re,re-.2,l);}
  gl_FragColor=vec4((kk*(o*1.5+soft)+vec3(1.)*o*.25+(kk*.8+vec3(.15))*cr*.5)*a*smoothstep(1.,.97,l),1.);
}`;

/** The pack's sealed edge leaking light (k) and a gloss sweep (g). */
export const SEAM = `uniform float k,g;
void main(){
  float y=v.y-.91,sw=pow(max(0.,1.-abs(v.x*.8+v.y*.45-g)*5.),3.),s=exp(-abs(y)*85.)+exp(-abs(y)*26.)*.3;
  float msk=smoothstep(0.,.05,v.x)*smoothstep(1.,.95,v.x);s*=msk;
  sw*=smoothstep(.02,.05,v.x)*smoothstep(.98,.95,v.x)*smoothstep(.02,.04,v.y)*smoothstep(.985,.97,v.y);
  float jag=.55+.6*n(vec2(v.x*16.,t*9.));vec3 q=tone(c,r,v.x*.7+t*.7);
  gl_FragColor=vec4(q*s*jag*k*2.6+vec3(1.)*exp(-abs(y)*190.)*msk*k*1.6+vec3(1.,.97,.9)*sw*.55,1.);
}`;

export const AURA = `
void main(){
  vec2 p=(v-.5)*2.;float l=length(p*vec2(1.25,.95)),g=atan(p.y,p.x);
  vec2 q1=vec2(cos(g+t*.16),sin(g+t*.16)),q2=vec2(cos(g-t*.22),sin(g-t*.22));
  // Two fans of rays turning against each other, with light running out along them.
  float run=.55+.9*n(vec2(q1.x*6.+q1.y*9.,l*5.-t*4.2));
  float ry=(pow(n(q1*8.+3.),2.)*.9+pow(n(q2*23.+9.),4.)*1.7)*run,e=smoothstep(1.,.2,l);
  float fl=fb(vec2(cos(g)*3.+9.,sin(g)*3.+l*3.-t*1.8));vec3 q=tone(c,r,g/6.2832+l*.5-t*.25);
  gl_FragColor=vec4(q*(ry*e*e*1.35+smoothstep(.45,.9,fl)*e*.9+pow(e,4.)*.35)*a,1.);
}`;

/** The pillar of light out of the torn mouth. */
export const BEAM = `uniform float k;
void main(){
  float y=v.y,x=(v.x-.5)/(.20+.34*y),e=smoothstep(1.,.25,abs(x));
  float ry=.25+pow(n(vec2(x*5.+t*.4,t*.5)),2.)*1.1+pow(n(vec2(x*17.-t*.5,t*.9+4.)),4.)*1.6;
  vec3 q=tone(c,r,x*.35+y*.3-t*.4);float fy=exp(-y*2.1)*smoothstep(0.,.03,y);
  gl_FragColor=vec4((q*ry*e*fy*1.7+vec3(1.)*exp(-y*9.)*e*.55)*k,1.);
}`;

export const SPARK = `
void main(){
  vec2 p=(v-.5)*2.;float l=length(p),g=atan(p.y,p.x);
  float s=exp(-l*9.)*2.+pow(max(0.,1.-abs(p.x)),3.)*exp(-abs(p.y)*70.)+pow(max(0.,1.-abs(p.y)),3.)*exp(-abs(p.x)*70.);
  s+=exp(-l*3.)*pow(n(vec2(g*8.,t*9.)),3.)*1.6;
  gl_FragColor=vec4((tone(c,r,g/6.28)*s+vec3(1.)*exp(-l*16.)*2.)*a*smoothstep(1.,.7,l),1.);
}`;

/** Light round a 2x3 card on a 4x5 plane. */
export const HALO = `uniform float k;
void main(){
  vec2 p=(v-.5)*vec2(4.,5.),q=abs(p)-vec2(1.,1.5);
  float d=length(max(q,0.))+min(max(q.x,q.y),0.),g=atan(p.y,p.x);
  float s=(exp(-max(d,0.)*7.)*.9+exp(-max(d,0.)*26.)*1.1)*(.75+.5*n(vec2(g*6.,t*1.6)));
  vec2 b=smoothstep(vec2(2.,2.5),vec2(1.6,2.1),abs(p));
  gl_FragColor=vec4(tone(c,r,g/6.2832+t*.35)*s*k*step(-.06,d)*b.x*b.y,1.);
}`;

/** Gloss on a card face; k is where the band sits, so tilting moves it. */
export const SHEEN = `uniform float k;
void main(){
  float d=v.x*.8+v.y*.45,s=pow(max(0.,1.-abs(d-k)*4.),3.);
  gl_FragColor=vec4((mix(vec3(1.,.98,.92),rb(d*1.5+k*.8),r)*s*.75+rb(d*1.7+k*1.4)*r*.10)*a,1.);
}`;

/** A spotlight: the lamp is at the top edge, dust drifts through the beam. */
export const CONE = `
void main(){
  float y=1.-v.y,x=(v.x-.5)/(.03+.30*y),e=pow(max(0.,1.-x*x),1.5);
  float d=.7+.6*fb(vec2(v.x*7.+t*.12,y*5.-t*.35));
  gl_FragColor=vec4(mix(c,vec3(1.),.5)*e*d*exp(-y*1.5)*smoothstep(1.,.55,y)*a*.75,1.);
}`;

/** The pool of light on the floor. */
export const POOL = `
void main(){
  vec2 p=(v-.5)*2.;float l=length(p);
  float s=pow(max(0.,1.-l),1.8)*(.55+.7*fb(p*vec2(9.,5.)+3.));
  gl_FragColor=vec4(mix(c,vec3(1.),.4)*s*a,1.);
}`;

/** Zoom blur, colour split, flash, blackout, inversion, grey. */
export const FINISH = {
  uniforms: {
    tDiffuse: { value: null }, split: { value: 0 }, blur: { value: 0 }, flash: { value: 0 },
    flashColour: { value: new THREE.Vector3() }, black: { value: 0 }, invert: { value: 0 }, seed: { value: 0 },
  },
  vertexShader: `varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`,
  fragmentShader: `uniform sampler2D tDiffuse;uniform float split,blur,flash,black,invert,seed;uniform vec3 flashColour;varying vec2 v;
void main(){
  vec2 d=v-.5;vec3 o=vec3(0.);float W=0.;
  for(int i=0;i<12;i++){float f=float(i)/11.;vec2 u=v-d*f*blur;float k=1.-f*.6;
    o+=vec3(texture2D(tDiffuse,u-d*split).r,texture2D(tDiffuse,u).g,texture2D(tDiffuse,u+d*split).b)*k;W+=k;}
  o/=W;o*=1.-dot(d,d)*.75;
  o=mix(o,clamp((.5-o)*1.35+.5,0.,1.),invert);
  o=(o*(1.-flash*.45)+(o*1.6+flashColour)*flash)*(1.-black);
  o+=(fract(sin(dot(gl_FragCoord.xy+seed*61.,vec2(12.9898,78.233)))*43758.5453)-.5)*.012;
  gl_FragColor=vec4(o,1.);
}`,
};
