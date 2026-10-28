/**
 * Gives a product a 360° view from a folder of numbered frames.
 *
 *   node scripts/add-360.mjs <product-slug> <folder of frames> [--color Lime]
 *
 * e.g.
 *   node scripts/add-360.mjs chill-blochivis-coveralls "D:/Tecbro/Products/3D-image products/coverall_360_24_frames_HI_VIS_green" --color Lime
 *
 * Each frame (PNG, JPEG or WebP) is written to web/public/img/360/<slug>/ as
 * WebP under its own name -- frame-00.png becomes frame-00.webp -- at its own
 * size: no resizing, cropping or reordering. The frames play in file-name
 * order; to change the order or leave frames out, edit the spin.json written
 * next to them (see server/src/spin.js). Then commit and deploy.
 */
import sharp from 'sharp';
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const [slug, from, ...rest] = process.argv.slice(2);
if (!slug || !from || !/^[a-z0-9-]+$/i.test(slug)) {
  console.error('usage: node scripts/add-360.mjs <product-slug> <folder of frames> [--color <colour>]');
  process.exit(1);
}
const at = rest.indexOf('--color');
const color = at >= 0 ? rest[at + 1] || null : null;

const here = dirname(fileURLToPath(import.meta.url));
const out = resolve(here, '..', '..', 'web', 'public', 'img', '360', slug);
const byNumber = new Intl.Collator('en', { numeric: true }).compare;
const frames = readdirSync(from).filter(f => /\.(png|jpe?g|webp)$/i.test(f)).sort(byNumber);
if (frames.length < 2) { console.error(`only ${frames.length} frame(s) in ${from}`); process.exit(1); }

rmSync(out, { recursive: true, force: true });       // replacing a set: no stale frames left behind
mkdirSync(out, { recursive: true });
let size;
for (const f of frames) {
  const img = sharp(resolve(from, f));
  const { width, height } = await img.metadata();
  if (size && (width !== size[0] || height !== size[1])) console.warn(`  note: ${f} is ${width}x${height}, the first frame is ${size[0]}x${size[1]}`);
  size ||= [width, height];
  await img.webp({ quality: 90, effort: 6 }).toFile(resolve(out, `${basename(f, extname(f))}.webp`));
}
writeFileSync(resolve(out, 'spin.json'), JSON.stringify({ color, order: null }, null, 2) + '\n');
console.log(`${frames.length} frames (${size.join('x')}) -> ${out}`);
