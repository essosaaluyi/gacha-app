import type { PreviewFighter } from "./roster";
import { defaultFraming, resolvePortraitBox, sameFraming, type PortraitFraming } from "./framing";

export const sceneVideo = "/videos/battle-assets/destiny-title/scene.v1.mp4";
const fps = 60;
const revealFrame = 56;
const titleSettledFrame = 78;
const previewTime = 102 / fps;

const vertexSource = `
  attribute vec2 position;
  varying vec2 uv;
  void main() {
    gl_Position = vec4(position, 0.0, 1.0);
    uv = vec2(position.x + 1.0, 1.0 - position.y) * 0.5;
  }
`;

const fragmentSource = `
  precision highp float;
  varying vec2 uv;
  uniform sampler2D movie, leftPortrait, rightPortrait, leftCard, rightCard, leftBackdrop, rightBackdrop;
  uniform vec4 leftBox, rightBox;
  uniform vec2 movedPortraits;
  uniform float frame;

  vec3 moviePart(vec2 origin, vec2 size) {
    vec2 pixel = clamp(uv * size, vec2(0.5), size - vec2(0.5));
    return texture2D(movie, (origin + pixel) / vec2(1920.0, 1080.0)).rgb;
  }

  vec3 blendOver(vec3 base, vec3 premultiplied, float alpha) {
    return premultiplied + base * (1.0 - alpha);
  }

  vec3 blendScreen(vec3 base, vec3 light) {
    return 1.0 - (1.0 - base) * (1.0 - light);
  }

  vec3 portraitColor(sampler2D source, sampler2D palette, vec2 p, vec4 box, float moved, vec3 backdrop) {
    vec2 position = p - box.xy;
    vec2 imageUv = position / box.zw;
    vec3 color = texture2D(source, imageUv).rgb;
    if (moved < 0.5) return color;
    vec2 edges = min(position, box.zw - position);
    float distanceToEdge = min(edges.x, edges.y);
    if (distanceToEdge >= 32.0) return color;

    // The low-resolution palette is fixed to each half of the stage so no
    // photograph edges stretch across the empty area around a portrait.
    vec2 washUv = vec2(fract(uv.x * 2.0), uv.y);
    vec3 wash = (
      texture2D(palette, washUv + vec2(-0.16, -0.14)).rgb +
      texture2D(palette, washUv + vec2( 0.16, -0.14)).rgb +
      texture2D(palette, washUv + vec2(-0.16,  0.14)).rgb +
      texture2D(palette, washUv + vec2( 0.16,  0.14)).rgb
    ) * 0.25;
    vec3 atmosphere = mix(backdrop, wash * 0.62, 0.84);
    return mix(atmosphere, color, smoothstep(-12.0, 32.0, distanceToEdge));
  }

  vec3 cornerCard(vec3 base, sampler2D image, vec2 point, vec2 center, float angle, vec3 edgeColor) {
    vec2 offset = point - center;
    float c = cos(angle), s = sin(angle);
    vec2 local = mat2(c, -s, s, c) * offset;
    if (abs(local.x) > 53.0 || abs(local.y) > 76.0) return base;
    vec2 q = abs(local) - vec2(42.0, 65.0);
    float edge = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - 8.0;
    vec3 color = mix(vec3(0.025, 0.032, 0.070), edgeColor, smoothstep(-2.1, -0.8, edge));
    if (abs(local.x) < 46.0 && abs(local.y) < 68.0) {
      color = texture2D(image, local / vec2(92.0, 136.0) + 0.5).rgb;
    }
    return mix(base, color, 1.0 - smoothstep(0.7, 2.0, edge));
  }

  void main() {
    vec2 tile = vec2(960.0, 540.0);
    vec3 light = moviePart(vec2(0.0), tile);
    if (frame < ${revealFrame}.0) {
      gl_FragColor = vec4(light, 1.0);
      return;
    }

    vec2 p = uv * vec2(1920.0, 1080.0);
    bool left = uv.x < 0.5;
    vec3 color;
    if (left) {
      color = portraitColor(leftPortrait, leftBackdrop, p, leftBox, movedPortraits.x, vec3(0.028, 0.072, 0.100));
    } else {
      color = portraitColor(rightPortrait, rightBackdrop, p, rightBox, movedPortraits.y, vec3(0.054, 0.038, 0.086));
    }

    vec3 back = moviePart(vec2(960.0, 0.0), tile);
    float backAlpha = moviePart(vec2(960.0, 540.0), vec2(480.0, 540.0)).r;
    color = blendOver(color, back, backAlpha);
    if (frame < ${titleSettledFrame}.0) color = blendScreen(color, light);

    vec3 front = moviePart(vec2(0.0, 540.0), tile);
    float frontAlpha = moviePart(vec2(1440.0, 540.0), vec2(480.0, 540.0)).r;
    color = blendOver(color, front, frontAlpha);
    if (left) {
      color = cornerCard(color, leftCard, p, vec2(86.0, 944.0), -0.122173, vec3(0.58, 0.93, 0.89));
    } else {
      color = cornerCard(color, rightCard, p, vec2(1834.0, 941.0), 0.122173, vec3(0.78, 0.66, 0.97));
    }
    if (frame >= ${titleSettledFrame}.0) color = blendScreen(color, light);
    gl_FragColor = vec4(color, 1.0);
  }
`;

function compileShader(gl: WebGLRenderingContext, type: number, source: string) {
  const shader = gl.createShader(type);
  if (!shader) throw new Error("Unable to allocate the preview shader.");
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return shader;
  const message = gl.getShaderInfoLog(shader);
  gl.deleteShader(shader);
  throw new Error(message ?? "Unable to compile the preview shader.");
}

function linkProgram(gl: WebGLRenderingContext) {
  const vertex = compileShader(gl, gl.VERTEX_SHADER, vertexSource);
  const fragment = compileShader(gl, gl.FRAGMENT_SHADER, fragmentSource);
  const program = gl.createProgram();
  if (!program) throw new Error("Unable to allocate the preview program.");
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  if (gl.getProgramParameter(program, gl.LINK_STATUS)) return program;
  const message = gl.getProgramInfoLog(program);
  gl.deleteProgram(program);
  throw new Error(message ?? "Unable to link the preview program.");
}

function makeTexture(gl: WebGLRenderingContext, slot: number) {
  const texture = gl.createTexture();
  if (!texture) throw new Error("Unable to allocate a preview texture.");
  gl.activeTexture(gl.TEXTURE0 + slot);
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return texture;
}

function breathing(frame: number) {
  const pose = Math.floor(Math.floor(frame / fps % 3 * 24 + 1e-8) / 4);
  const turn = pose / 18 * 2 * Math.PI;
  return [
    [1.8 * Math.sin(turn * 7), 1.5 * Math.sin(turn * 11)],
    [1.6 * Math.sin(turn * 5 + 1.1), 1.9 * Math.sin(turn * 9 + .65)],
  ];
}

function alignToPreviewPixel(value: number) {
  return Math.round(value * 2 / 3) * 1.5;
}

export function createTitlePreview(
  canvas: HTMLCanvasElement,
  video: HTMLVideoElement,
  onPairDrawn: (key: string) => void,
  onError: (message: string) => void,
  initialTime = previewTime,
) {
  const context = canvas.getContext("webgl", { alpha: false, antialias: false });
  if (!context) throw new Error("このブラウザーでは対戦プレビューを表示できません。");
  const gl = context;

  const program = linkProgram(gl);
  gl.useProgram(program);
  const quad = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const position = gl.getAttribLocation(program, "position");
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
  const textures = ["movie", "leftPortrait", "rightPortrait", "leftCard", "rightCard", "leftBackdrop", "rightBackdrop"].map((name, slot) => {
    gl.uniform1i(gl.getUniformLocation(program, name), slot);
    return makeTexture(gl, slot);
  });
  gl.viewport(0, 0, canvas.width, canvas.height);
  const boxes = ["leftBox", "rightBox"].map((name) => gl.getUniformLocation(program, name));
  const movedPortraits = gl.getUniformLocation(program, "movedPortraits");
  const frameUniform = gl.getUniformLocation(program, "frame");

  const images = new Map<string, Promise<HTMLImageElement>>();
  const cardThumbnail = document.createElement("canvas");
  cardThumbnail.width = 144;
  cardThumbnail.height = 216;
  const cardContext = cardThumbnail.getContext("2d");
  if (cardContext) cardContext.imageSmoothingQuality = "high";
  const backdropThumbnail = document.createElement("canvas");
  backdropThumbnail.width = 12;
  backdropThumbnail.height = 12;
  const backdropContext = backdropThumbnail.getContext("2d");
  if (backdropContext) backdropContext.imageSmoothingQuality = "high";
  let pair: { key: string; fighters: readonly [PreviewFighter, PreviewFighter] } | undefined;
  let adjustment: { key: string; sides: readonly [PortraitFraming, PortraitFraming] } | undefined;
  let lastDrawn = "";
  let selection = 0;
  let frameRequest = 0;
  let disposed = false;
  const hasVideoFrameCallback = typeof video.requestVideoFrameCallback === "function";

  function loadImage(src: string) {
    const cached = images.get(src);
    if (cached) return cached;
    const img = new Image();
    img.src = src;
    const decoded = img.decode().then(() => img).catch((error) => {
      images.delete(src);
      throw error;
    });
    images.set(src, decoded);
    return decoded;
  }

  function upload(slot: number, source: TexImageSource) {
    gl.activeTexture(gl.TEXTURE0 + slot);
    gl.bindTexture(gl.TEXTURE_2D, textures[slot]);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
  }

  function draw(seconds: number) {
    if (!pair || disposed || video.seeking || video.readyState < video.HAVE_CURRENT_DATA) return;
    const frame = Math.round(seconds * fps);
    const offsets = breathing(frame);
    const left = adjustment?.key === pair.key ? adjustment.sides[0] : defaultFraming;
    const right = adjustment?.key === pair.key ? adjustment.sides[1] : defaultFraming;
    upload(0, video);
    gl.uniform1f(frameUniform, frame);
    const edgeBlend = pair.fighters.map(({ box }, side) => {
      const [dx, dy] = offsets[side];
      const framing = side === 0 ? left : right;
      const [x, y, width, height] = resolvePortraitBox(box, side === 0 ? "player" : "enemy", framing);
      gl.uniform4f(boxes[side], alignToPreviewPixel(x + dx), alignToPreviewPixel(y + dy),
        alignToPreviewPixel(width), alignToPreviewPixel(height));
      const start = side * 960;
      const exposed = x > start || x + width < start + 960 || y > 0 || y + height < 1080;
      return Number(exposed || !sameFraming(framing, defaultFraming));
    });
    gl.uniform2f(movedPortraits, edgeBlend[0], edgeBlend[1]);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    if (lastDrawn !== pair.key) {
      lastDrawn = pair.key;
      onPairDrawn(pair.key);
    }
  }

  function displayMatchup() {
    if (!pair || video.readyState < video.HAVE_METADATA) return;
    if (Math.abs(video.currentTime - initialTime) > .001) {
      video.currentTime = initialTime;
    } else {
      draw(initialTime);
    }
  }

  function frameReady() {
    draw(video.currentTime);
  }

  function scheduleFrames() {
    if (disposed) return;
    if (hasVideoFrameCallback) {
      frameRequest = video.requestVideoFrameCallback((_, metadata) => {
        draw(metadata.mediaTime);
        scheduleFrames();
      });
    } else {
      frameRequest = requestAnimationFrame(() => {
        if (!video.paused) frameReady();
        scheduleFrames();
      });
    }
  }

  function mediaError() {
    video.pause();
    onError("プレビューを読み込めませんでした。");
  }

  video.addEventListener("loadedmetadata", displayMatchup);
  video.addEventListener("loadeddata", frameReady);
  video.addEventListener("seeked", frameReady);
  video.addEventListener("ended", frameReady);
  video.addEventListener("error", mediaError);
  canvas.addEventListener("webglcontextlost", mediaError);
  scheduleFrames();

  return {
    async select(player: PreviewFighter, enemy: PreviewFighter) {
      const revision = ++selection;
      video.pause();
      try {
        const sources = await Promise.all([player.portrait, enemy.portrait, player.card, enemy.card].map(loadImage));
        if (disposed || revision !== selection) return false;
        sources.forEach((source, index) => {
          if (index < 2) {
            upload(index + 1, source);
            backdropContext?.clearRect(0, 0, backdropThumbnail.width, backdropThumbnail.height);
            backdropContext?.drawImage(source, 0, 0, backdropThumbnail.width, backdropThumbnail.height);
            upload(index + 5, backdropContext ? backdropThumbnail : source);
            return;
          }
          if (!cardContext) {
            upload(index + 1, source);
            return;
          }
          cardContext.clearRect(0, 0, cardThumbnail.width, cardThumbnail.height);
          cardContext.drawImage(source, 0, 0, cardThumbnail.width, cardThumbnail.height);
          upload(index + 1, cardThumbnail);
        });
        pair = { key: `${player.id}/${enemy.id}`, fighters: [player, enemy] };
        lastDrawn = "";
        displayMatchup();
        return true;
      } catch {
        if (!disposed && revision === selection) onError("キャラクターの画像を読み込めませんでした。");
        return false;
      }
    },
    setFraming(key: string, player: PortraitFraming, enemy: PortraitFraming) {
      adjustment = { key, sides: [player, enemy] };
      if (pair?.key === key && video.paused) displayMatchup();
    },
    play() {
      video.currentTime = 0;
      return video.play();
    },
    dispose() {
      disposed = true;
      video.pause();
      if (hasVideoFrameCallback) video.cancelVideoFrameCallback(frameRequest);
      else cancelAnimationFrame(frameRequest);
      video.removeEventListener("loadedmetadata", displayMatchup);
      video.removeEventListener("loadeddata", frameReady);
      video.removeEventListener("seeked", frameReady);
      video.removeEventListener("ended", frameReady);
      video.removeEventListener("error", mediaError);
      canvas.removeEventListener("webglcontextlost", mediaError);
      textures.forEach((texture) => gl.deleteTexture(texture));
      gl.deleteBuffer(quad);
      gl.deleteProgram(program);
    },
  };
}
