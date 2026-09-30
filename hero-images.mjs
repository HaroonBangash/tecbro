/**
 * Prepares the hero campaign artwork from D:\Tecbro\Products\Posters.
 *
 * Two renditions per campaign, because a hero is the one place where shrinking
 * the desktop image genuinely does not work: at 390px a 16:9 crop of a wide
 * scene leaves the subject a few pixels tall, or crops their head off.
 *
 *   desktop  1920 wide, 16:9, the source framing
 *   mobile    900x1200 (3:4), cropped around that image's own subject
 *
 * The focal point is stated per image rather than guessed, because every one of
 * these has its subject somewhere different -- the warehouse worker is hard
 * right, the turbine engineer hard left. A centre crop would behead half of them.
 *
 * Filenames carry a content hash: browsers, the Next image optimiser and any
 * CDN all cache by URL, and a rebuild clears none of them.
 *
 * Usage:
 *   node hero-images.mjs           convert
 *   node hero-images.mjs --status  list what is present
 */
import { existsSync, mkdirSync, readdirSync, writeFileSync, rmSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const here = dirname(fileURLToPath(import.meta.url));
const sharp = createRequire(resolve(here, 'web', 'package.json'))('sharp');

const SOURCE = 'D:\\Tecbro\\Products\\Posters';
const OUT_DIR = resolve(here, 'web', 'public', 'img', 'hero');

const DESKTOP = { w: 1920, h: 1080 };
const MOBILE = { w: 900, h: 1200 };

/**
 * Where the subject of each poster sits, as a fraction across the frame.
 * Used as the crop centre for the mobile rendition.
 */
const FOCUS = {
  '1': { x: 0.62, label: 'the group, right of centre' },
  '2': { x: 0.68, label: 'worker with the cart, right' },
  '3': { x: 0.26, label: 'engineer in the hard hat, left' },
  '4': { x: 0.62, label: 'worker at the wheel, centre-right' },
  '5': { x: 0.38, label: 'gloves on the axe, left of centre' },
};

if (process.argv.includes('--status')) {
  if (!existsSync(OUT_DIR)) { console.log('No hero images built yet.'); process.exit(0); }
  for (const f of readdirSync(OUT_DIR)) console.log('  ' + f);
  process.exit(0);
}

if (!existsSync(SOURCE)) { console.error(`Source folder not found: ${SOURCE}`); process.exit(1); }
if (existsSync(OUT_DIR)) rmSync(OUT_DIR, { recursive: true, force: true });
mkdirSync(OUT_DIR, { recursive: true });

const files = readdirSync(SOURCE).filter(f => /\.(png|jpe?g|webp)$/i.test(f)).sort();
const manifest = {};

for (const file of files) {
  const key = file.replace(/\.[^.]+$/, '');
  const focus = FOCUS[key] || { x: 0.5, label: 'centre (no focal point stated)' };
  const src = join(SOURCE, file);
  const meta = await sharp(src).metadata();

  /* ---- desktop: the source framing, just resized ---- */
  const deskBuf = await sharp(src)
    .resize(DESKTOP.w, DESKTOP.h, { fit: 'cover', position: 'centre' })
    .webp({ quality: 82 })
    .toBuffer();
  const deskName = `hero-${key}-d-${createHash('sha1').update(deskBuf).digest('hex').slice(0, 8)}.webp`;
  writeFileSync(join(OUT_DIR, deskName), deskBuf);

  /* ---- mobile: tall crop centred on this image's own subject ---- */
  const cropW = Math.round(meta.height * (MOBILE.w / MOBILE.h));   // widest 3:4 box that fits
  const centre = Math.round(meta.width * focus.x);
  const left = Math.max(0, Math.min(meta.width - cropW, centre - Math.round(cropW / 2)));

  const mobBuf = await sharp(src)
    .extract({ left, top: 0, width: cropW, height: meta.height })
    .resize(MOBILE.w, MOBILE.h, { fit: 'cover', position: 'centre' })
    .webp({ quality: 82 })
    .toBuffer();
  const mobName = `hero-${key}-m-${createHash('sha1').update(mobBuf).digest('hex').slice(0, 8)}.webp`;
  writeFileSync(join(OUT_DIR, mobName), mobName && mobBuf);

  manifest[key] = { desktop: `hero/${deskName}`, mobile: `hero/${mobName}` };
  console.log(`${file}  ->  ${deskName}`);
  console.log(`${' '.repeat(file.length)}      ${mobName}   crop around ${focus.label}`);
}

writeFileSync(join(OUT_DIR, 'manifest.json'), JSON.stringify(manifest, null, 2));
console.log(`\n${files.length} campaigns x 2 renditions written to ${OUT_DIR}`);
console.log('manifest.json lists the paths for seeding the hero content block.');
