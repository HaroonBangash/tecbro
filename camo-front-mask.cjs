// The camo softshell's only front view is the left jacket of a back+front pair whose
// sleeve overlaps the back view. Keep only the front jacket: left of the sleeve edge
// traced by eye on the photo (source px), white everywhere else, edge softened 1px.
const sharp = require('D:/zain-v9/server/node_modules/sharp');
const keep = [[0,0],[1250,0],[1250,800],[1200,820],[1365,900],[1530,1090],[1640,1365],[1705,1640],[1745,1910],[1780,2330],[2000,2330],[2000,3000],[0,3000]];
(async () => {
  const src = 'D:/zain-v9/server/data/uploads/chill-bloc-camo-softshell-jacket-01-09436628.webp';
  const svg = `<svg width="3000" height="3000" xmlns="http://www.w3.org/2000/svg"><rect width="3000" height="3000" fill="#000"/><polygon points="${keep.map(p => p.join(',')).join(' ')}" fill="#fff"/></svg>`;
  const { data: mask } = await sharp(Buffer.from(svg)).flatten({ background: '#000' }).blur(1.2).extractChannel(0).raw().toBuffer({ resolveWithObject: true });
  const { data: px } = await sharp(src).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const out = Buffer.alloc(px.length);
  for (let i = 0, j = 0; j < mask.length; j++, i += 3) { const a = mask[j] / 255; for (let c = 0; c < 3; c++) out[i + c] = Math.round(px[i + c] * a + 255 * (1 - a)); }
  await sharp(out, { raw: { width: 3000, height: 3000, channels: 3 } }).png().toFile(process.argv[2] || 'camo-front-masked.png');
})();
