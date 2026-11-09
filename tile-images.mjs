/**
 * Normalises the Shop-by-category tile artwork so every product reads as if it
 * were shot from the same distance.
 *
 * The source photographs are framed inconsistently -- the balaclava fills 98%
 * of its frame, the gloves 75% -- and `object-fit: contain` preserves that, so
 * the row looked unevenly scaled. Each image is trimmed to its own content,
 * then placed on a common canvas at a fixed proportion, which removes the
 * framing difference entirely.
 *
 * Scaling is by the LONGEST side, so a tall coverall and a wide pair of gloves
 * occupy the same visual envelope rather than the same width.
 *
 * Writes to img/tiles/ and never touches img/products/ -- those are the
 * originals the product pages use.
 *
 * Usage:  node tile-images.mjs        (MSYS_NO_PATHCONV=1 in Git Bash)
 */
import { existsSync, mkdirSync, writeFileSync, readdirSync, rmSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { DatabaseSync } from 'node:sqlite';

const ROOT = 'D:/zain-v9';
const sharp = createRequire(`${ROOT}/web/package.json`)('sharp');
const db = new DatabaseSync(`${ROOT}/server/data/tecbro.db`);

const SRC = `${ROOT}/web/public/img/products`;
const OUT = `${ROOT}/web/public/img/tiles`;

const CANVAS = 900;
const FILL = 0.76;          // longest side of the product, as a share of canvas
const CENTRE_Y = 0.47;      // a little above centre, leaving room under the label

/** slug -> source frame: a name in img/products/, or a path under the project
    (the newest products' front views, uploaded through the admin) */
const TILES = {
  'coveralls': 'server/data/uploads/chill-bloc-reflective-coveralls-front-6e17f261.webp',
  'jackets-parkas': 'server/data/uploads/chill-bloc-hivis-lime-jacket-front-deadf087.webp',
  'bib-overalls': 'server/data/uploads/chill-bloc-hivis-bib-overalls-front-c93ac858.webp',
  'gloves': 'chill-bloc-coldshield-gloves-1',
  'headwear': 'chill-bloc-fleece-balaclava-3',
};

if (existsSync(OUT)) rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

const manifest = {};

for (const [slug, base] of Object.entries(TILES)) {
  const src = base.includes('/') ? join(ROOT, base) : join(SRC, `${base}.webp`);
  if (!existsSync(src)) { console.log('missing', base); continue; }

  // Trim the white surround. `trim` needs a tolerance: these are JPEG-ish
  // photographs, so the "white" background is never exactly 255.
  const trimmed = await sharp(src)
    .flatten({ background: '#ffffff' })
    .trim({ background: '#ffffff', threshold: 18 })
    .toBuffer();
  const t = await sharp(trimmed).metadata();

  const target = Math.round(CANVAS * FILL);
  const scale = target / Math.max(t.width, t.height);
  const w = Math.max(1, Math.round(t.width * scale));
  const h = Math.max(1, Math.round(t.height * scale));
  const resized = await sharp(trimmed).resize(w, h).toBuffer();

  const left = Math.round((CANVAS - w) / 2);
  const top = Math.max(0, Math.min(CANVAS - h, Math.round(CANVAS * CENTRE_Y - h / 2)));

  const buf = await sharp({
    create: { width: CANVAS, height: CANVAS, channels: 3, background: '#ffffff' },
  })
    .composite([{ input: resized, left, top }])
    .webp({ quality: 88 })
    .toBuffer();

  const name = `${slug}-${createHash('sha1').update(buf).digest('hex').slice(0, 8)}.webp`;
  writeFileSync(join(OUT, name), buf);
  manifest[slug] = `tiles/${name}`;

  console.log(`${slug.padEnd(16)} ${base}`);
  console.log(`${' '.repeat(16)} content ${t.width}x${t.height}  ->  ${w}x${h} on ${CANVAS}px canvas`);
}

/* point the content block at the normalised set */
const block = db.prepare("SELECT value FROM content WHERE key = 'home.shopByCategory'").get();
if (block) {
  const data = JSON.parse(block.value);
  for (const item of data.items) if (manifest[item.slug]) item.image = manifest[item.slug];
  db.prepare("UPDATE content SET value = ? WHERE key = 'home.shopByCategory'")
    .run(JSON.stringify(data));
  console.log('\nhome.shopByCategory now points at the normalised tiles:');
  data.items.forEach(i => console.log(`  ${i.slug.padEnd(16)} ${i.image}`));
}
