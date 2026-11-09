// One front view per product, framed the same way for every product:
// the garment is cut to its own outline (white background) and placed on a
// 1600x2000 (4:5, the card's shape) white canvas, as large as fits inside
// the same margin box -- 80% of the width, 84% of the height -- centred.
// So a jacket fills the width, a coverall the height, and none looks
// zoomed in or out next to another.
//   node card-fronts.mjs plan.json outdir   (needs the local API on :4000 for photos named by slug)
// plan: [{ slug, idx (1-based photo), half?: 'left'|'right', keep?: [x0,x1] (source px) }]
import { createRequire } from 'node:module';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
const sharp = createRequire('D:/zain-v9/server/package.json')('sharp');
const [planFile, outDir] = process.argv.slice(2);
const plan = JSON.parse(readFileSync(planFile, 'utf8'));
mkdirSync(outDir, { recursive: true });
const W0 = 1600;   // canvas width; an item may ask for a smaller one (a 1200px original is not blown up)
const INK = 246;   // a pixel with any channel below this is garment, not background
const report = [];

for (const item of plan) {
  const W = item.canvas || W0, H = W * 1.25, BOX_W = W * 0.80, BOX_H = H * 0.84;
  const p = item.file ? null : await (await fetch(`http://127.0.0.1:4000/api/products/chill-bloc-${item.slug}`)).json();
  const src = p ? p.images[item.idx - 1] : item.file;
  const file = item.file || `D:/zain-v9/server/data/${src}`;
  const { data, info } = await sharp(file).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width, height } = info;
  const ink = (x, y) => { const o = (y * width + x) * 3; return data[o] < INK || data[o + 1] < INK || data[o + 2] < INK; };

  // columns of garment, to split a back+front pair at the white gap between them
  let x0 = 0, x1 = width - 1;
  if (item.keep) [x0, x1] = item.keep;
  else if (item.half) {
    const col = new Array(width).fill(0);
    for (let x = 0; x < width; x++) for (let y = 0; y < height; y += 2) if (ink(x, y)) col[x]++;
    let best = null, run = null;
    for (let x = Math.floor(width * 0.3); x < Math.ceil(width * 0.7); x++) {
      if (col[x] < 2) { run = run ? { ...run, end: x } : { start: x, end: x }; if (!best || run.end - run.start > best.end - best.start) best = { ...run }; }
      else run = null;
    }
    if (!best) throw new Error(`${item.slug}: no white gap between the two views`);
    const mid = Math.round((best.start + best.end) / 2);
    report.push(`${item.slug}: gap ${best.start}-${best.end} (${best.end - best.start + 1}px), keeping the ${item.half} view`);
    if (item.half === 'left') x1 = mid; else x0 = mid;
  }

  // the garment's own box inside that part (rows/columns with more than a stray pixel)
  let top = height, bottom = -1, left = width, right = -1;
  const rowN = new Array(height).fill(0), colN = new Array(width).fill(0);
  for (let y = 0; y < height; y++) for (let x = x0; x <= x1; x++) if (ink(x, y)) { rowN[y]++; colN[x]++; }
  for (let y = 0; y < height; y++) if (rowN[y] > 2) { top = Math.min(top, y); bottom = y; }
  for (let x = x0; x <= x1; x++) if (colN[x] > 2) { left = Math.min(left, x); right = x; }
  const bw = right - left + 1, bh = bottom - top + 1;
  const scale = Math.min(BOX_W / bw, BOX_H / bh);
  const tw = Math.round(bw * scale), th = Math.round(bh * scale);
  const garment = await sharp(file).removeAlpha().extract({ left, top, width: bw, height: bh })
    .resize(tw, th, { kernel: 'lanczos3' }).toBuffer();
  const out = `${outDir}/${item.slug}.webp`;
  await sharp({ create: { width: W, height: H, channels: 3, background: '#ffffff' } })
    .composite([{ input: garment, left: Math.round((W - tw) / 2), top: Math.round((H - th) / 2) }])
    .webp({ quality: 90, effort: 5, smartSubsample: true }).toFile(out);
  report.push(`${item.slug}: from ${src.split('/').pop()} box ${bw}x${bh} -> ${tw}x${th} (${(tw / W * 100).toFixed(0)}% wide, ${(th / H * 100).toFixed(0)}% high)`);
}
writeFileSync(`${outDir}/report.txt`, report.join('\n'));
console.log(report.join('\n'));
