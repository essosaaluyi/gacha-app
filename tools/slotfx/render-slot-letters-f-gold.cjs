// Renders letters in the F-family mirror-metal look, with the digits' own renderer
// (render-slot-digits-f-gold.cjs: same poses, front reflection, sidewall and flares).
// The letter outlines live in slot-letter-f-outlines.cjs; they are added to the shared
// glyph table here, so the digit files stay untouched.
//
// Colours (owner 2026-12-15: the letters change colour with the expectation level):
// gold is the digits' own palette; white, blue and red remap every colour of the gold
// render by its brightness onto that colour's ramp, so the same lights, reflections and
// depth carry over and only the metal changes.
//
//   node tools/slotfx/render-slot-letters-f-gold.cjs <empty output> <stills|motion> [ABC] [gold,white,blue,red]
const fs = require('node:fs/promises');
const path = require('node:path');
const sharp = require('sharp');
const glyphs = require('./slot-digit-f-outlines.cjs');
const letters = require('./slot-letter-f-outlines.cjs');
const { renderArt } = require('./render-slot-digits-f-gold.cjs');

Object.assign(glyphs, letters);

const frames = 72;

// Brightness (0 = darkest gold shade, 1 = brightest highlight) -> colour, per theme.
const THEMES = {
  gold: null,
  white: [[0, '#14171d'], [0.3, '#4c535e'], [0.55, '#a7b0bd'], [0.78, '#e6ebf2'], [1, '#ffffff']],
  blue: [[0, '#030a26'], [0.3, '#0c2f8a'], [0.55, '#1f6ee8'], [0.78, '#73c4ff'], [1, '#f0fbff']],
  red: [[0, '#1c0103'], [0.3, '#6e050c'], [0.55, '#c80f1c'], [0.78, '#ff4438'], [1, '#ffe8de']],
};

const hex = value => value.match(/\w\w/g).map(pair => parseInt(pair, 16));

function remap(ramp, [r, g, b]) {
  // the gold shades run from about 0.1 (dark enamel) to 0.97 (highlight); stretch that to 0-1
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  const t = Math.max(0, Math.min(1, (lum - 0.1) / 0.87));
  const upper = ramp.findIndex(([stop]) => stop >= t);
  const [s0, c0] = ramp[Math.max(0, upper - 1)];
  const [s1, c1] = ramp[upper];
  const k = s1 === s0 ? 0 : (t - s0) / (s1 - s0);
  const [a, z] = [hex(c0), hex(c1)];
  return '#' + a.map((v, i) => Math.round(v + (z[i] - v) * k).toString(16).padStart(2, '0')).join('');
}

function themed(svg, theme) {
  const ramp = THEMES[theme];
  if (!ramp) return svg;
  return Buffer.from(svg.toString()
    .replace(/#([0-9a-fA-F]{6})\b/g, (_, value) => remap(ramp, hex(value)))
    .replace(/rgb\((\d+),(\d+),(\d+)\)/g, (_, r, g, b) => remap(ramp, [+r, +g, +b])));
}

async function main(output, mode, list = Object.keys(letters).join(''), themeList = 'gold') {
  if (!output || !['stills', 'motion'].includes(mode)) {
    throw new Error('Usage: node render-slot-letters-f-gold.cjs <empty output> <stills|motion> [letters] [themes]');
  }
  const order = list.split('');
  const themes = themeList.split(',');
  for (const letter of order) if (!letters[letter]) throw new Error(`No outline for "${letter}".`);
  for (const theme of themes) if (!(theme in THEMES)) throw new Error(`No theme "${theme}".`);
  await fs.mkdir(output, { recursive: true });
  if ((await fs.readdir(output)).length) throw new Error('Use an empty batch output directory.');
  const number = frame => String(frame).padStart(4, '0');

  for (const theme of themes) {
    const draw = (letter, frame) => themed(renderArt(letter, frame), theme);
    if (mode === 'stills') {
      await fs.mkdir(path.join(output, 'stills'), { recursive: true });
      await Promise.all(order.map(letter =>
        sharp(draw(letter, 0)).png().toFile(path.join(output, 'stills', `${letter}.${theme}.v1.png`))));
      continue;
    }
    await Promise.all(order.map(letter => fs.mkdir(path.join(output, theme, letter), { recursive: true })));
    for (let frame = 0; frame < frames; frame += 1) {
      await Promise.all(order.map(letter =>
        sharp(draw(letter, frame)).webp({ quality: 92, alphaQuality: 100 })
          .toFile(path.join(output, theme, letter, `${number(frame)}.v1.webp`))));
    }
  }
}

module.exports = { themed, THEMES };

if (require.main === module) {
  main(process.argv[2], process.argv[3], process.argv[4], process.argv[5]).catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
