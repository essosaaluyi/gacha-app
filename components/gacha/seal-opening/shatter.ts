// A sword comes out of the depth and sticks in the screen, the world stops in
// negative around it, and when it tears itself loose the screen breaks like glass.
//
// The pieces, the camera and the way they fly are the owner's own: they were read
// out of screenbreak.blend, the scene behind the original film. The picture on
// the pieces is whatever the opening was showing. The sword has
// taken the place of the small crystal dagger of the original.
import * as THREE from "three";
import { pulse, span } from "./motion";
import { STUDIO } from "./studio";
import { CRACKS, FLIGHT, createSword } from "./sword";

const DATA = "/images/gacha-opening/shatter.v2.bin";
/** The original composition laid the scene's first frame here, at 30 frames a second. */
const FIRST_FRAME_AT = 18.625;
const RATE = 30;
/** Everything has left the picture by now. */
export const SHATTER_ENDS = FIRST_FRAME_AT + 88 / RATE;
/** The sword tears itself loose: frame 52, as the dagger did. */
const DRIVE = FIRST_FRAME_AT + 51 / RATE;
/** Frames in which the pieces move fast enough to smear. */
const FAST: [number, number][] = [[46, 58], [77, 89]];

type Block = [number, number];
type Header = {
  first: number; last: number;
  cells: { n: number; p: Block; q: Block; k: Block }[];
  /** Position and turn of every piece (and of a dagger no longer used): at rest, then frame by frame. */
  rest: Block; track: Block;
  camera: [number, number, number];
};
export type ShatterData = { header: Header; numbers: Float32Array };

export async function loadShatter(signal: AbortSignal): Promise<ShatterData> {
  const response = await fetch(DATA, { signal });
  if (!response.ok) throw new Error("Shatter data missing");
  const bytes = await response.arrayBuffer();
  const length = new DataView(bytes).getUint32(0, true);
  return {
    header: JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 4, length))) as Header,
    numbers: new Float32Array(bytes, 4 + length),
  };
}

export function createShatter({ header, numbers }: ShatterData, hits: readonly number[]) {
  const sword = createSword(hits, DRIVE);
  const block = ([start, length]: Block) => numbers.subarray(start, start + length);
  const rest = block(header.rest);
  const track = block(header.track);
  const count = header.cells.length + 1;
  const [eyeX, eyeY, eyeZ] = header.camera;
  const eye = new THREE.PerspectiveCamera(30, 1, 0.02, 30);
  eye.position.set(eyeX, eyeY, eyeZ);
  const restView = { value: new THREE.Matrix4() };
  const after = { value: 0 };
  const picture = { value: null as THREE.Texture | null };
  const behind = { value: null as THREE.Texture | null };
  const place = (values: Float32Array, at: number, position: THREE.Vector3, turn: THREE.Quaternion) => {
    position.fromArray(values, at * 7);
    turn.fromArray(values, at * 7 + 3);
  };
  const scene = new THREE.Scene();
  const one = new THREE.Vector3(1, 1, 1);
  const position = new THREE.Vector3();
  const turn = new THREE.Quaternion();
  const nextPosition = new THREE.Vector3();
  const nextTurn = new THREE.Quaternion();

  const pieces = header.cells.map((cell, i) => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(block(cell.p), 3));
    geometry.setAttribute("normal", new THREE.BufferAttribute(block(cell.q), 3));
    geometry.setAttribute("face", new THREE.BufferAttribute(block(cell.k), 1));
    place(rest, i, position, turn);
    const material = new THREE.ShaderMaterial({
      uniforms: { restView, after, picture, behind, home: { value: new THREE.Matrix4().compose(position, turn, one) } },
      vertexShader: `attribute float face;uniform mat4 restView,home;varying vec3 n,w;varying vec4 s;varying float f;
void main(){f=face;n=mat3(modelMatrix)*normal;s=restView*home*vec4(position,1.);vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}`,
      fragmentShader: `uniform sampler2D picture,behind;varying vec3 n,w;varying vec4 s;varying float f;
${STUDIO}
void main(){
  vec3 m=normalize(n),v=normalize(cameraPosition-w);if(dot(m,v)<0.)m=-m;
  vec3 r=reflect(-v,m);
  float turned=1.-smoothstep(.94,1.,m.x),rim=pow(1.-max(dot(m,v),0.),3.);
  vec3 front=texture2D(picture,clamp(s.xy/s.w*.5+.5,.001,.999)).rgb+studio(r)*(.05+.5*rim)*turned;
  // The broken edges are thick glass: a flat face, but what it mirrors and what
  // shines through it change with the spot looked at.
  vec2 u=gl_FragCoord.xy/vec2(textureSize(behind,0));
  vec3 inside=refract(-v,m,.68);
  vec3 mirror=studio(normalize(r+w*vec3(.2,.9,1.1)));
  vec3 depth=studio(normalize(inside*vec3(-1.,1.,1.)+w*vec3(0.,1.3,-1.2)));
  // Bent more towards the ends of a face, and softened like seen through thick glass.
  vec3 through=vec3(0.);
  float grain=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
  for(int i=0;i<10;i++)through+=texture2D(behind,clamp(u+(m.yz*.16+w.yz*.10)*(.55+.09*(float(i)+grain)),0.,1.)).rgb*.1;
  float glow=smoothstep(-.9,1.,dot(w,vec3(.3,.9,.6))+m.y*.5);
  vec3 dark=vec3(.030,.016,.006)+mirror*vec3(1.,.62,.24)*.70+depth*vec3(.42,.20,.06)*.30;
  vec3 pale=mix(vec3(.34,.23,.11),vec3(.80,.68,.48),glow)*(.30+.30*depth)+mirror*vec3(1.,.92,.78)*.36+through*.72;
  // One green and one rose light sit in the glass, as in the original render.
  float a=dot(w.yz-vec2(-.30,.02),w.yz-vec2(-.30,.02)),b=dot(w.yz-vec2(.34,.10),w.yz-vec2(.34,.10)),c=dot(w.yz-vec2(-.72,-.02),w.yz-vec2(-.72,-.02));
  pale+=vec3(.16,.42,.15)*(exp(-a*34.)+.7*exp(-b*40.))+vec3(.55,.15,.17)*.7*exp(-c*40.);
  vec3 side=hold(mix(dark,pale,.12+.88*after)+vec3(1.,.93,.80)*rim*.5);
  gl_FragColor=vec4(mix(side,front,step(.5,f)),1.);
}`,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geometry, material);
    return mesh;
  });

  for (const mesh of pieces) { mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; scene.add(mesh); }

  const pose = (frame: number) => {
    const at = Math.max(0, Math.min(header.last - header.first, frame - header.first));
    const from = Math.min(Math.floor(at), header.last - header.first - 1);
    pieces.forEach((mesh, i) => {
      place(track, from * count + i, position, turn);
      place(track, (from + 1) * count + i, nextPosition, nextTurn);
      mesh.matrix.compose(position.lerp(nextPosition, at - from), turn.slerp(nextTurn, at - from), one);
      mesh.matrixWorldNeedsUpdate = true;
    });
  };

  // ---- one smoothed layer, gathered from several moments when things move fast
  const layer = new THREE.WebGLRenderTarget(16, 16, { samples: 4 });
  const gathered = new THREE.WebGLRenderTarget(16, 16, { type: THREE.HalfFloatType, depthBuffer: false });
  const quad = new THREE.PlaneGeometry(2, 2);
  const copy = (texture: THREE.Texture, source: THREE.BlendingSrcFactor, target: THREE.BlendingDstFactor) => {
    const material = new THREE.ShaderMaterial({
      uniforms: { picture: { value: texture }, share: { value: 1 } },
      vertexShader: "varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}",
      fragmentShader: "uniform sampler2D picture;uniform float share;varying vec2 u;void main(){gl_FragColor=texture2D(picture,u)*share;}",
      transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: source, blendDst: target,
    });
    const mesh = new THREE.Mesh(quad, material);
    mesh.frustumCulled = false;
    const flat = new THREE.Scene();
    flat.add(mesh);
    return { flat, material };
  };
  const gather = copy(layer.texture, THREE.OneFactor, THREE.OneFactor);
  const lay = copy(gathered.texture, THREE.OneFactor, THREE.OneMinusSrcAlphaFactor);
  const flatCamera = new THREE.Camera();
  const size = new THREE.Vector2();
  const grab = (renderer: THREE.WebGLRenderer, known: THREE.Texture | null) => {
    renderer.getDrawingBufferSize(size);
    let texture = known as THREE.FramebufferTexture | null;
    if (!texture || texture.image.width !== size.x || texture.image.height !== size.y) {
      texture?.dispose();
      texture = new THREE.FramebufferTexture(size.x, size.y);
      texture.minFilter = texture.magFilter = THREE.LinearFilter;
    }
    renderer.copyFramebufferToTexture(texture);
    return texture;
  };
  /** The stopped world without the sword, and the same with everything on it. */
  const kept = { value: null as THREE.Texture | null };
  const lit = { value: null as THREE.Texture | null };
  const cracks = new THREE.ShaderMaterial({
    ...CRACKS, depthTest: false, depthWrite: false,
    uniforms: { picture: lit, centre: { value: new THREE.Vector2() }, aspect: { value: 1 }, reach: { value: 0 }, flash: { value: 0 }, pixel: { value: 0.001 } },
  });
  const cracksMesh = new THREE.Mesh(quad, cracks);
  cracksMesh.frustumCulled = false;
  const cracksScene = new THREE.Scene();
  cracksScene.add(cracksMesh);
  const plain = copy(layer.texture, THREE.OneFactor, THREE.ZeroFactor);
  plain.material.uniforms.picture = kept;
  const forget = () => { for (const one of [kept, lit, picture, behind]) { one.value?.dispose(); one.value = null; } };
  const centre = new THREE.Vector3();

  const aim = (renderer: THREE.WebGLRenderer, aspect: number) => {
    const tall = aspect < 1;
    // The pane is 16:9 and always covers the screen; on a tall one the whole scene lies on its side.
    const half = 0.985 * (tall ? Math.min(0.36, 0.2025 / aspect) : Math.min(0.2025, 0.36 / aspect));
    eye.fov = (2 * Math.atan(half) * 180) / Math.PI;
    eye.aspect = aspect;
    eye.up.set(0, tall ? 1 : 0, tall ? 0 : 1);
    eye.lookAt(eyeX - 1, eyeY, eyeZ);
    eye.updateProjectionMatrix();
    eye.updateMatrixWorld();
    sword.frame(tall);
    renderer.getDrawingBufferSize(size);
    layer.setSize(size.x, size.y);
    gathered.setSize(size.x, size.y);
    centre.copy(sword.entry).project(eye);
    cracks.uniforms.centre.value.set(centre.x * 0.5 + 0.5, centre.y * 0.5 + 0.5);
    cracks.uniforms.aspect.value = aspect;
    cracks.uniforms.pixel.value = 1 / Math.min(size.x, size.y);
  };
  /** Draw one scene over the canvas, smeared over `samples` moments. */
  const over = (renderer: THREE.WebGLRenderer, what: THREE.Scene, samples: number, at: (share: number) => void) => {
    renderer.setClearColor(0x000000, 0);
    renderer.setRenderTarget(gathered);
    renderer.clear();
    gather.material.uniforms.share.value = 1 / samples;
    for (let i = 0; i < samples; i++) {
      at(i / samples);
      renderer.setRenderTarget(layer);
      renderer.clear();
      renderer.render(what, eye);
      renderer.setRenderTarget(gathered);
      renderer.render(gather.flat, flatCamera);
    }
    renderer.setRenderTarget(null);
    renderer.render(lay.flat, flatCamera);
  };
  const drawSword = (renderer: THREE.WebGLRenderer, now: number, side: -1 | 0 | 1, moments: number) => {
    if (now > DRIVE + 0.42) return;
    const fast = now < hits[2] + 0.06 || now > DRIVE;
    sword.cut.value = side;
    over(renderer, sword.body, fast ? moments : 1, (share) => sword.pose(now - share / 60));
  };
  const drawCracks = (renderer: THREE.WebGLRenderer, now: number) => {
    lit.value = grab(renderer, lit.value);
    const grown = (at: number) => 1 - Math.exp(-Math.max(0, now - at) / 0.035);
    cracks.uniforms.reach.value = 0.20 * grown(hits[0]) + 0.28 * grown(hits[1]) + 0.52 * grown(hits[2]) + 0.10 * span(now, hits[2], DRIVE);
    cracks.uniforms.flash.value = Math.max(...hits.map((at) => pulse(now - at, 0.05)), 0.8 * span(now, DRIVE - 0.12, DRIVE));
    renderer.render(cracksScene, flatCamera);
  };
  const drawFront = (renderer: THREE.WebGLRenderer, now: number, moments: number) => {
    // Once it is loose nothing holds it back: all of it is on this side.
    drawSword(renderer, now, now > DRIVE + 0.03 ? 0 : 1, moments);
    if (now > DRIVE + 0.7) return;
    sword.throwChips(now);
    over(renderer, sword.front, 1, () => undefined);
  };
  const manual = (renderer: THREE.WebGLRenderer, work: () => void) => {
    const auto = renderer.autoClear;
    renderer.autoClear = false;
    renderer.setRenderTarget(null);
    work();
    renderer.setRenderTarget(null);
    renderer.setClearColor(0x000000, 1);
    renderer.autoClear = auto;
  };

  return {
    /** From here on the sword is in the picture. */
    startsAt: hits[0] - FLIGHT,
    has: () => kept.value !== null,
    /** Keep what is on the canvas right now. */
    take: (renderer: THREE.WebGLRenderer) => { kept.value = grab(renderer, kept.value); },
    drop: forget,
    /** The sword in flight, and then standing in the screen, over what is on the canvas. */
    stab: (renderer: THREE.WebGLRenderer, aspect: number, now: number, moments: number) => manual(renderer, () => {
      aim(renderer, aspect);
      if (now < hits[0]) { drawSword(renderer, now, 0, moments); return; }
      drawSword(renderer, now, -1, moments);
      drawCracks(renderer, now);
      drawFront(renderer, now, moments);
    }),
    /** The pieces over what is on the canvas; `open` is false while nothing lies behind them yet. */
    draw: (renderer: THREE.WebGLRenderer, aspect: number, now: number, open: boolean, moments: number) => manual(renderer, () => {
      const frame = 1 + (now - FIRST_FRAME_AT) * RATE;
      aim(renderer, aspect);
      restView.value.multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse);
      after.value = open ? span(frame, 55, 60) : 0;
      if (!open) {
        // The pieces carry the world, the sword and the cracks as they are now.
        renderer.render(plain.flat, flatCamera);
        drawSword(renderer, now, -1, moments);
        drawCracks(renderer, now);
        picture.value = grab(renderer, picture.value);
        renderer.setClearColor(0xfff1cf, 1);
        renderer.clear();
      }
      if (now <= DRIVE + 0.03) drawSword(renderer, now, -1, moments);
      behind.value = grab(renderer, behind.value);
      const samples = FAST.some(([from, to]) => frame > from && frame < to) ? moments : 1;
      over(renderer, scene, samples, (share) => pose(frame - 0.9 * share));
      drawFront(renderer, now, moments);
    }),
    dispose: () => {
      forget();
      sword.dispose();
      cracks.dispose();
      plain.material.dispose();
      layer.dispose();
      gathered.dispose();
      quad.dispose();
      for (const mesh of pieces) { mesh.geometry.dispose(); mesh.material.dispose(); }
      gather.material.dispose();
      lay.material.dispose();
    },
  };
}
