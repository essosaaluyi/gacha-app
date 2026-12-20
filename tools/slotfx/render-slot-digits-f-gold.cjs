const fs = require('node:fs/promises');
const path = require('node:path');
const sharp = require('sharp');
const digits = require('./slot-digit-f-outlines.cjs');
const { emitters, flareMarkup, gradients: flareGradients } = require('./render-slot-one-f-flare.cjs');

const size = 720;
const frames = 72;
const depth = 97;
const poses = [
  [0, -8, 10, 0, 0.98],
  [13, -17, 31, -4, 1.02],
  [33, -5, -18, 2, 1.02],
  [49, -12, 14, -1, 1],
  [63, -8, 10, 0, 0.98],
  [71, -8, 10, 0, 0.98],
];

function poseAt(frame) {
  const next = poses.findIndex(pose => pose[0] >= frame);
  if (next <= 0) return next === 0 ? poses[0] : poses[poses.length - 1];
  const a = poses[next - 1];
  const b = poses[next];
  const t = (frame - a[0]) / (b[0] - a[0]);
  const ease = t * t * (3 - 2 * t);
  return a.map((value, axis) => value + (b[axis] - value) * ease);
}

function camera(frame) {
  const [, pitch, yaw, roll, scale] = poseAt(frame);
  const [x, y, z] = [pitch, yaw, roll].map(angle => angle * Math.PI / 180);
  const [cx, cy, cz] = [x, y, z].map(Math.cos);
  const [sx, sy, sz] = [x, y, z].map(Math.sin);
  return ([u, v], d = 0) => {
    const a = (u - 320) * cy + d * sy;
    const b = v - 320;
    const c = -(u - 320) * sy + d * cy;
    const h = b * cx - c * sx;
    const perspective = scale * 925 / (925 + (b * sx + c * cx) * scale);
    return [358 + (a * cz - h * sz) * perspective, 367 + (a * sz + h * cz) * perspective];
  };
}

function dFrom(contours, project, z = 0) {
  return contours.map(contour => {
    const points = contour.map(point => project(point, z).map(value => value.toFixed(2)).join(' '));
    return `M${points.join('L')}Z`;
  }).join('');
}

function ramp(id, project, start, end, stops, z = 0) {
  const [x1, y1] = project(start, z);
  const [x2, y2] = project(end, z);
  return `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">
    ${stops.map(([offset, color, alpha = 1]) =>
      `<stop offset="${offset}" stop-color="${color}" stop-opacity="${alpha}"/>`).join('')}
  </linearGradient>`;
}

function tinted([r, g, b], lift) {
  const rgb = [r + lift, g + lift * 0.74, b + lift * 0.34];
  return `rgb(${rgb.map(value => Math.min(255, Math.round(value))).join(',')})`;
}

function sidewall(contours, project, resources) {
  const strips = [];
  const steps = 44;
  for (let step = steps; step >= 1; step -= 1) {
    const fraction = step / steps;
    const z = depth * fraction;
    const lip = Math.exp(-Math.pow((fraction - 0.13) / 0.14, 2));
    const heel = Math.exp(-Math.pow((fraction - 0.88) / 0.115, 2));
    const light = 64 * lip + 37 * heel;
    const id = `wall${step}`;
    resources.push(ramp(id, project, [210, 163], [440, 485], [
      [0, tinted([84, 42, 10], light * 0.39)],
      [0.36, tinted([108, 58, 14], light * 0.52)],
      [0.51, tinted([78, 36, 7], light * 0.48)],
      [0.67, tinted([129, 73, 17], light * 0.74)],
      [0.79, tinted([181, 114, 30], light)],
      [0.89, tinted([218, 155, 51], light)],
      [1, tinted([147, 83, 19], light * 0.85)],
    ], z));
    strips.push(`<path d="${dFrom(contours, project, z)}" fill="url(#${id})"
      stroke="url(#${id})" stroke-width="24" fill-rule="evenodd" stroke-linejoin="round"/>`);
  }
  return strips.join('');
}

function frontPlate(contours, project, frame, resources) {
  const [, pitch, yaw] = poseAt(frame);
  const face = dFrom(contours, project);
  const move = yaw - 10;
  const rise = (pitch + 8) * 0.9;
  resources.push(
    ramp('rim', project, [252, 126], [390, 501], [
      [0, '#fff3bc'], [0.10, '#d29438'], [0.26, '#fff0b0'], [0.34, '#edbc6e'],
      [0.46, '#af681c'], [0.59, '#e6a747'], [0.73, '#f1be65'], [0.84, '#fff0bc'],
      [0.96, '#a46723'], [1, '#f5c875'],
    ]),
    ramp('inner', project, [358, 101], [260, 502], [
      [0, '#fff6cb'], [0.2, '#f5c567'], [0.43, '#c1822e'], [0.64, '#ffdfa0'], [1, '#e0a748'],
    ]),
    ramp('gold', project, [256 - move * 0.58, 132 + rise], [330 - move * 0.58, 475 + rise], [
      [0, '#ffc841'], [0.12, '#ffdf64'], [0.21, '#f3b82f'], [0.30, '#d08a17'],
      [0.36, '#6c3507'], [0.47, '#4f2204'], [0.57, '#6a3507'], [0.64, '#ba750f'],
      [0.73, '#ffd146'], [0.89, '#f6b819'], [1, '#e7a012'],
    ]),
    ramp('upperPanel', project, [235, 130], [255, 279], [
      [0, '#fff8d3', 0.96], [0.35, '#fff9db', 1], [0.72, '#fff3b3', 0.9], [1, '#ffda63', 0.66],
    ]),
    ramp('gloss', project, [265, 110], [352, 525], [
      [0, '#fff8c4', 0.9], [0.40, '#fffce5', 1], [0.75, '#fff7c6', 1], [1, '#fff0ac', 0.88],
    ]),
    `<clipPath id="cap"><path d="${face}" clip-rule="evenodd"/></clipPath>`,
  );
  const plate = (stroke, width) =>
    `<path d="${face}" fill="none" stroke="${stroke}" stroke-width="${width}" stroke-linejoin="round"/>`;
  const capColor = (paint, opacity = 1) =>
    `<path d="${face}" fill="${paint}" fill-rule="evenodd" opacity="${opacity}"/>`;
  const band = (points, paint, opacity = 1) =>
    `<path d="${dFrom([points], project)}" fill="${paint}" opacity="${opacity}"/>`;
  const top = [[77, 187], [226, 168], [384, 115], [536, 71], [553, 105],
    [397, 162], [223, 222], [77, 252]].map(([x, y]) => [x - move * 0.85, y - rise * 0.65]);
  const topEdge = top.map(([x, y], index) => [x, y + (index < 4 ? -9 : 16)]);
  const stripe = [-3.98 * move, rise];
  const centerLine = [[434, 40], [399, 137], [356, 239], [308, 338], [272, 426], [227, 553]];
  function ribbon(left, right) {
    return centerLine.map(([x, y]) => [x + stripe[0] + left, y + stripe[1]])
      .concat(centerLine.slice().reverse().map(([x, y]) => [x + stripe[0] + right, y + stripe[1]]));
  }
  return `${plate('#331907', 27)}${plate('#9c6025', 24)}${plate('url(#rim)', 21)}
    ${plate('#4a2007', 9)}${plate('url(#inner)', 4.7)}
    <g clip-path="url(#cap)">
      ${capColor('url(#gold)')}
      ${band(topEdge, '#ffe277', 0.38)}
      ${band(top, 'url(#upperPanel)')}
      ${band(ribbon(-54, 47), '#ffdc53', 0.28)}
      ${band(ribbon(-39, 35), '#ffe466', 0.64)}
      ${band(ribbon(-29, 11), 'url(#gloss)')}
      ${band(ribbon(26, 37), '#fff096', 0.89)}
      ${band(ribbon(44, 49), '#ffe45c', 0.43)}
    </g>`;
}

function renderArt(digit, frame) {
  const { contours, lights } = digits[digit];
  const project = camera(frame);
  const resources = [];
  const body = sidewall(contours, project, resources);
  const face = frontPlate(contours, project, frame, resources);
  const emit = emitters.map((source, index) => ({
    ...source,
    project: at => camera(at)(lights[index]),
  }));
  const effects = flareMarkup(emit, frame);
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">
    <defs>${resources.join('')}</defs>${flareGradients}${body}${face}${effects}
  </svg>`);
}

async function prepare(root, folders) {
  await fs.mkdir(root, { recursive: true });
  if ((await fs.readdir(root)).length) throw new Error('Use an empty batch output directory.');
  await Promise.all(folders.map(folder => fs.mkdir(path.join(root, folder), { recursive: true })));
}

async function writeAtlas(output, order) {
  const cell = 512;
  const columns = 5;
  const rows = 2;
  const image = 'digits-atlas.v1.webp';
  const width = cell * columns;
  const height = cell * rows;
  const digits = Object.fromEntries(order.map((digit, index) => [
    digit, { x: (index % columns) * cell, y: Math.floor(index / columns) * cell, w: cell, h: cell },
  ]));
  const tiles = await Promise.all(order.map(async digit => ({
    input: await sharp(path.join(output, 'stills', `${digit}.v1.png`)).resize(cell, cell).png().toBuffer(),
    left: digits[digit].x,
    top: digits[digit].y,
  })));
  await sharp({ create: { width, height, channels: 4, background: '#00000000' } })
    .composite(tiles)
    .webp({ quality: 94, alphaQuality: 100 })
    .toFile(path.join(output, image));
  const metadata = { image, width, height, columns, rows, cellWidth: cell, cellHeight: cell,
    fps: 30, frames, digits };
  await fs.writeFile(path.join(output, 'digits-atlas.v1.json'), JSON.stringify(metadata, null, 2) + '\n');
}

async function renderBatch(reference, output, mode) {
  if (!reference || !output || path.resolve(reference) === path.resolve(output) ||
      !['stills', 'motion'].includes(mode)) {
    throw new Error('Usage: node render-slot-digits-f-gold.cjs <approved 1 PNG sequence> <empty output> <stills|motion>');
  }
  const order = '0123456789'.split('');
  const number = frame => String(frame).padStart(4, '0');
  const referenceFrame = frame => path.join(reference, `${number(frame)}.png`);
  const range = mode === 'stills' ? [0] : Array.from({ length: frames }, (_, frame) => frame);
  await Promise.all(range.map(frame => fs.access(referenceFrame(frame))));
  await prepare(output, mode === 'stills' ? ['stills'] : order);

  for (const frame of range) {
    await Promise.all(order.map(async digit => {
      const image = digit === '1' ? referenceFrame(frame) : renderArt(digit, frame);
      if (mode === 'stills') {
        const target = path.join(output, 'stills', `${digit}.v1.png`);
        if (digit === '1') await fs.copyFile(image, target);
        else await sharp(image).png().toFile(target);
        return;
      }
      await sharp(image).webp({ quality: 92, alphaQuality: 100 })
        .toFile(path.join(output, digit, `${number(frame)}.v1.webp`));
    }));
    if (frame % 12 === 0) console.log(`Rendered digit set, frame ${frame}`);
  }
  if (mode === 'stills') await writeAtlas(output, order);
}

// sidewall and frontPlate are also used by render-slot-title-f.cjs (whole titles through one camera).
module.exports = { renderArt, sidewall, frontPlate };

if (require.main === module) {
  renderBatch(process.argv[2], process.argv[3], process.argv[4]).catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
