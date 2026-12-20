// Title card: the metal title (render-slot-title-f.cjs) with glow, gloss, star glints and a
// lens flare, and under it an ODDS row (owner 2026-12-15): "ODDS" plus five tilted card slots
// on a simple sword-shaped plate (the "zabuton"), with `level` of the five lit by the
// game's card back.
//
// Owner 2026-12-15 (2nd pass): the row is tilted back a little in perspective; ODDS has its own
// style so it reads apart from the title (a purple gradient with a neon light-blue glow); the lit
// cards' edges glow yellow.
//
//   node tools/slotfx/compose-slot-title-odds.cjs <title.png> <out.png> [white|red] [level 0-5] [bg]
// Pass bg = "#0a0d14" (or any colour) for a review image; leave it out for a transparent PNG.
const sharp = require('sharp');
const glyphs = { ...require('./slot-digit-f-outlines.cjs'), ...require('./slot-letter-f-outlines.cjs') };

const CARD_BACK = 'public/images/cards/player/card-back.v3.webp';
const W = 2000;
const H = 660;
/** The ODDS row is drawn flat at this size, then warped. */
const RW = 1300;
const RH = 300;
/** Tilt of the row: the far (top) edge comes in by this share of the width on each side. */
const ROW_TILT = 0.035;

const LOOK = {
  white: { glow: '#9fd2ff', glowCore: '#ffffff', flare: '#cfe8ff', ghost: '#7fb8ff', accent: '#8fd0ff' },
  red: { glow: '#ff2a12', glowCore: '#ffd2b8', flare: '#ffb08a', ghost: '#ff6a3a', accent: '#ff4a2a' },
};
const NEON = '#5ff0ff';
const CARD_LIGHT = '#ffd23a';

const b64 = async (input, width) => `data:image/png;base64,${(await sharp(input).resize({ width }).png().toBuffer()).toString('base64')}`;

/** A four-point star glint with a soft halo. */
function glint(x, y, r, color, angle = 0) {
  const arm = (len, wid) => `M${-len},0 Q0,${-wid} ${len},0 Q0,${wid} ${-len},0Z`;
  return `<g transform="translate(${x} ${y}) rotate(${angle})">
    <circle r="${r * 0.9}" fill="url(#halo)" opacity="0.85"/>
    <path d="${arm(r * 2.6, r * 0.16)}" fill="#fff"/>
    <path d="${arm(r * 1.5, r * 0.14)}" fill="#fff" transform="rotate(90)"/>
    <path d="${arm(r * 0.9, r * 0.1)}" fill="${color}" transform="rotate(45)" opacity="0.8"/>
    <path d="${arm(r * 0.9, r * 0.1)}" fill="${color}" transform="rotate(-45)" opacity="0.8"/>
    <circle r="${r * 0.18}" fill="#fff"/>
  </g>`;
}

/** "ODDS" as flat, slanted letters: red-to-black gradient face, white keyline, neon light-blue glow. */
function neonText(text, x, cy, capHeight) {
  const s = capHeight / 370;
  let pen = 0;
  const paths = [];
  for (const ch of text) {
    const glyph = glyphs[ch];
    const xs = glyph.contours[0].map(([px]) => px);
    const left = Math.min(...xs);
    const right = Math.max(...xs);
    paths.push(glyph.contours.map(c =>
      `M${c.map(([px, py]) => `${(x + pen + (px - left) * s).toFixed(1)} ${(cy + (py - 303) * s).toFixed(1)}`).join('L')}Z`).join(''));
    pen += (right - left + 34) * s;
  }
  const d = paths.join('');
  const slant = `translate(${x} ${cy}) skewX(-12) translate(${-x} ${-cy})`;
  return `<g transform="${slant}">
    <path d="${d}" fill="none" stroke="${NEON}" stroke-width="7" stroke-linejoin="round" filter="url(#neonWide)" opacity="0.7"/>
    <path d="${d}" fill="none" stroke="#b8ffff" stroke-width="4.5" stroke-linejoin="round" filter="url(#neonTight)"/>
    <path d="${d}" fill="url(#oddsFill)" fill-rule="evenodd"/>
    <path d="${d}" fill="url(#oddsGloss)" fill-rule="evenodd"/>
    <path d="${d}" fill="none" stroke="#eaffff" stroke-width="2.4" stroke-linejoin="round"/>
  </g>`;
}

/** One card slot: tilted on the screen and turned about its vertical axis; lit = the card back. */
function cardSlot(cx, cy, lit, back, i) {
  const w = 74;
  const h = 111;
  // roll -14 deg on screen, turned ~38 deg about the vertical axis (cos ~ 0.78) with a little
  // skew for the near edge, as an affine stand-in for the perspective
  const t = `translate(${cx} ${cy}) rotate(-14) skewY(-9) scale(0.78 1)`;
  const box = `x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" rx="7"`;
  if (!lit) {
    return `<g transform="${t}">
      <rect ${box} fill="#05070c" fill-opacity="0.75" stroke="#8796ad" stroke-width="2.5" stroke-opacity="0.6"/>
      <rect x="${-w / 2 + 6}" y="${-h / 2 + 6}" width="${w - 12}" height="${h - 12}" rx="4" fill="none" stroke="#3b4658" stroke-width="1.5"/>
    </g>`;
  }
  return `<g transform="${t}">
    <rect ${box} fill="none" stroke="${CARD_LIGHT}" stroke-width="6" filter="url(#cardGlow)" opacity="0.8"/>
    <clipPath id="cardClip${i}"><rect ${box}/></clipPath>
    <image href="${back}" x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" clip-path="url(#cardClip${i})" preserveAspectRatio="xMidYMid slice"/>
    <rect ${box} fill="url(#cardSheen)"/>
    <rect ${box} fill="none" stroke="#ffe066" stroke-width="5" opacity="0.95" filter="url(#edgeBloom)"/>
    <rect ${box} fill="none" stroke="#fffbe6" stroke-width="2.6"/>
  </g>`;
}

/** The ODDS row, drawn flat in its own RW x RH frame. */
async function rowImage(look, lit) {
  const back = await b64(CARD_BACK, 160);
  const y = RH / 2;
  const plateX = 30;
  const cards = Array.from({ length: 5 }, (_, i) =>
    cardSlot(plateX + 560 + i * 112, y + 2, i < lit, back, i)).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${RW}" height="${RH}">
  <defs>
    <filter id="cardGlow" x="-80%" y="-80%" width="260%" height="260%"><feGaussianBlur stdDeviation="5"/></filter>
    <filter id="edgeBloom" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2"/></filter>
    <filter id="neonWide" x="-30%" y="-60%" width="160%" height="220%"><feGaussianBlur stdDeviation="5"/></filter>
    <filter id="neonTight" x="-20%" y="-40%" width="140%" height="180%"><feGaussianBlur stdDeviation="1.4"/></filter>
    <linearGradient id="oddsFill" x1="0" y1="${y - 44}" x2="0" y2="${y + 44}" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="#ff6a5a"/><stop offset="0.3" stop-color="#e8121c"/>
      <stop offset="0.62" stop-color="#7a0008"/><stop offset="1" stop-color="#0c0002"/>
    </linearGradient>
    <linearGradient id="oddsGloss" x1="0" y1="${y - 44}" x2="0" y2="${y + 44}" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="#fff" stop-opacity="0.55"/><stop offset="0.42" stop-color="#fff" stop-opacity="0.12"/>
      <stop offset="0.46" stop-color="#fff" stop-opacity="0"/>
    </linearGradient>
    <linearGradient id="cardSheen" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#fff" stop-opacity="0.45"/>
      <stop offset="0.3" stop-color="#fff" stop-opacity="0.05"/>
      <stop offset="0.55" stop-color="#fff" stop-opacity="0"/>
      <stop offset="0.62" stop-color="#fff" stop-opacity="0.18"/>
      <stop offset="0.68" stop-color="#fff" stop-opacity="0"/>
    </linearGradient>
  </defs>
  ${neonText('ODDS', plateX + 190, y, 76)}
  ${cards}
</svg>`;
  return sharp(Buffer.from(svg)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
}

/** Solves the 3x3 homography that maps each `from` point to its `to` point. */
function homography(from, to) {
  const A = [];
  from.forEach(([x, y], i) => {
    const [u, v] = to[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u]);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y, v]);
  });
  for (let c = 0; c < 8; c += 1) {
    let p = c;
    for (let r = c + 1; r < 8; r += 1) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    [A[c], A[p]] = [A[p], A[c]];
    for (let r = 0; r < 8; r += 1) {
      if (r === c) continue;
      const f = A[r][c] / A[c][c];
      for (let k = c; k < 9; k += 1) A[r][k] -= f * A[c][k];
    }
  }
  const h = A.map((row, i) => row[8] / row[i]);
  return [...h, 1];
}

/** Tilts the flat row back: the top edge narrows (a far edge), sampled bilinearly. */
async function tiltRow({ data, info }) {
  const { width: w, height: h } = info;
  const k = ROW_TILT * w;
  const dst = [[k, h * 0.05], [w - k, h * 0.05], [w, h], [0, h]];
  const src = [[0, 0], [w, 0], [w, h], [0, h]];
  const m = homography(dst, src); // output pixel -> source pixel
  const out = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const z = m[6] * x + m[7] * y + m[8];
      const sx = (m[0] * x + m[1] * y + m[2]) / z;
      const sy = (m[3] * x + m[4] * y + m[5]) / z;
      if (sx < 0 || sy < 0 || sx > w - 1 || sy > h - 1) continue;
      const x0 = Math.floor(sx);
      const y0 = Math.floor(sy);
      const fx = sx - x0;
      const fy = sy - y0;
      const x1 = Math.min(x0 + 1, w - 1);
      const y1 = Math.min(y0 + 1, h - 1);
      for (let c = 0; c < 4; c += 1) {
        const p = (yy, xx) => data[(yy * w + xx) * 4 + c];
        out[(y * w + x) * 4 + c] = Math.round(
          p(y0, x0) * (1 - fx) * (1 - fy) + p(y0, x1) * fx * (1 - fy) +
          p(y1, x0) * (1 - fx) * fy + p(y1, x1) * fx * fy);
      }
    }
  }
  const png = await sharp(out, { raw: { width: w, height: h, channels: 4 } }).png().toBuffer();
  return `data:image/png;base64,${png.toString('base64')}`;
}

async function compose(titlePath, out, theme = 'white', level = '2', bg) {
  const look = LOOK[theme];
  if (!look) throw new Error(`No look "${theme}" (white, red).`);
  const lit = Math.max(0, Math.min(5, +level));
  const tint = look.glow.match(/\w\w/g).map(v => (parseInt(v, 16) / 255).toFixed(3));
  const titleMeta = await sharp(titlePath).metadata();
  const tw = 1840;
  const th = Math.round(titleMeta.height * tw / titleMeta.width);
  const tx = (W - tw) / 2;
  const ty = 20;
  const title = await b64(titlePath, tw);
  const row = await tiltRow(await rowImage(look, lit));

  // points on the title (fractions of its box) for the glints: letter corners and top edges
  const P = (fx, fy) => [tx + fx * tw, ty + fy * th];
  const glints = [
    [...P(0.078, 0.44), 30, -8], [...P(0.287, 0.15), 20, 6], [...P(0.565, 0.15), 16, 0],
    [...P(0.44, 0.44), 26, 4], [...P(0.765, 0.44), 22, -4], [...P(0.95, 0.80), 34, 10],
  ];
  const [fx, fy] = P(0.44, 0.44);
  const rowX = 730;
  const rowY = ty + th + 50 - RH / 2;
  // SLOTFX_PLATE=1: leave out the 2D glow and lens flare, for the Blender compositor finish
  // (finish-slot-title-blender.py), which adds its own bloom, streaks and flare ghosts.
  const plate = process.env.SLOTFX_PLATE === '1';
  // SLOTFX_PART=title | row: only the title (with its sweep and glints) or only the ODDS row, on the
  // same canvas, so the game can stack and animate them separately (fire-title-fx.py, 2026-12-15).
  const part = process.env.SLOTFX_PART || 'all';
  const showTitle = part !== 'row';
  const showRow = part !== 'title';

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
  <defs>
    <filter id="titleGlow" x="-20%" y="-40%" width="140%" height="180%">
      <feColorMatrix type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 1 0"/>
      <feGaussianBlur stdDeviation="22"/>
    </filter>
    <filter id="titleGlowTint" x="-20%" y="-40%" width="140%" height="180%">
      <feColorMatrix type="matrix" values="0 0 0 0 ${tint[0]}  0 0 0 0 ${tint[1]}  0 0 0 0 ${tint[2]}  0 0 0 1.3 0"/>
      <feGaussianBlur stdDeviation="30"/>
    </filter>
    <filter id="soft" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="3"/></filter>
    <radialGradient id="halo"><stop offset="0" stop-color="#fff" stop-opacity="0.95"/>
      <stop offset="0.25" stop-color="${look.glowCore}" stop-opacity="0.55"/>
      <stop offset="1" stop-color="${look.glow}" stop-opacity="0"/></radialGradient>
    <radialGradient id="ghost"><stop offset="0.6" stop-color="${look.ghost}" stop-opacity="0"/>
      <stop offset="0.9" stop-color="${look.ghost}" stop-opacity="0.35"/>
      <stop offset="1" stop-color="${look.ghost}" stop-opacity="0"/></radialGradient>
    <radialGradient id="ghostFill"><stop offset="0" stop-color="${look.flare}" stop-opacity="0.18"/>
      <stop offset="1" stop-color="${look.flare}" stop-opacity="0"/></radialGradient>
    <linearGradient id="streak" x1="0" x2="1" y1="0" y2="0">
      <stop offset="0" stop-color="${look.flare}" stop-opacity="0"/>
      <stop offset="0.42" stop-color="${look.flare}" stop-opacity="0.55"/>
      <stop offset="0.5" stop-color="#fff" stop-opacity="1"/>
      <stop offset="0.58" stop-color="${look.flare}" stop-opacity="0.55"/>
      <stop offset="1" stop-color="${look.flare}" stop-opacity="0"/>
    </linearGradient>
    <linearGradient id="sweep" x1="0" y1="0" x2="1" y2="0.35">
      <stop offset="0.30" stop-color="#fff" stop-opacity="0"/>
      <stop offset="0.38" stop-color="#fff" stop-opacity="0.55"/>
      <stop offset="0.41" stop-color="#fff" stop-opacity="0"/>
      <stop offset="0.47" stop-color="#fff" stop-opacity="0"/>
      <stop offset="0.49" stop-color="#fff" stop-opacity="0.3"/>
      <stop offset="0.52" stop-color="#fff" stop-opacity="0"/>
    </linearGradient>
    <mask id="titleMask" maskUnits="userSpaceOnUse" x="0" y="0" width="${W}" height="${H}">
      <image href="${title}" x="${tx}" y="${ty}" width="${tw}" height="${th}" filter="url(#titleMaskWhite)"/>
    </mask>
    <filter id="titleMaskWhite"><feColorMatrix type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 1 0"/></filter>
  </defs>
  ${bg ? `<rect width="${W}" height="${H}" fill="${bg}"/>` : ''}

  <!-- glow behind the title: a wide coloured bloom and a tight white rim -->
  ${plate ? '' : `<g opacity="0.9"><image href="${title}" x="${tx}" y="${ty}" width="${tw}" height="${th}" filter="url(#titleGlowTint)"/></g>
  <g opacity="0.35"><image href="${title}" x="${tx}" y="${ty}" width="${tw}" height="${th}" filter="url(#titleGlow)"/></g>`}

  <!-- the ODDS row (tilted back) sits under the title's lower right -->
  ${showRow ? `<image href="${row}" x="${rowX}" y="${rowY}" width="${RW}" height="${RH}"/>` : ''}

  <!-- title, then a gloss sweep clipped to it -->
  ${showTitle ? `<image href="${title}" x="${tx}" y="${ty}" width="${tw}" height="${th}"/>
  <rect x="${tx}" y="${ty}" width="${tw}" height="${th}" fill="url(#sweep)" mask="url(#titleMask)"/>` : ''}

  <!-- lens flare: an anamorphic streak through the brightest glint and ghosts along the axis -->
  ${plate ? '' : `<g>
    <ellipse cx="${fx}" cy="${fy}" rx="900" ry="5" fill="url(#streak)" opacity="0.85"/>
    <ellipse cx="${fx}" cy="${fy}" rx="420" ry="16" fill="url(#streak)" opacity="0.35" filter="url(#soft)"/>
    ${[[0.3, 26], [0.62, 12], [1.0, 40], [1.3, 16]].map(([k, r]) => {
      const gx = fx + (W / 2 - fx) * k * 2 + 260 * k;
      const gy = fy + (H / 2 - fy) * k * 1.1;
      return `<circle cx="${gx}" cy="${gy}" r="${r}" fill="url(#ghostFill)"/><circle cx="${gx}" cy="${gy}" r="${r}" fill="url(#ghost)"/>`;
    }).join('')}
  </g>`}
  ${!showTitle ? '' : glints.map(([x, y, r, a]) => glint(x, y, r, look.glow, a)).join('')}
</svg>`;
  await sharp(Buffer.from(svg)).png().toFile(out);
}

compose(...process.argv.slice(2)).catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
