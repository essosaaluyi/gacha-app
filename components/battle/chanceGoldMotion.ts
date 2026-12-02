export const CHANCE_GOLD_WIDTH = 1250;
export const CHANCE_GOLD_HEIGHT = 618;
export const CHANCE_GOLD_ATLAS = "/images/battle-assets/slotfx/chance-gold-glyphs.v1.webp";

const COUNT_START = 490;
const COUNT_END = 1040;
const IMPACT_MS = 1160;
// Low impact in points-gained.mp3, aligned to the old number reveal.
const LAND_HIT_MS = 2160;
const LAND_DURATION_MS = 190;
const FULL_HEIGHT = 618;
const FULL_WIDTH_RATIO = 1.16;
const FULL_ROLL = -10 * Math.PI / 180;
const REST_HEIGHT = 362;
const CELL_WIDTH = 384;
const CELL_HEIGHT = 400;
const COLUMNS = 4;
const ADVANCE = 365;
const PLUS_ADVANCE = 250;
const CENTER_X = CHANCE_GOLD_WIDTH / 2;
const CENTER_Y = CHANCE_GOLD_HEIGHT / 2;
const ECHO_PADDING = 12;
const FLASH_MS = 96;
const FLASH_PEAK_MS = FLASH_MS / 2;
const HEARTBEAT_RELEASE_MS = 82;
const HEARTBEAT_SCALE = 0.12;
const FINAL_HIT_SCALE = 0.28;
const SLOW_PUSH_SCALE = 0.07;
const ECHO_MS = 315;
const SHUTTER_TAPS = [
  { time: 14, opacity: 0.42 },
  { time: 29, opacity: 0.29 },
  { time: 45, opacity: 0.18 },
  { time: 63, opacity: 0.09 },
];
const ECHO_HITS = [
  { delay: 0, x: 0.41, y: 0.52, size: 1.08, color: "#fff5b9" },
  { delay: 166, x: 0.69, y: 0.56, size: 1.32, color: "#fff5af" },
  { delay: 332, x: 0.54, y: 0.50, size: 1.20, color: "#fff4cb" },
];
const EARLY_HITS = ECHO_HITS.slice(0, -1);
const FINAL_HIT_MS = IMPACT_MS + ECHO_HITS[ECHO_HITS.length - 1].delay;
const SLOW_PUSH_START = FINAL_HIT_MS + FLASH_PEAK_MS;
const RETREAT_START = LAND_HIT_MS - LAND_DURATION_MS;
const SLOW_PUSH_MS = RETREAT_START - SLOW_PUSH_START;
const clamp = (value: number) => Math.max(0, Math.min(1, value));
const easeOut = (value: number) => 1 - (1 - value) ** 3;
const easyEase = (value: number) => value ** 3 * (10 + value * (6 * value - 15));
const mix = (from: number, to: number, progress: number) => from + (to - from) * progress;

let atlas: HTMLImageElement | undefined;

function heartbeatAt(age: number) {
  if (age < 0 || age >= FLASH_PEAK_MS + HEARTBEAT_RELEASE_MS) return 0;
  if (age <= FLASH_PEAK_MS) return easyEase(age / FLASH_PEAK_MS);
  return 1 - easyEase((age - FLASH_PEAK_MS) / HEARTBEAT_RELEASE_MS);
}

function amountScaleBoost(elapsed: number) {
  if (elapsed < FINAL_HIT_MS) {
    const earlyBeat = EARLY_HITS.reduce(
      (peak, hit) => Math.max(peak, heartbeatAt(elapsed - IMPACT_MS - hit.delay)), 0,
    );
    return HEARTBEAT_SCALE * earlyBeat;
  }

  const punch = easyEase(clamp((elapsed - FINAL_HIT_MS) / FLASH_PEAK_MS));
  const slowPush = clamp((elapsed - SLOW_PUSH_START) / SLOW_PUSH_MS);
  return FINAL_HIT_SCALE * punch + SLOW_PUSH_SCALE * slowPush;
}

export function loadChanceGoldAtlas() {
  if (!atlas || (atlas.complete && atlas.naturalWidth === 0)) {
    atlas = new Image();
    atlas.src = CHANCE_GOLD_ATLAS;
  }
  return atlas;
}

export function chanceGoldTiming(elapsed: number, points: number, reducedMotion = false) {
  const count = clamp((elapsed - COUNT_START) / (COUNT_END - COUNT_START));
  const approach = easyEase(count);
  const retreat = reducedMotion ? 1 : easyEase(clamp((elapsed - RETREAT_START) / LAND_DURATION_MS));
  const impact = reducedMotion ? -1 : elapsed - IMPACT_MS;
  return {
    visible: elapsed >= COUNT_START,
    displayed: reducedMotion ? points : Math.floor(points * count ** 1.13),
    approach,
    retreat,
    x: CENTER_X,
    y: CENTER_Y,
    roll: FULL_ROLL * approach * (1 - retreat),
    opacity: reducedMotion ? 1 : clamp((elapsed - COUNT_START) / 62),
    counting: !reducedMotion && count > 0 && count < 1,
    impact,
    scaleBoost: reducedMotion ? 0 : amountScaleBoost(elapsed),
    shimmer: (elapsed - COUNT_START) / 1000,
  };
}

type AmountPose = ReturnType<typeof chanceGoldTiming>;

function amountPlacement(pose: AmountPose, sourceWidth: number) {
  const full = Math.min(FULL_HEIGHT / CELL_HEIGHT, CHANCE_GOLD_WIDTH * FULL_WIDTH_RATIO / sourceWidth);
  const rest = Math.min(REST_HEIGHT / CELL_HEIGHT, CHANCE_GOLD_WIDTH * 0.90 / sourceWidth);
  const pushedScale = mix(102 / CELL_HEIGHT, full, pose.approach) * (1 + pose.scaleBoost);
  const scale = mix(pushedScale, rest, pose.retreat);
  return { x: pose.x, y: pose.y, roll: pose.roll, w: sourceWidth * scale, h: CELL_HEIGHT * scale, scale };
}

type AmountPlacement = ReturnType<typeof amountPlacement>;

function drawAmountPlane(context: CanvasRenderingContext2D, image: HTMLCanvasElement, pose: AmountPlacement) {
  context.save();
  context.translate(pose.x, pose.y);
  context.rotate(pose.roll);
  context.drawImage(image, -pose.w / 2, -pose.h / 2, pose.w, pose.h);
  context.restore();
}

function amountPoint(pose: AmountPlacement, u: number, v: number) {
  const x = (u - 0.5) * pose.w;
  const y = (v - 0.5) * pose.h;
  const cos = Math.cos(pose.roll);
  const sin = Math.sin(pose.roll);
  return [pose.x + x * cos - y * sin, pose.y + x * sin + y * cos];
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

function paintEchoRim(rim: CanvasRenderingContext2D, amount: HTMLCanvasElement) {
  const pad = ECHO_PADDING;
  rim.clearRect(0, 0, rim.canvas.width, rim.canvas.height);
  for (let index = 0; index < 12; index += 1) {
    const angle = index * Math.PI / 6;
    rim.drawImage(amount, pad + Math.cos(angle) * 5.5, pad + Math.sin(angle) * 5.5);
  }
  rim.globalCompositeOperation = "destination-out";
  rim.drawImage(amount, pad, pad);
  rim.globalCompositeOperation = "source-in";
  const color = rim.createLinearGradient(0, pad, 0, pad + CELL_HEIGHT);
  color.addColorStop(0, "#fffdf0");
  color.addColorStop(0.52, "#fff8ae");
  color.addColorStop(1, "#ffbd31");
  rim.fillStyle = color;
  rim.fillRect(0, 0, rim.canvas.width, rim.canvas.height);
  rim.globalCompositeOperation = "source-over";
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

const impactRays = Array.from({ length: 31 }, (_, index) => ({
  angle: index * 2.39996,
  length: 534 + (index * 179) % 330,
  spread: (3 + (index * 7) % 9) * 0.0055,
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

function paintEchoHits(
  context: CanvasRenderingContext2D,
  rim: HTMLCanvasElement,
  amount: HTMLCanvasElement,
  lightMask: CanvasRenderingContext2D,
  age: number,
  points: number,
  placement: AmountPlacement,
) {
  if (age < 0 || age >= ECHO_HITS[ECHO_HITS.length - 1].delay + ECHO_MS) return;

  context.globalCompositeOperation = "screen";
  for (const hit of ECHO_HITS) {
    const local = age - hit.delay;
    if (local < 0 || local >= ECHO_MS) continue;
    const seed = chanceGoldTiming(IMPACT_MS + hit.delay, points);
    const start = amountPlacement(seed, amount.width);
    const flight = local / ECHO_MS;
    const scale = start.scale * (1 + 0.63 * easeOut(flight));
    const drift = (hit.x - 0.5) * 96 * easeOut(flight);
    const fade = (1 - flight) ** 1.6;
    context.shadowColor = hit.color;
    context.shadowBlur = 24 * fade;
    context.globalAlpha = 0.94 * fade;
    drawAmountPlane(context, rim, {
      ...start, x: start.x + drift, w: rim.width * scale, h: rim.height * scale,
    });
    context.shadowBlur = 0;

    if (local >= FLASH_MS) continue;
    const strike = Math.sin(Math.PI * local / FLASH_MS) ** 1.25;
    const [originX, originY] = amountPoint(placement, hit.x, hit.y);
    const radius = 215 * hit.size + 86 * local / FLASH_MS;
    const bloom = context.createRadialGradient(originX, originY, 6, originX, originY, radius);
    bloom.addColorStop(0, "#fffef9");
    bloom.addColorStop(0.22, hit.color);
    bloom.addColorStop(0.57, "rgba(255, 202, 50, 0.48)");
    bloom.addColorStop(1, "transparent");
    context.globalAlpha = strike * 0.98;
    context.fillStyle = bloom;
    context.fillRect(originX - radius, originY - radius, radius * 2, radius * 2);

    const lightX = amount.width * hit.x;
    const lightY = amount.height * hit.y;
    const face = lightMask.createLinearGradient(lightX - 350, lightY + 103, lightX + 350, lightY - 103);
    face.addColorStop(0, "transparent");
    face.addColorStop(0.25, "rgba(255, 210, 89, 0.46)");
    face.addColorStop(0.47, "#fffdf0");
    face.addColorStop(0.62, "#fff4bc");
    face.addColorStop(1, "transparent");
    lightMask.clearRect(0, 0, amount.width, amount.height);
    lightMask.drawImage(amount, 0, 0);
    lightMask.globalCompositeOperation = "source-in";
    lightMask.fillStyle = face;
    lightMask.fillRect(0, 0, amount.width, amount.height);
    lightMask.globalCompositeOperation = "source-over";
    context.globalAlpha = strike * 0.88;
    drawAmountPlane(context, lightMask.canvas, placement);

    context.strokeStyle = hit.color;
    for (let index = 0; index < 14; index += 1) {
      const ray = impactRays[index * 2];
      const dx = Math.cos(ray.angle + hit.delay * 0.01);
      const dy = Math.sin(ray.angle + hit.delay * 0.01);
      const near = 23 + (index % 4) * 23;
      const reach = near + radius * (0.40 + (index % 5) * 0.19) * (0.45 + local / FLASH_MS);
      context.lineWidth = 1 + index % 3;
      context.globalAlpha = strike * (0.32 + (index % 4) * 0.14);
      context.beginPath();
      context.moveTo(originX + dx * near, originY + dy * near);
      context.lineTo(originX + dx * reach, originY + dy * reach);
      context.stroke();
    }
    flare(context, originX, originY, 70 * hit.size, strike);
  }
}

export function createChanceGoldPainter(canvas: HTMLCanvasElement, points: number, reducedMotion: boolean) {
  const context = canvas.getContext("2d");
  const image = loadChanceGoldAtlas();
  const digits = String(points).length;
  const width = PLUS_ADVANCE + digits * ADVANCE + 12;
  const amountLayer = layer(width, CELL_HEIGHT);
  const shine = layer(width, CELL_HEIGHT);
  const trail = layer(width, CELL_HEIGHT);
  const rim = layer(width + 2 * ECHO_PADDING, CELL_HEIGHT + 2 * ECHO_PADDING);
  if (!context || !amountLayer || !shine || !trail || !rim) return null;

  let lastAmount = "";
  let lastUsedAtlas = false;
  let lastFrame = -1;
  let echoReady = false;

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
      echoReady = false;
      lastAmount = amount;
      lastUsedAtlas = hasAtlas;
    }

    const placement = amountPlacement(motion, width);
    const source = amountLayer.canvas;
    context.save();

    paintImpact(context, motion.impact);
    // Integrate earlier sizes, positions and values into the short exposure
    // while the count is moving. Draw the current value sharply above it.
    if (motion.counting) {
      context.shadowColor = "#ffc75c";
      context.shadowBlur = 12;
      for (const tap of SHUTTER_TAPS) {
        const earlier = chanceGoldTiming(elapsed - tap.time, points);
        if (!earlier.visible) continue;
        paintAmount(trail, image, String(earlier.displayed), digits);
        context.globalAlpha = tap.opacity * earlier.opacity;
        drawAmountPlane(context, trail.canvas, amountPlacement(earlier, width));
      }
    }

    context.globalAlpha = motion.opacity;
    context.shadowColor = "#100600";
    context.shadowBlur = 22;
    context.shadowOffsetY = 8;
    drawAmountPlane(context, source, placement);
    context.shadowBlur = 0;
    context.shadowOffsetY = 0;

    if (!reducedMotion) {
      const sweep = ((motion.shimmer + 0.06) % 1.23) / 1.23;
      const x = -175 + (width + 380) * sweep;
      const beam = shine.createLinearGradient(x - 105, 155, x + 105, 245);
      beam.addColorStop(0, "transparent");
      beam.addColorStop(0.34, "rgba(255, 197, 38, 0.05)");
      beam.addColorStop(0.49, "rgba(255, 246, 184, 0.54)");
      beam.addColorStop(0.54, "rgba(255, 255, 236, 0.77)");
      beam.addColorStop(0.64, "rgba(255, 219, 102, 0.25)");
      beam.addColorStop(1, "transparent");

      shine.clearRect(0, 0, width, CELL_HEIGHT);
      shine.drawImage(source, 0, 0);
      shine.globalCompositeOperation = "source-in";
      shine.fillStyle = beam;
      shine.fillRect(0, 0, width, CELL_HEIGHT);
      shine.globalCompositeOperation = "source-over";
      context.globalCompositeOperation = "screen";
      drawAmountPlane(context, shine.canvas, placement);

      if (motion.impact >= 0) {
        paintFragments(context, motion.impact);
        if (!echoReady) {
          paintEchoRim(rim, source);
          echoReady = true;
        }
        paintEchoHits(context, rim.canvas, source, shine, motion.impact, points, placement);
        for (const glint of glints) {
          const age = (motion.impact / 1000 + glint.offset) % 1.29;
          const intensity = Math.sin(Math.PI * clamp(age / 0.29)) ** 2;
          if (intensity <= 0.01) continue;
          const [x, y] = amountPoint(placement, glint.x, glint.y);
          flare(context, x, y, placement.h * glint.size, intensity);
        }
      }
    }
    context.restore();
  };
}
