/** A photo studio in a few lines: what polished surfaces mirror. The scene has z up and looks along -x. */
export const STUDIO = `uniform float after;
float box(vec3 r,vec3 d,float s){return smoothstep(s,s+.12,dot(r,normalize(d)));}
vec3 studio(vec3 r){
  vec3 c=mix(vec3(.02,.025,.05),vec3(.30,.33,.40),smoothstep(-.7,.9,r.z));
  c+=vec3(1.5,1.45,1.35)*box(r,vec3(.35,-.8,.75),.70);
  c+=vec3(.75,.95,1.25)*box(r,vec3(.25,.9,.10),.80);
  c+=vec3(1.1)*smoothstep(.10,.0,abs(r.z-.18+.25*r.y))*.8;
  c+=vec3(1.2,.9,.6)*box(r,vec3(-.8,-.1,-.4),.78);
  return c;
}
vec3 prism(float k){return .5+.5*cos(6.283*(k+vec3(0.,.33,.67)));}
// Bright glass keeps its colour instead of burning out.
vec3 hold(vec3 k){float l=max(k.r,max(k.g,k.b));return k*(l>.6?(.6+.4*(1.-exp(-(l-.6)*1.6)))/l:1.);}`;
