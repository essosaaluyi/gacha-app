const fs = require('node:fs/promises');
const path = require('node:path');
const sharp = require('sharp');

// The input is the 720 px, 30 fps, 72-frame RGBA render from F tilt v3.
const size = 720;
const fps = 30;
const frameCount = 72;
const emitters = [
  {
    peak: 0.49,
    anchors: [[11, 354, 181], [15, 358, 178], [20, 358, 175]],
    // Distance in pixels, launch delay and lifetime in seconds, then star radius.
    sparks: [
      [-40, -21, 0.014, 0.27, 2.5], [26, -45, 0.028, 0.31, 3.7],
      [-16, -65, 0.034, 0.33, 3.4], [59, -13, 0.042, 0.30, 3.7],
      [-73, -31, 0.050, 0.39, 4.8], [44, -65, 0.064, 0.38, 2.6],
      [70, 15, 0.078, 0.37, 2.4], [-35, 21, 0.086, 0.35, 2.5],
      [5, -82, 0.102, 0.41, 4.5], [95, -5, 0.110, 0.38, 4.1],
      [-89, 10, 0.122, 0.34, 3.1], [-48, -66, 0.140, 0.33, 2.8],
    ],
  },
  {
    peak: 1.20,
    anchors: [[31, 504, 498], [36, 506, 496], [41, 522, 497]],
    sparks: [
      [39, -40, 0.012, 0.32, 3.8], [57, -5, 0.020, 0.28, 2.6],
      [36, 31, 0.030, 0.33, 3.7], [80, -21, 0.044, 0.36, 4.5],
      [18, -66, 0.052, 0.34, 3.3], [76, 19, 0.066, 0.36, 2.5],
      [-29, 39, 0.076, 0.33, 3.3], [43, 56, 0.094, 0.37, 4.4],
      [102, 6, 0.106, 0.38, 4.3], [64, -51, 0.114, 0.39, 2.7],
      [-18, -46, 0.124, 0.31, 3.3], [89, 42, 0.140, 0.39, 2.9],
    ],
  },
];

const gradients = `<defs>
  <radialGradient id="amber">
    <stop stop-color="#fff7b0" stop-opacity="0.95"/>
    <stop offset="0.18" stop-color="#ffda70" stop-opacity="0.72"/>
    <stop offset="0.48" stop-color="#ffad31" stop-opacity="0.24"/>
    <stop offset="1" stop-color="#ff9a20" stop-opacity="0"/>
  </radialGradient>
  <radialGradient id="beam">
    <stop stop-color="#fff8bf" stop-opacity="0.98"/>
    <stop offset="0.37" stop-color="#ffe089" stop-opacity="0.65"/>
    <stop offset="0.67" stop-color="#ffc46f" stop-opacity="0.25"/>
    <stop offset="1" stop-color="#ffb232" stop-opacity="0"/>
  </radialGradient>
</defs>`;

function anchorAt(anchors, frame) {
  const index = frame <= anchors[1][0] ? 0 : 1;
  const [start, x0, y0] = anchors[index];
  const [end, x1, y1] = anchors[index + 1];
  const progress = Math.max(0, Math.min(1, (frame - start) / (end - start)));
  return [x0 + (x1 - x0) * progress, y0 + (y1 - y0) * progress];
}

function star(x, y, width, height, waist, fill) {
  return `<path fill="${fill}" d="M ${x} ${y - height} L ${x + waist} ${y - waist}
    ${x + width} ${y} ${x + waist} ${y + waist} ${x} ${y + height}
    ${x - waist} ${y + waist} ${x - width} ${y} ${x - waist} ${y - waist} Z"/>`;
}

function flare(emitter, frame, elapsed) {
  const pulse = Math.exp(-Math.pow(elapsed / (elapsed < 0 ? 0.055 : 0.084), 2));
  if (pulse < 0.012) return '';
  const [x, y] = emitter.project(frame);
  const reach = 0.58 + 0.42 * pulse;
  return `<g opacity="${pulse}">
    <circle cx="${x}" cy="${y}" r="${43 * reach}" fill="url(#amber)" opacity="0.81"/>
    <ellipse cx="${x}" cy="${y}" rx="${117 * reach}" ry="${7 * reach}" fill="url(#beam)"/>
    <ellipse cx="${x}" cy="${y}" rx="${58 * reach}" ry="${1.75 * reach}" fill="url(#beam)"/>
    ${star(x, y, 38 * reach, 27 * reach, 3.3 * reach, '#fff8dd')}
    <circle cx="${x}" cy="${y}" r="${4 * reach}" fill="#fffef6"/>
  </g>`;
}

function sparks(emitter, elapsed) {
  return emitter.sparks.map(([dx, dy, delay, life, size], index) => {
    const age = (elapsed - delay) / life;
    if (age <= 0 || age >= 1) return '';
    const [originX, originY] = emitter.project((emitter.peak + delay) * fps);
    const distance = 1 - Math.pow(1 - age, 2.45);
    const x = originX + dx * distance;
    const y = originY + dy * distance + 13 * age * age;
    const fadeIn = Math.min(1, age / 0.08);
    const fadeOut = Math.max(0, Math.min(1, (1 - age) / 0.57));
    const twinkle = 0.76 + 0.24 * Math.pow(Math.cos(age * 9 + index), 2);
    const radius = size * (0.91 + 0.58 * twinkle) * (1 - 0.29 * age);
    return `<g opacity="${fadeIn * fadeOut * twinkle}">
      <circle cx="${x}" cy="${y}" r="${radius * 2.4}" fill="url(#amber)"/>
      ${star(x, y, radius, radius * 1.3, radius * 0.24, '#fff8c7')}
      <circle cx="${x}" cy="${y}" r="${Math.max(0.9, radius * 0.26)}" fill="#fffdef"/>
    </g>`;
  }).join('');
}

function flareMarkup(sources, frame) {
  return sources.map(source => {
    const elapsed = frame / fps - source.peak;
    return flare(source, frame, elapsed) + sparks(source, elapsed);
  }).join('');
}

async function render(input, output) {
  if (!input || !output || path.resolve(input) === path.resolve(output)) {
    throw new Error('Supply distinct directories: node render-slot-one-f-flare.cjs <v3 frames> <empty v4 directory>');
  }
  const names = Array.from({ length: frameCount }, (_, frame) => `${String(frame).padStart(4, '0')}.png`);
  await Promise.all(names.map(name => fs.access(path.join(input, name))));
  await fs.mkdir(output, { recursive: true });
  if ((await fs.readdir(output)).length) throw new Error('The output directory must be empty.');

  const tracked = emitters.map(emitter => ({
    ...emitter,
    project: frame => anchorAt(emitter.anchors, frame),
  }));
  for (const [frame, name] of names.entries()) {
    const art = flareMarkup(tracked, frame);
    const source = path.join(input, name);
    const target = path.join(output, name);
    if (!art) {
      await fs.copyFile(source, target);
      continue;
    }
    const overlay = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">${gradients}${art}</svg>`);
    await sharp(source)
      .ensureAlpha()
      .pipelineColourspace('rgb16')
      .composite([{ input: overlay }])
      .toColourspace('rgb16')
      .png()
      .toFile(target);
  }
  console.log(`Rendered ${frameCount} frames to ${output}`);
}

module.exports = { emitters, flareMarkup, gradients };

if (require.main === module) {
  render(process.argv[2], process.argv[3]).catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
