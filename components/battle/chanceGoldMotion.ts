export const CHANCE_GOLD_WIDTH = 1250;
export const CHANCE_GOLD_HEIGHT = 618;
export const CHANCE_GOLD_ATLAS = "/images/battle-assets/slotfx/chance-gold-glyphs.v1.webp";

const COUNT_START = 490;
const COUNT_END = 1410;
const SETTLE_START = 1640;
const SETTLE_END = 2220;
const CELL_WIDTH = 384;
const CELL_HEIGHT = 400;
const COLUMNS = 4;
const ADVANCE = 365;
const PLUS_ADVANCE = 250;
const CENTER_X = CHANCE_GOLD_WIDTH / 2;
const CENTER_Y = CHANCE_GOLD_HEIGHT / 2 + 8;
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
  const settle = easeOut(clamp((elapsed - SETTLE_START) / (SETTLE_END - SETTLE_START)));
  const echo = clamp((elapsed - COUNT_END) / 620);
  const entered = clamp((elapsed - COUNT_START) / 180);
  const seconds = (elapsed - COUNT_START) / 1000;
  const peakHeight = 144 + 405 * easeOut(count);
  const pulse = elapsed >= COUNT_END ? 1 + 0.055 * Math.sin(echo * Math.PI * 2) * (1 - echo) : 1;
  return {
    visible: elapsed >= COUNT_START,
    displayed: reducedMotion ? points : Math.floor(points * count ** 1.13),
    height: reducedMotion ? 308 : (peakHeight * (1 - settle) + 308 * settle) * pulse,
    opacity: reducedMotion ? 1 : entered,
    echo: elapsed >= COUNT_END && !reducedMotion ? echo : 1,
    yaw: reducedMotion ? 0 : Math.sin(seconds * Math.PI * 1.22 - 0.53) * 19,
    roll: reducedMotion ? 0 : Math.cos(seconds * Math.PI * 1.22 - 0.53) * 2.4,
    shimmer: seconds,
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
    canvas.style.transform = `perspective(1200px) rotateY(${motion.yaw.toFixed(2)}deg) rotateZ(${motion.roll.toFixed(2)}deg)`;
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

    const scale = Math.min(motion.height / CELL_HEIGHT, (canvas.width * 0.90) / width);
    const w = width * scale;
    const h = CELL_HEIGHT * scale;
    const left = CENTER_X - w / 2;
    const top = CENTER_Y - h / 2;
    const source = amountLayer.canvas;
    context.save();

    if (motion.echo < 1) {
      context.globalCompositeOperation = "screen";
      for (const [delay, expansion] of [[0, 0.19], [0.19, 0.30]]) {
        const t = clamp((motion.echo - delay) / (1 - delay));
        if (t === 0 || t === 1) continue;
        const grow = easeOut(t) * expansion;
        context.globalAlpha = 0.52 * (1 - t) ** 2;
        context.drawImage(source, left - w * grow / 2, top - h * grow / 2, w * (1 + grow), h * (1 + grow));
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
      const energy = Math.max(0, 1 - motion.echo * 2);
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

      if (elapsed >= COUNT_END) {
        for (const glint of glints) {
          const age = ((elapsed - COUNT_END) / 1000 + glint.offset) % 1.29;
          const intensity = Math.sin(Math.PI * clamp(age / 0.29)) ** 2;
          if (intensity > 0.01) flare(context, left + w * glint.x, top + h * glint.y, h * glint.size, intensity);
        }
        if (energy > 0) {
          flare(context, left + w * 0.78, top + h * 0.11, 32 + 11 * energy, energy);
        }
      }
    }
    context.restore();
  };
}
