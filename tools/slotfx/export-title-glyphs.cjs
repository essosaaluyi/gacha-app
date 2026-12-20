// Writes the title's glyph outlines, laid out like render-slot-title-f.cjs, as JSON for the
// Blender 3D title (build-title-3d-blender.py). World px, y down, centred on 0,0.
//   node tools/slotfx/export-title-glyphs.cjs <out.json> ["LINE 1|LINE 2"] [line-1 scale]
const fs = require('fs');
const { layout } = require('./render-slot-title-f.cjs');

const [out, text = 'BREAK THE|WALL BARRIER', small = '1.86'] = process.argv.slice(2);
const lines = text.split('|');
const scales = lines.map((_, i) => (i === 0 && lines.length > 1 ? +small : 1));
// the 3D letters are fattened and rimmed, so the lines get extra room (px, y down)
const LINE_SHIFT = [-70, 45];
const n0 = lines[0].replace(/ /g, '').length;
const glyphs = layout(lines, scales).map(({ glyph, s, ox, oy }, i) => {
  const line = lines.length > 1 && i < n0 ? 0 : 1;
  const dy = lines.length > 1 ? LINE_SHIFT[line] : 0;
  return {
    line,
    scale: s,
    contours: glyph.contours.map(c => c.map(([u, v]) => [+(ox + u * s).toFixed(2), +(oy + v * s + dy).toFixed(2)])),
  };
});
fs.writeFileSync(out, JSON.stringify({ text, glyphs }));
console.log(`${glyphs.length} glyphs -> ${out}`);
