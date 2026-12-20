// Builds the animated WALL BARRIER title (owner 2026-12-15) as layers the game stacks and animates:
//   fire  : looping fire/electric frames as one sprite sheet (COLS x ROWS, half size)
//   title : the letters + the added gold/magenta outline (static, full size)
//   odds-off / odds-on : the ODDS row with no card lit / all five lit (the game reveals one card
//           at a time by clipping odds-on to each card)
// All layers share one canvas (2120x860) so they line up when stacked.
//
//   node tools/slotfx/build-title-fire-anim.cjs <work dir> [white|red ...] [key=value ...]
// Needs D:/blender/blender.exe (5.3). Writes public/images/battle-assets/<dir>/<name>-anim-*.v1.webp
// Defaults are the WALL BARRIER challenge title. Other titles (2026-12-15, ANCIENT SPEAR!!):
//   name=ancient-spear dir=ally-summon title=<png with {theme}> plateH=300 odds=0
//   plateH: rows of the 2000x660 plate to keep (a one-line title needs about 300); odds=0: no ODDS row
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

const BLENDER = 'D:/blender/blender.exe';
const ROOT = path.resolve(__dirname, '../..');
const TITLES = path.join(ROOT, 'outputs/text-production/slot-title-f-v1');  // black-edge v4 titles
const opt = Object.fromEntries(process.argv.slice(3).filter(a => a.includes('=')).map(a => a.split(/=(.*)/s).slice(0, 2)));
const NAME = opt.name || 'wall-barrier';
const PUBLIC = path.join(ROOT, 'public/images/battle-assets', opt.dir || 'defense-challenge');
const TITLE = opt.title || path.join(TITLES, 'break-the-wall-barrier.{theme}.v4.png');
const ODDS = opt.odds !== '0';
fs.mkdirSync(PUBLIC, { recursive: true });
const ENV = opt.plateH ? { PLATE_H: opt.plateH } : {};
const VERSION = 'v1';
const FRAMES = 16;
const COLS = 4;
const SCALE = 0.5;
const FX = { white: 'electric', red: 'fire' };   // owner 2026-12-15: white = blue electric, red = fire

const work = path.resolve(process.argv[2] || path.join(TITLES, 'anim'));
const themeArgs = process.argv.slice(3).filter(a => !a.includes('='));
const themes = themeArgs.length ? themeArgs : ['white', 'red'];
fs.mkdirSync(work, { recursive: true });

const run = (cmd, args, env = {}) => execFileSync(cmd, args, { env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'inherit'] });
const blender = (script, args) => {
  const out = run(BLENDER, ['-b', '--factory-startup', '-P', path.join(__dirname, script), '--', ...args], ENV).toString();
  if (/Traceback|Error:/.test(out)) throw new Error(out.split('\n').filter(l => /Traceback|Error|line/.test(l)).join('\n'));
};
const compose = (title, out, theme, level, part) =>
  run('node', [path.join(__dirname, 'compose-slot-title-odds.cjs'), title, out, theme, String(level)],
    { SLOTFX_PLATE: '1', SLOTFX_PART: part });
const fire = (plate, title, out, theme, part) => blender('fire-title-fx.py', [plate, title, out, theme, FX[theme], part, String(FRAMES)]);
const finish = (src, out, theme) => blender('finish-slot-title-blender.py', [src, out, theme, 'alpha']);
const webp = (src, out, opts = {}) => sharp(src).webp({ quality: 88, alphaQuality: 90, effort: 6, ...opts }).toFile(out);

(async () => {
  for (const theme of themes) {
    const t0 = Date.now();
    const W = (f) => path.join(work, f).replace(/\\/g, '/');
    const title = path.resolve(TITLE.replace('{theme}', theme)).replace(/\\/g, '/');
    // flat plates from the compose step (no 2D glow; Blender adds it)
    compose(title, W(`plate-title.${theme}.png`), theme, 0, 'title');
    if (ODDS) {
      compose(title, W(`plate-odds-off.${theme}.png`), theme, 0, 'row');
      compose(title, W(`plate-odds-on.${theme}.png`), theme, 5, 'row');
    }
    // onto the padded canvas (+ the outline for the title), then the Blender finish
    fire(W(`plate-title.${theme}.png`), title, W(`title.${theme}.png`), theme, 'title');
    if (ODDS) {
      fire(W(`plate-odds-off.${theme}.png`), title, W(`odds-off.${theme}.png`), theme, 'pad');
      fire(W(`plate-odds-on.${theme}.png`), title, W(`odds-on.${theme}.png`), theme, 'pad');
    }
    for (const part of ODDS ? ['title', 'odds-off', 'odds-on'] : ['title']) {
      finish(W(`${part}.${theme}.png`), W(`${part}.${theme}.final.png`), theme);
      await webp(W(`${part}.${theme}.final.png`), path.join(PUBLIC, `${NAME}-anim-${part}-${theme}.${VERSION}.webp`));
    }
    // looping fire frames -> finish each -> one sprite sheet
    fs.mkdirSync(W(`fire-${theme}`), { recursive: true });
    fire(W(`plate-title.${theme}.png`), title, W(`fire-${theme}/f{i}.png`), theme, 'fx');
    const tiles = [];
    let fw = 0;
    let fh = 0;
    for (let k = 0; k < FRAMES; k += 1) {
      const n = String(k).padStart(2, '0');
      finish(W(`fire-${theme}/f${n}.png`), W(`fire-${theme}/f${n}.final.png`), theme);
      const meta = await sharp(W(`fire-${theme}/f${n}.final.png`)).metadata();
      fw = Math.round(meta.width * SCALE);
      fh = Math.round(meta.height * SCALE);
      tiles.push(await sharp(W(`fire-${theme}/f${n}.final.png`)).resize(fw, fh).png().toBuffer());
    }
    const rows = Math.ceil(FRAMES / COLS);
    const sheet = await sharp({ create: { width: fw * COLS, height: fh * rows, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
      .composite(tiles.map((input, k) => ({ input, left: (k % COLS) * fw, top: Math.floor(k / COLS) * fh })))
      .png().toBuffer();
    await webp(sheet, path.join(PUBLIC, `${NAME}-anim-fire-${theme}.${VERSION}.webp`), { quality: 80 });
    console.log(theme, 'done', `${Math.round((Date.now() - t0) / 1000)}s`, `sheet ${fw * COLS}x${fh * rows}`);
  }
})().catch(e => { console.error(e.message); process.exitCode = 1; });
