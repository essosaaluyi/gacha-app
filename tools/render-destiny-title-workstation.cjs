// Rebuilds the workstation media from the archived Destiny Battle review renders.
// The preview page only reads the resulting versioned files in public/.
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const sharp = require("sharp");
const art = require("../outputs/fatal-mode/destiny-battle-matchup-v14/art.cjs");
const fx = require("../outputs/fatal-mode/destiny-battle-matchup-v14/effects.cjs");

const project = path.resolve(__dirname, "..");
const review = path.join(project, "outputs/fatal-mode");
const source = path.join(review, "destiny-battle-matchup-v22");
const work = path.join(review, "destiny-title-workstation/scene-v1");
const images = path.join(project, "public/images/battle-assets/destiny-title");
const videos = path.join(project, "public/videos/battle-assets/destiny-title");
const width = 960;
const height = 540;
const openingMovie = path.join(source, "destiny-battle-r3-vs-elias.v22.mp4");
const pad = (index, digits = 3) => String(index).padStart(digits, "0");
const uri = (buffer) => `data:image/png;base64,${buffer.toString("base64")}`;
const tile = (input, left = 0, top = 0) => ({ input, left, top });

function raster(svg, w = width, h = height) {
  const sized = svg.toString().replace('width="1920" height="1080"', `width="${w}" height="${h}"`);
  return sharp(Buffer.from(sized)).png().toBuffer();
}

function opacity(svg, amount) {
  return Buffer.from(svg.toString().replace(/^([^>]+>)([\s\S]*)<\/svg>$/, `$1<g opacity="${amount}">$2</g></svg>`));
}

function surface(w, h, alpha) {
  return sharp({
    create: { width: w, height: h, channels: alpha ? 4 : 3, background: alpha ? "#0000" : "#000" },
  });
}

function cache(make) {
  const promises = new Map();
  return (index) => {
    if (!promises.has(index)) promises.set(index, make(index));
    return promises.get(index);
  };
}

async function makeTrackLayer(layers) {
  const alpha = await surface(width, height, true).composite(layers.map((input) => tile(input))).png().toBuffer();
  return Promise.all([
    sharp(alpha).flatten({ background: "#000" }).png().toBuffer(),
    sharp(alpha).extractChannel(3).resize(width / 2, height, { fit: "fill" }).png().toBuffer(),
  ]);
}

async function prepareEffects(assets) {
  const [terrain, shade, seam] = await Promise.all([
    art.fireFrame(13),
    raster(art.svg(`<defs><linearGradient id="titleShade" x2="0" y2="1">
      <stop offset=".57" stop-color="#080b1b" stop-opacity="0"/>
      <stop offset="1" stop-color="#080b1b" stop-opacity=".55"/>
    </linearGradient></defs><rect width="1920" height="1080" fill="url(#titleShade)"/>`)),
    raster(art.verticalDivider()),
  ]);
  const backdrop = uri(terrain);
  const back = cache(async (step) => {
    const [atmosphere, flames] = await Promise.all([
      raster(opacity(art.behindFire(backdrop, step / 24), .30)),
      sharp(path.join(review, "destiny-battle-matchup-mock-v2/flames.v2", `${pad(step, 4)}.webp`))
        .resize(width, height).png().toBuffer(),
    ]);
    return makeTrackLayer([atmosphere, shade, seam, flames]);
  });
  const front = cache(async (step) => {
    const phase = step / 24;
    return Promise.all([
      art.vsLayer(assets, phase, width, height),
      raster(art.bands(phase)),
    ]);
  });
  const idle = cache(async (step) => {
    const [[versus, bands], title] = await Promise.all([
      front(step), art.silverTitle(assets.title, step / 24).then(raster),
    ]);
    return makeTrackLayer([versus, title, bands]);
  });
  return { back, front, idle };
}

async function foreground(index, timing, step, effects, assets) {
  if (index >= timing.byId.G.frame) return effects.idle(step);
  const seconds = index / timing.fps - timing.titleContact;
  const motion = fx.titleMotion(index / timing.fps, timing.titleContact);
  const sparks = fx.titleSparks(seconds);
  const [[versus, bands], title, contact] = await Promise.all([
    effects.front(step),
    motion ? art.silverTitle(assets.title, step / 24, motion).then(raster) : null,
    sparks ? raster(sparks) : null,
  ]);
  return makeTrackLayer([versus, title, bands, contact].filter(Boolean));
}

async function screenTrack(index, timing) {
  if (index <= timing.openingUpdate.threeGoldFrames[1]) {
    return sharp(path.join(review, "destiny-battle-matchup-v16/gold-frames", `${pad(index)}.png`))
      .resize(width, height).png().toBuffer();
  }
  for (const [cut, side] of [["H", "right"], ["I", "center"], ["J", "left"]]) {
    const age = (index - timing.byId[cut].frame) / timing.fps;
    if (age < 0 || age > .35) continue;
    const pulse = .90 * fx.smooth((age + .016) / .073) * (1 - fx.smooth((age - .079) / .268));
    const rgba = await raster(opacity(art.response(side), pulse.toFixed(4)));
    return sharp(rgba).flatten({ background: "#000" }).png().toBuffer();
  }
  return null;
}

async function writeMovie(timing, assets) {
  const effects = await prepareEffects(assets);
  async function writeFrame(index) {
    let layers;
    if (index < timing.byId.F.frame) {
      const opening = await sharp(path.join(source, "frames", `${pad(index)}.jpg`))
        .resize(width, height).png().toBuffer();
      layers = [tile(opening)];
    } else {
      const step = Math.floor((index / timing.fps % 3) * 24 + 1e-8);
      const [[backRgb, backAlpha], [frontRgb, frontAlpha], screen] = await Promise.all([
        effects.back(step), foreground(index, timing, step, effects, assets), screenTrack(index, timing),
      ]);
      // The browser reads top-left as the opening or screen blend, top-right as
      // rear RGB, bottom-left as front RGB, and bottom-right as two alpha masks.
      layers = [
        tile(backRgb, width, 0), tile(frontRgb, 0, height),
        tile(backAlpha, width, height), tile(frontAlpha, width + width / 2, height),
      ];
      if (screen) layers.push(tile(screen));
    }
    await surface(width * 2, height * 2, false).composite(layers)
      .jpeg({ quality: 95, chromaSubsampling: "4:4:4" }).toFile(path.join(work, `${pad(index)}.jpg`));
  }
  for (let first = 0; first < timing.frames; first += 4) {
    await Promise.all(Array.from({ length: Math.min(4, timing.frames - first) }, (_, offset) => writeFrame(first + offset)));
    if ((first + 4) % 60 === 0) console.log(`Packed ${first + 4}/${timing.frames}`);
  }
  execFileSync("ffmpeg", [
    "-hide_banner", "-loglevel", "error", "-n", "-framerate", String(timing.fps),
    "-i", path.join(work, "%03d.jpg"), "-i", openingMovie,
    "-map", "0:v:0", "-map", "1:a:0", "-frames:v", String(timing.frames),
    "-c:v", "libx264", "-preset", "fast", "-crf", "16", "-pix_fmt", "yuv420p", "-profile:v", "high",
    "-level:v", "4.2", "-c:a", "copy", "-movflags", "+faststart", path.join(videos, "scene.v1.mp4"),
  ], { stdio: "inherit", windowsHide: true });
}

async function writePortraits(assets) {
  const variants = ["destiny-battle-matchup-v17", "destiny-battle-matchup-v22", "destiny-battle-matchup-v23-r4", "destiny-battle-matchup-v24-sr1"];
  const pairs = await Promise.all(variants.map(async (name) =>
    JSON.parse(await fs.readFile(path.join(review, name, "timing.json"), "utf8")).matchup.fighters
  ));
  const portraits = pairs.map(([player]) => player);
  await Promise.all(portraits.map(({ id, portrait }) =>
    sharp(path.join(project, portrait)).webp({ quality: 92 }).toFile(path.join(images, `${id.toLowerCase()}.v1.webp`))
  ));
  // Fit all three R1 faces inside the left side, including the one nearest the VS.
  const portrait = await raster(art.svg(`<defs>
    <linearGradient id="edge" gradientUnits="userSpaceOnUse" x1="672" x2="702" y1="0" y2="0">
      <stop stop-color="white"/><stop offset="1" stop-color="white" stop-opacity="0"/>
    </linearGradient>
    <linearGradient id="height" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="136" y2="934">
      <stop stop-color="white" stop-opacity="0"/><stop offset=".05" stop-color="white"/>
      <stop offset=".87" stop-color="white"/><stop offset="1" stop-color="white" stop-opacity="0"/>
    </linearGradient>
    <mask id="edgeMask"><rect width="960" height="1080" fill="url(#edge)"/></mask>
    <mask id="heightMask"><rect width="960" height="1080" fill="url(#height)"/></mask>
  </defs><g mask="url(#heightMask)"><g mask="url(#edgeMask)">
    <image x="-96" y="136" width="798" height="798" href="${assets.portraits[0]}"/>
  </g></g>`), 1280, 720);
  await sharp(assets.field).resize(1280, 720).png().toBuffer()
    .then((field) => sharp(field).composite([tile(portrait)]).png().toBuffer())
    .then((field) => sharp(field).extract({ left: 0, top: 0, width: 640, height: 720 })
      .webp({ quality: 92 }).toFile(path.join(images, "r1.v2.webp")));
}

async function main() {
  const timing = JSON.parse(await fs.readFile(path.join(source, "timing.json"), "utf8"));
  assert.deepEqual([timing.fps, timing.frames, timing.byId.F.frame, timing.byId.G.frame], [60, 333, 56, 78]);
  await Promise.all([work, images, videos].map((folder) => fs.mkdir(folder, { recursive: true })));
  const assets = await art.load();
  await writePortraits(assets);
  if (!process.argv.includes("--portraits-only")) await writeMovie(timing, assets);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
