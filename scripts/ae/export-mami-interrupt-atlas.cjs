const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const sharp = require("sharp");
const clip = require("../../lib/battle-pixi/presentation/mamiInterruptClip.json");

const root = path.resolve(__dirname, "../..");
const source = path.join(root, "outputs/after-effects/bucha-cutin-v1/render-final");
const output = process.argv[2]
  ? path.resolve(process.argv[2])
  : path.join(root, "public", clip.basePath.slice(1));
const framesPerSheet = clip.columns * clip.rows;

async function frameLayer(frame, cell) {
  const file = path.join(source, "cutin-" + String(frame).padStart(3, "0") + ".png");
  const original = sharp(file);
  const { width, height, hasAlpha } = await original.metadata();
  assert.ok(hasAlpha && width === 1920 && height === 1080, "Invalid v1 master frame: " + file);
  const input = await original.resize(clip.width, clip.height).png().toBuffer();
  return {
    input,
    left: (cell % clip.columns) * clip.width,
    top: Math.floor(cell / clip.columns) * clip.height,
  };
}

async function main() {
  await fs.mkdir(output, { recursive: true });
  for (let start = 0; start < clip.frameCount; start += framesPerSheet) {
    const frameCount = Math.min(framesPerSheet, clip.frameCount - start);
    const atlas = await sharp({ create: {
      width: clip.columns * clip.width,
      height: Math.ceil(frameCount / clip.columns) * clip.height,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    } }).composite(await Promise.all(
      Array.from({ length: frameCount }, (_, cell) => frameLayer(start + cell, cell))
    )).webp({ quality: 88, alphaQuality: 100, effort: 5 }).toBuffer();
    const name = "sheet-" + start / framesPerSheet + ".webp";
    await fs.writeFile(path.join(output, name), atlas, { flag: "wx" });
    console.log(name, atlas.length);
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
