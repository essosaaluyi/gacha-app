const fs = require('node:fs/promises');
const path = require('node:path');
const sharp = require('sharp');
const { renderArt } = require('./render-slot-digits-f-gold.cjs');

const order = '0123456789+';
const cell = { width: 384, height: 400, columns: 4, rows: 3 };

async function build(approvedOne, output) {
  if (!approvedOne || !output) {
    throw new Error('Supply the approved 1 PNG and a new WebP output path.');
  }
  const tiles = await Promise.all(Array.from(order, async (glyph, index) => {
    const art = glyph === '1' ? approvedOne : renderArt(glyph, 0);
    const plus = glyph === '+';
    const { data, info } = await sharp(art)
      .trim({ background: '#00000000', threshold: 4 })
      .resize(plus ? 226 : 366, plus ? 229 : 382, { fit: 'inside' })
      .png()
      .toBuffer({ resolveWithObject: true });
    return {
      input: data,
      left: (index % cell.columns) * cell.width + Math.round((cell.width - info.width) / 2),
      top: Math.floor(index / cell.columns) * cell.height + Math.round((cell.height - info.height) / 2),
    };
  }));
  const atlas = await sharp({ create: {
    width: cell.width * cell.columns,
    height: cell.height * cell.rows,
    channels: 4, background: '#00000000',
  }}).composite(tiles).webp({ quality: 94, alphaQuality: 100 }).toBuffer();
  await fs.mkdir(path.dirname(output), { recursive: true });
  await fs.writeFile(output, atlas, { flag: 'wx' });
}

build(process.argv[2], process.argv[3]).catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
