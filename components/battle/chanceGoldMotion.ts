export const CHANCE_GOLD_WIDTH = 1250;
export const CHANCE_GOLD_HEIGHT = 618;
export const CHANCE_GOLD_ATLAS = "/images/battle-assets/slotfx/chance-gold-glyphs.v1.webp";

const COUNT_START = 490;
const COUNT_END = 1230;
const IMPACT_MS = 1540;
const LAND_MS = 1900;
const REST_HEIGHT = 362;
const CELL_WIDTH = 384;
const CELL_HEIGHT = 400;
const COLUMNS = 4;
const ADVANCE = 365;
const PLUS_ADVANCE = 250;
const CENTER_X = CHANCE_GOLD_WIDTH / 2;
const CENTER_Y = CHANCE_GOLD_HEIGHT / 2;
const clamp = (value: number) => Math.max(0, Math.min(1, value));
const easeOut = (value: number) => 1 - (1 - value) ** 3;

let atlas: HTMLImageElement | undefined;

export function loadChanceGoldAtlas() {
  if (!atlas || (atlas.complete && atlas.naturalWidth === 0)) {
    atlas = new Image();
    atlas.src = CHANCE_GOLD_ATLAS;
  }
  return atlas;
}

export function chanceGoldTiming(elapsed: number, points: number, reducedMotion = false) {
  const count = clamp((elapsed - COUNT_START) / (COUNT_END - COUNT_START));
  const approach = easeOut(count);
  const punch = clamp((elapsed - COUNT_END) / (IMPACT_MS - COUNT_END)) ** 2.4;
  const settle = easeOut(clamp((elapsed - IMPACT_MS) / (LAND_MS - IMPACT_MS)));
  const recoil = Math.sin(Math.PI * settle);
  const incomingHeight = 112 + 364 * approach + 220 * punch;
  return {
    visible: elapsed >= COUNT_START,
    displayed: reducedMotion ? points : Math.floor(points * count ** 1.13),
    height: reducedMotion ? REST_HEIGHT : incomingHeight * (1 - settle) + REST_HEIGHT * settle - 19 * recoil,
    x: reducedMotion ? CENTER_X : CENTER_X + (108 * (1 - approach) + 32 * punch) * (1 - settle),
    y: reducedMotion ? CENTER_Y : CENTER_Y - (90 * (1 - approach) + 38 * punch) * (1 - settle) + 23 * recoil,
    widthLimit: reducedMotion ? 0.90 : 0.96 + 0.32 * punch * (1 - settle),
    opacity: reducedMotion ? 1 : clamp((elapsed - COUNT_START) / 100),
    impact: reducedMotion ? -1 : elapsed - IMPACT_MS,
    shimmer: (elapsed - COUNT_START) / 1000,
  };
}

function layer(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas.getContext("2d");
}

function paintAmount(context: CanvasRenderingContext2D, image: HTMLImageElement, amount: string, digits: number) {
  const { width, height } = context.canvas;
  context.clearRect(0, 0, width, height);
  if (!image.naturalWidth) {
    context.font = "900 345px system-ui, sans-serif";
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.lineJoin = "round";
    context.lineWidth = 11;
    context.strokeStyle = "#582b08";
    context.fillStyle = "#ffd362";
    context.strokeText("+" + amount, width / 2, height / 2, width - 28);
    context.fillText("+" + amount, width / 2, height / 2, width - 28);
    return;
  }

  function glyph(index: number, x: number) {
    context.drawImage(image, (index % COLUMNS) * CELL_WIDTH,
      Math.floor(index / COLUMNS) * CELL_HEIGHT, CELL_WIDTH, CELL_HEIGHT,
      x, 0, CELL_WIDTH, CELL_HEIGHT);
  }

  const start = (digits - amount.length) * ADVANCE / 2 + 6;
  glyph(10, start + (PLUS_ADVANCE - CELL_WIDTH) / 2);
  const first = start + PLUS_ADVANCE - (CELL_WIDTH - ADVANCE) / 2;
  for (let index = 0; index < amount.length; index += 1) {
    glyph(Number(amount[index]), first + index * ADVANCE);
  }
}

function flare(context: CanvasRenderingContext2D, x: number, y: number, size: number, opacity: number) {
  const radius = size * 2.8;
  const glow = context.createRadialGradient(x, y, 0, x, y, radius);
  glow.addColorStop(0, "#fff4ba");
  glow.addColorStop(0.26, "#ffc53b");
  glow.addColorStop(1, "transparent");
  context.globalAlpha = opacity * 0.58;
  context.fillStyle = glow;
  context.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  context.globalAlpha = opacity;
  context.fillStyle = "#fffbea";
  const core = size * 0.16;
  context.beginPath();
  context.moveTo(x - size * 1.55, y);
  context.lineTo(x - core, y - core);
  context.lineTo(x, y - size);
  context.lineTo(x + core, y - core);
  context.lineTo(x + size * 1.55, y);
  context.lineTo(x + core, y + core);
  context.lineTo(x, y + size);
  context.lineTo(x - core, y + core);
  context.fill();
}

const glints = [
  { x: 0.30, y: 0.10, offset: 0.04, size: 0.037 },
  { x: 0.84, y: 0.17, offset: 0.35, size: 0.034 },
  { x: 0.58, y: 0.83, offset: 0.64, size: 0.029 },
  { x: 0.93, y: 0.76, offset: 0.82, size: 0.037 },
  { x: 0.11, y: 0.46, offset: 1.12, size: 0.031 },
];

const impactRays = Array.from({ length: 22 }, (_, index) => ({
  angle: index * 2.39996,
  length: 534 + (index * 179) % 330,
  spread: (5 + (index * 7) % 13) * 0.008,
}));

const fragments = Array.from({ length: 30 }, (_, index) => ({
  angle: index * 2.39996 + 0.23,
  speed: 235 + (index * 53) % 370,
  delay: (index * 47) % 130,
  size: 2 + (index * 7) % 9,
}));

function paintImpact(context: CanvasRenderingContext2D, age: number) {
  if (age < 0 || age >= 880) return;
  const progress = clamp(age / 620);
  const freedom = easeOut(progress);
  const glowStrength = Math.min(1, (age + 15) / 55) * (1 - progress) ** 1.6;
  const x = CENTER_X;
  const y = CENTER_Y;

  context.globalCompositeOperation = "screen";
  context.globalAlpha = glowStrength * 0.86;
  const light = context.createRadialGradient(x, y, 16, x, y, 705);
  light.addColorStop(0, "#fff1c2");
  light.addColorStop(0.24, "rgba(255, 199, 53, 0.82)");
  light.addColorStop(0.62, "rgba(255, 105, 19, 0.37)");
  light.addColorStop(1, "transparent");
  context.fillStyle = light;
  context.fillRect(0, 0, CHANCE_GOLD_WIDTH, CHANCE_GOLD_HEIGHT);

  context.globalAlpha = glowStrength * 0.72;
  for (const ray of impactRays) {
    const reach = ray.length * (0.50 + freedom * 0.72);
    const tipX = x + Math.cos(ray.angle) * reach;
    const tipY = y + Math.sin(ray.angle) * reach;
    const rayLight = context.createLinearGradient(x, y, tipX, tipY);
    rayLight.addColorStop(0, "rgba(255, 246, 188, 0.88)");
    rayLight.addColorStop(0.54, "rgba(255, 185, 48, 0.70)");
    rayLight.addColorStop(1, "transparent");
    context.fillStyle = rayLight;
    context.beginPath();
    context.moveTo(x, y);
    context.lineTo(x + Math.cos(ray.angle - ray.spread) * reach, y + Math.sin(ray.angle - ray.spread) * reach);
    context.lineTo(x + Math.cos(ray.angle + ray.spread) * reach, y + Math.sin(ray.angle + ray.spread) * reach);
    context.fill();
  }

  for (const delay of [0, 85]) {
    const wave = clamp((age - delay) / 430);
    if (wave === 0 || wave === 1) continue;
    const radius = 130 + 590 * easeOut(wave);
    context.globalAlpha = 0.80 * (1 - wave) ** 1.6;
    context.strokeStyle = delay ? "#ffb62c" : "#fff1a2";
    context.lineWidth = 3 + 8 * (1 - wave);
    context.beginPath();
    context.ellipse(x, y, radius, radius * 0.64, 0, 0, Math.PI * 2);
    context.stroke();
  }
  context.globalCompositeOperation = "source-over";
}

function paintFragments(context: CanvasRenderingContext2D, age: number) {
  if (age < 0 || age > 880) return;
  context.globalCompositeOperation = "screen";
  for (const fragment of fragments) {
    const flight = (age - fragment.delay) / 690;
    if (flight < 0 || flight >= 1) continue;
    const distance = 115 + fragment.speed * easeOut(flight);
    const dx = Math.cos(fragment.angle);
    const dy = Math.sin(fragment.angle);
    const x = CENTER_X + dx * distance;
    const y = CENTER_Y + dy * distance * 0.73 + 42 * flight ** 2;
    const streak = fragment.size * (3 - flight * 2);
    context.globalAlpha = Math.min(1, flight * 16) * (1 - flight) ** 1.25;
    context.fillStyle = fragment.size >= 7 ? "#fff5b0" : "#ffac25";
    context.beginPath();
    context.moveTo(x + dx * streak, y + dy * streak);
    context.lineTo(x - dy * fragment.size * 0.46, y + dx * fragment.size * 0.46);
    context.lineTo(x - dx * streak * 0.65, y - dy * streak * 0.65);
    context.lineTo(x + dy * fragment.size * 0.46, y - dx * fragment.size * 0.46);
    context.fill();
  }
}

function paintLandingFlash(context: CanvasRenderingContext2D, age: number) {
  if (age < 18 || age > 168) return;
  const strength = Math.sin(Math.PI * (age - 18) / 150) ** 2;
  context.globalCompositeOperation = "screen";
  context.globalAlpha = 0.84 * strength;
  const bloom = context.createRadialGradient(CENTER_X, CENTER_Y, 12, CENTER_X, CENTER_Y, 302);
  bloom.addColorStop(0, "#fffdf2");
  bloom.addColorStop(0.26, "rgba(255, 241, 147, 0.74)");
  bloom.addColorStop(0.64, "rgba(255, 202, 65, 0.34)");
  bloom.addColorStop(1, "transparent");
  context.fillStyle = bloom;
  context.fillRect(CENTER_X - 302, CENTER_Y - 302, 604, 604);
  flare(context, CENTER_X, CENTER_Y, 38 + 17 * strength, strength * 0.83);
}

export function createChanceGoldPainter(canvas: HTMLCanvasElement, points: number, reducedMotion: boolean) {
  const context = canvas.getContext("2d");
  const image = loadChanceGoldAtlas();
  const digits = String(points).length;
  const width = PLUS_ADVANCE + digits * ADVANCE + 12;
  const amountLayer = layer(width, CELL_HEIGHT);
  const shine = layer(width, CELL_HEIGHT);
  if (!context || !amountLayer || !shine) return null;

  let lastAmount = "";
  let lastUsedAtlas = false;
  let lastFrame = -1;

  return (elapsed: number) => {
    const motion = chanceGoldTiming(elapsed, points, reducedMotion);
    const hasAtlas = image.complete && image.naturalWidth > 0;
    const frame = Math.floor(elapsed * 0.03);
    if (frame === lastFrame && lastUsedAtlas === hasAtlas) return;
    lastFrame = frame;
    context.clearRect(0, 0, canvas.width, canvas.height);
    if (!motion.visible) return;

    const amount = String(motion.displayed);
    if (amount !== lastAmount || hasAtlas !== lastUsedAtlas) {
      paintAmount(amountLayer, image, amount, digits);
      lastAmount = amount;
      lastUsedAtlas = hasAtlas;
    }

    const scale = Math.min(motion.height / CELL_HEIGHT, (canvas.width * motion.widthLimit) / width);
    const w = width * scale;
    const h = CELL_HEIGHT * scale;
    const left = motion.x - w / 2;
    const top = motion.y - h / 2;
    const source = amountLayer.canvas;
    context.save();

    paintImpact(context, motion.impact);
    if (motion.impact >= 0 && motion.impact < 540) {
      context.globalCompositeOperation = "screen";
      const restScale = Math.min(REST_HEIGHT / CELL_HEIGHT, (canvas.width * 0.9) / width);
      for (const delay of [22, 103]) {
        const t = clamp((motion.impact - delay) / 430);
        if (t === 0 || t === 1) continue;
        const echoScale = restScale * (1.20 + 0.64 * easeOut(t));
        const echoW = width * echoScale;
        const echoH = CELL_HEIGHT * echoScale;
        context.globalAlpha = 0.58 * (1 - t) ** 1.6;
        context.drawImage(source, CENTER_X - echoW / 2, CENTER_Y - echoH / 2, echoW, echoH);
      }
      context.globalCompositeOperation = "source-over";
    }

    context.globalAlpha = motion.opacity;
    context.shadowColor = "#100600";
    context.shadowBlur = 22;
    context.shadowOffsetY = 8;
    context.drawImage(source, left, top, w, h);
    context.shadowBlur = 0;
    context.shadowOffsetY = 0;

    if (!reducedMotion) {
      const sweep = ((motion.shimmer + 0.06) % 1.23) / 1.23;
      const x = -175 + (width + 380) * sweep;
      const beam = shine.createLinearGradient(x - 105, 155, x + 105, 245);
      const energy = motion.impact >= 0 ? (1 - clamp(motion.impact / 265)) ** 1.5 : 0;
      beam.addColorStop(0, "transparent");
      beam.addColorStop(0.34, "rgba(255, 197, 38, 0.05)");
      beam.addColorStop(0.49, `rgba(255, 246, 184, ${0.42 + energy * 0.28})`);
      beam.addColorStop(0.54, `rgba(255, 255, 236, ${0.65 + energy * 0.29})`);
      beam.addColorStop(0.64, "rgba(255, 219, 102, 0.25)");
      beam.addColorStop(1, "transparent");

      shine.clearRect(0, 0, width, CELL_HEIGHT);
      shine.drawImage(source, 0, 0);
      shine.globalCompositeOperation = "source-in";
      shine.fillStyle = beam;
      shine.fillRect(0, 0, width, CELL_HEIGHT);
      shine.globalCompositeOperation = "source-over";
      context.globalCompositeOperation = "screen";
      context.drawImage(shine.canvas, left, top, w, h);

      if (motion.impact >= 0) {
        paintFragments(context, motion.impact);
        for (const glint of glints) {
          const age = (motion.impact / 1000 + glint.offset) % 1.29;
          const intensity = Math.sin(Math.PI * clamp(age / 0.29)) ** 2;
          if (intensity > 0.01) flare(context, left + w * glint.x, top + h * glint.y, h * glint.size, intensity);
        }
        if (energy > 0) {
          flare(context, CENTER_X - w * 0.20, CENTER_Y - h * 0.20, 57, energy);
          flare(context, CENTER_X + w * 0.28, CENTER_Y + h * 0.22, 41, energy * 0.88);
        }
        paintLandingFlash(context, motion.impact);
      }
    }
    context.restore();
  };
}
