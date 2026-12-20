// Lays F-family metal letters out as a title and renders the whole title through ONE camera,
// so a low angle makes the lines recede together (owner 2026-12-15: "looking up, so the
// letters feel huge"). Each glyph keeps the digits' sidewall, front plate and reflections
// (render-slot-digits-f-gold.cjs); colours come from the letter renderer's themes.
//
//   node tools/slotfx/render-slot-title-f.cjs <out.png> [theme] [pitch] ["LINE 1|LINE 2"] [line-1 scale] [soft] [outline px]
const sharp = require('sharp');
const digits = require('./slot-digit-f-outlines.cjs');
const letters = require('./slot-letter-f-outlines.cjs');
const { sidewall, frontPlate } = require('./render-slot-digits-f-gold.cjs');
const { themed } = require('./render-slot-letters-f-gold.cjs');

const glyphs = { ...digits, ...letters };
const TRACK = 26;   // gap between glyphs, design px
const SPACE = 150;  // word space, design px
const LEADING = 95; // gap between the lines, design px (at the larger line's scale)
const CAP = [118, 488];

function bounds(contours) {
  const xs = contours[0].map(([x]) => x);
  return [Math.min(...xs), Math.max(...xs)];
}

/** Places every glyph of each line: { glyph, s, ox, oy } in world px, centred on 0,0. */
function layout(lines, scales) {
  const rows = lines.map((text, row) => {
    const s = scales[row];
    let x = 0;
    const items = [];
    for (const ch of text) {
      if (ch === ' ') { x += SPACE * s; continue; }
      const glyph = glyphs[ch];
      if (!glyph) throw new Error(`No outline for "${ch}".`);
      const [left, right] = bounds(glyph.contours);
      items.push({ glyph, s, ox: x - left * s });
      x += (right - left + TRACK) * s;
    }
    return { items, width: x - TRACK * s, height: (CAP[1] - CAP[0]) * s, s };
  });
  const total = rows.reduce((sum, r) => sum + r.height, 0) + LEADING * (rows.length - 1);
  let y = -total / 2;
  for (const row of rows) {
    for (const item of row.items) { item.ox -= row.width / 2; item.oy = y - CAP[0] * row.s; }
    y += row.height + LEADING;
  }
  return rows.flatMap(r => r.items);
}

/**
 * Sentai-logo envelope (owner 2026-12-15, ANCIENT SPEAR!!): bends the whole title in its own
 * plane before the camera sees it. taper: the top edge is that much narrower than the bottom
 * (outer letters lean in; the title is long, so a few % is already a strong lean). arch: the
 * middle grows that fraction of the cap height upward, rising in straight ramps over the outer
 * SLOTFX_RAMP (default 0.4) of each half and flat between them: a trapezoid outline, end letters
 * short and the middle tall. Env SLOTFX_TAPER / SLOTFX_ARCH; both 0 = no change (returns null).
 */
function makeWarp(items, taper = +(process.env.SLOTFX_TAPER || 0), arch = +(process.env.SLOTFX_ARCH || 0)) {
  if (!taper && !arch) return null;
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const { glyph, s, ox, oy } of items) for (const c of glyph.contours) for (const [u, v] of c) {
    x0 = Math.min(x0, ox + u * s); x1 = Math.max(x1, ox + u * s);
    y0 = Math.min(y0, oy + v * s); y1 = Math.max(y1, oy + v * s);
  }
  const cx = (x0 + x1) / 2, half = (x1 - x0) / 2, h = y1 - y0;
  const ramp = +(process.env.SLOTFX_RAMP || 0.4);
  return ([X, Y]) => {
    const up = 1 - (Y - y0) / h;                       // 1 at the top edge, 0 at the bottom
    const n = (X - cx) / half;
    const rise = Math.min(1, (1 - Math.abs(n)) / ramp);
    return [cx + (X - cx) * (1 - taper * up), Y - arch * h * up * rise];
  };
}

/** Adds points along long edges so a warp bends them (straight edges stay straight otherwise). */
function densify(contours, step = 24) {
  return contours.map(c => c.flatMap((p, i) => {
    const q = c[(i + 1) % c.length];
    const n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / step));
    return Array.from({ length: n }, (_, k) => [p[0] + (q[0] - p[0]) * k / n, p[1] + (q[1] - p[1]) * k / n]);
  }));
}

/** The digits' camera, generalised: world px around 0,0, pitch < 0 looks up at the title. */
function makeCamera({ pitch, yaw = 0, roll = 0, focal, cx, cy }) {
  const [x, y, z] = [pitch, yaw, roll].map(a => a * Math.PI / 180);
  const [cxr, cyr, czr] = [x, y, z].map(Math.cos);
  const [sxr, syr, szr] = [x, y, z].map(Math.sin);
  return ([u, v], d = 0) => {
    const a = u * cyr + d * syr;
    const c = -u * syr + d * cyr;
    const h = v * cxr - c * sxr;
    const p = focal / (focal + v * sxr + c * cxr);
    return [cx + (a * czr - h * szr) * p, cy + (a * szr + h * czr) * p];
  };
}

/** Gives each glyph's ids their own suffix and scales its fixed stroke widths with the glyph. */
function own(markup, index, s) {
  return markup
    .replace(/id="([^"]+)"/g, `id="$1_${index}"`)
    .replace(/url\(#([^)]+)\)/g, `url(#$1_${index})`)
    .replace(/stroke-width="([\d.]+)"/g, (_, w) => `stroke-width="${(+w * s).toFixed(2)}"`);
}

// soft = '1' (owner 2026-12-15 "too shiny to read"): lifts the dark middle band of the face
// gradient and fades the diagonal reflection ribbons, so the faces read as one bright shape.
const SOFT = [
  ['#6c3507', '#c58526'], ['#4f2204', '#b07220'], ['#6a3507', '#c58526'],
  ['fill="#ffe466" opacity="0.64"', 'fill="#ffe466" opacity="0.3"'],
  ['fill="url(#gloss)" opacity="1"', 'fill="url(#gloss)" opacity="0.45"'],
  ['fill="#fff096" opacity="0.89"', 'fill="#fff096" opacity="0.4"'],
];
const soften = (markup) => SOFT.reduce((m, [a, b]) => m.split(a).join(b), markup);

// outline px (owner 2026-12-15 "keep the colours, make the edges black"): a solid black keyline
// around the title's silhouette, drawn under the letters at the final 1920 px size.
async function blackOutline(png, px) {
  const { width, height } = await sharp(png).metadata();
  const alpha = await sharp(png).extractChannel('alpha').toBuffer();
  // Grow the silhouette: blur the alpha, then keep anything above a low threshold.
  const grown = await sharp(alpha, { raw: undefined }).blur(px * 0.55).threshold(8).toBuffer();
  const ring = await sharp({ create: { width, height, channels: 3, background: '#000000' } })
    .joinChannel(grown).png().toBuffer();
  return sharp(ring).composite([{ input: png }]).png().toBuffer();
}

async function render(out, theme = 'white', pitch = -34, text = 'BREAK THE|WALL BARRIER', small = 0.62, soft = '0', outline = '0') {
  const tone = soft === '1' ? soften : (m) => m;
  const lines = text.split('|');
  const scales = lines.map((_, i) => (i === 0 && lines.length > 1 ? +small : 1));
  const items = layout(lines, scales);
  const W = 6400, H = 3200;
  const cam = makeCamera({ pitch: +pitch, yaw: 0, focal: 3600, cx: W / 2, cy: H / 2 });
  const defs = [];
  const warp = makeWarp(items);
  const body = items.map(({ glyph, s, ox, oy }, index) => {
    const project = warp
      ? ([u, v], d = 0) => cam(warp([ox + u * s, oy + v * s]), d * s)
      : ([u, v], d = 0) => cam([ox + u * s, oy + v * s], d * s);
    const contours = warp ? densify(glyph.contours) : glyph.contours;
    const resources = [];
    const art = tone(sidewall(contours, project, resources) + frontPlate(contours, project, 0, resources));
    defs.push(own(tone(resources.join('')), index, s));
    return own(art, index, s);
  }).join('');
  const svg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
    <defs>${defs.join('')}</defs>${body}</svg>`);
  let png = await sharp(themed(svg, theme), { limitInputPixels: false }).trim({ threshold: 1 })
    .extend({ top: 60, bottom: 60, left: 60, right: 60, background: '#00000000' })
    .resize({ width: 1920, withoutEnlargement: true }).png().toBuffer();
  if (+outline > 0) png = await blackOutline(png, +outline);
  await sharp(png).toFile(out);
}

module.exports = { layout, glyphs, makeWarp, densify };

if (require.main === module) {
  render(...process.argv.slice(2)).catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
