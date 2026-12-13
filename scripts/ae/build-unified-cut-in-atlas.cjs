// Render the three TIFF sequences from export-unified-cut-in-passes.jsx first.
const fs = require("node:fs/promises");
const path = require("node:path");
const sharp = require("sharp");

const root = path.resolve(__dirname, "../..");
const source = path.join(root, "outputs/after-effects/unified-cut-in-v1");
const basePath = "/images/battle-assets/cut-ins/unified.v1";
const output = path.join(root, "public", basePath);
const original = require("../../lib/battle-pixi/presentation/mamiInterruptClip.json");
const art = path.join(root, "public/images/battle-scenes/attack-faceoffs/character-layers");
const { players } = require(path.join(art, "manifest.json"));
const dimensions = { width: 576, height: 324, columns: 4, rows: 3 };
const { width, height, columns, rows } = dimensions;

// Eye and face anchors marked on a 384px-wide contact sheet of the current art.
// R1 is framed wide enough to include the other two dragons.
const framing = {
  R1: [113, 88, 0.92], R2: [123, 95, 1], R3: [117, 82, 1], R4: [154, 63, 1.04],
  SR1: [129, 78, 1], SR2: [139, 98, 1], SR3: [100, 87, 1], SR4: [137, 108, 0.97],
  SSR1: [139, 66, 0.92], SSR2: [141, 75, 1], SSR3: [135, 83, 1], SSR4: [150, 71, 1],
  UR1: [140, 84, 1], UR2: [119, 87, 1], UR3: [148, 77, 1],
};

const webp = { quality: 88, alphaQuality: 100, effort: 5 };
const frameId = (frame) => String(frame).padStart(3, "0");

async function makeSheets(pass) {
  const cells = columns * rows;
  for (let first = 0; first < original.frameCount; first += cells) {
    const count = Math.min(cells, original.frameCount - first);
    const tiles = await Promise.all(Array.from({ length: count }, async (_, index) => {
      const file = path.join(source, pass + "-" + frameId(first + index) + ".tif");
      const input = await sharp(file).ensureAlpha().png().toBuffer();
      return { input, left: (index % columns) * width, top: Math.floor(index / columns) * height };
    }));
    const data = await sharp({
      create: { width: width * columns, height: height * Math.ceil(count / columns), channels: 4, background: "#0000" },
    }).composite(tiles).webp(webp).toBuffer();
    await fs.writeFile(path.join(output, pass + "-" + first / cells + ".webp"), data, { flag: "wx" });
  }
}

async function main() {
  const motion = JSON.parse((await fs.readFile(path.join(source, "motion.json"), "utf8")).replace(/^\uFEFF/, ""));
  if (motion.poses.length !== original.frameCount) throw new Error("Portrait track length does not match the cut-in.");
  await fs.mkdir(output, { recursive: true });
  await Promise.all(["plate", "light", "coins"].map(makeSheets));

  const portraits = {};
  for (const [code, [x, y, scale]] of Object.entries(framing)) {
    const file = code === "UR1"
      ? path.join(root, "outputs/after-effects/bucha-cutin-v1/assets/mami.png")
      : path.join(art, "edited", players[code]);
    const trimmed = await sharp(file).resize(960, 540).ensureAlpha().raw().toBuffer();
    let left = 960, top = 540, right = 0, bottom = 0;
    for (let row = 0; row < 540; row++) {
      for (let column = 0; column < 960; column++) {
        if (trimmed[(row * 960 + column) * 4 + 3] < 4) continue;
        left = Math.min(left, column); right = Math.max(right, column);
        top = Math.min(top, row); bottom = Math.max(bottom, row);
      }
    }
    if (right <= left || bottom <= top) throw new Error("Empty character art: " + code);
    const data = await sharp(trimmed, { raw: { width: 960, height: 540, channels: 4 } })
      .extract({ left, top, width: right - left + 1, height: bottom - top + 1 }).webp(webp).toBuffer();
    await fs.writeFile(path.join(output, code.toLowerCase() + ".webp"), data, { flag: "wx" });
    portraits[code] = [left * 2 - x * 5, top * 2 - y * 5, scale];
  }

  const metadata = { basePath, ...dimensions, ...motion, portraits };
  const json = JSON.stringify(metadata, null, 2)
    .replace(/\[\s*(-?[\d.]+(?:,\s*-?[\d.]+)*)\s*\]/g, (_, numbers) => "[" + numbers.replace(/\s/g, "") + "]");
  await fs.writeFile(path.join(root, "lib/battle-pixi/presentation/unifiedCutInClip.json"), json + "\n", { flag: "wx" });
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
