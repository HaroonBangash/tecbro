/**
 * Swaps the "Shop by category" tile images for the photography in
 * D:\Tecbro\Products\coveralls\ShopbyCategory.
 *
 * Geometry is the whole story here. The tile is 550px tall and its width flexes
 * from ~332px at rest to ~430px when hovered, under `object-fit: cover` -- a
 * ratio swinging from 0.60 to 0.78. Anything stored narrower than 0.78 gets
 * cropped top-and-bottom at the hovered width, which takes the top off a head.
 * So every tile is written at 4:5 (0.80): always slightly wider than the box,
 * so it only ever crops left and right, centred, which is what these
 * compositions were framed for.
 *
 * Filenames carry a hash of their contents, so changing how an image is
 * processed produces a new URL. Browsers, the Next image optimiser and any CDN
 * all cache by URL and a rebuild clears none of them.
 *
 * Usage:
 *   node category-images.mjs           convert and apply
 *   node category-images.mjs --status  show what each category points at
 *   node category-images.mjs --revert  restore the original images
 *
 * Rebuild afterwards: `next start` snapshots public/ at build time.
 */
import { DatabaseSync } from 'node:sqlite';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const here = dirname(fileURLToPath(import.meta.url));
const sharp = createRequire(resolve(here, 'web', 'package.json'))('sharp');

const SOURCE = 'D:\\Tecbro\\Products\\coveralls\\ShopbyCategory';
const OUT_DIR = resolve(here, 'web', 'public', 'img', 'categories');
const BACKUP = resolve(here, 'category-images-backup.json');
const DB_PATH = resolve(here, 'server', 'data', 'tecbro.db');

const PREFIX = 'categories/';
const OUT_W = 1200;
const OUT_H = 1500;              // 4:5 -- never crops vertically at any tile width

/** Source filenames are not slugs, so state the mapping rather than guess. */
const MAP = {
  'coverall': 'coveralls',
  'jacket&parkas': 'jackets-parkas',
  'biboverall': 'bib-overalls',
  'gloves': 'gloves',
  'headwear': 'headwear',
};

const args = new Set(process.argv.slice(2));
const db = new DatabaseSync(DB_PATH);
const isNew = name => String(name).startsWith(PREFIX);

/* ------------------------------------------------------------------ status */

if (args.has('--status')) {
  for (const c of db.prepare('SELECT slug, name, image FROM categories ORDER BY id').all()) {
    console.log(`  ${c.slug.padEnd(18)} ${isNew(c.image) ? 'NEW ' : '    '} ${c.image}`);
  }
  console.log(existsSync(BACKUP) ? `\nBackup present: ${BACKUP}` : '\nNo backup file.');
  process.exit(0);
}

/* ------------------------------------------------------------------ revert */

if (args.has('--revert')) {
  if (!existsSync(BACKUP)) { console.log('Nothing to revert.'); process.exit(0); }
  const saved = JSON.parse(readFileSync(BACKUP, 'utf8'));
  const update = db.prepare('UPDATE categories SET image = ? WHERE id = ?');
  for (const c of saved.categories) {
    update.run(c.image, c.id);
    console.log(`restored ${c.slug} -> ${c.image}`);
  }
  rmSync(BACKUP, { force: true });
  if (existsSync(OUT_DIR)) { rmSync(OUT_DIR, { recursive: true, force: true }); console.log(`removed ${OUT_DIR}`); }
  console.log('\nReverted.');
  process.exit(0);
}

/* ------------------------------------------------------------------- apply */

if (!existsSync(SOURCE)) { console.error(`Source folder not found: ${SOURCE}`); process.exit(1); }

if (existsSync(OUT_DIR)) rmSync(OUT_DIR, { recursive: true, force: true });
mkdirSync(OUT_DIR, { recursive: true });

const backup = existsSync(BACKUP)
  ? JSON.parse(readFileSync(BACKUP, 'utf8'))
  : { takenAt: new Date().toISOString(), categories: [] };
const alreadyBacked = new Set(backup.categories.map(c => c.id));

const files = readdirSync(SOURCE).filter(f => /\.(png|jpe?g|webp)$/i.test(f));
// categories has no updated_at column, unlike products
const update = db.prepare('UPDATE categories SET image = ? WHERE id = ?');
const unmatched = [];
let done = 0;

for (const file of files) {
  const key = file.replace(/\.[^.]+$/, '').toLowerCase().replace(/\s+/g, '');
  const slug = MAP[key];
  if (!slug) { unmatched.push(file); continue; }

  const cat = db.prepare('SELECT id, slug, image FROM categories WHERE slug = ?').get(slug);
  if (!cat) { unmatched.push(`${file} (no category "${slug}")`); continue; }

  if (!alreadyBacked.has(cat.id)) {
    backup.categories.push({ id: cat.id, slug: cat.slug, image: cat.image });
    alreadyBacked.add(cat.id);
  }

  // Centre-crop to 4:5 and resize. `cover` here crops rather than pads, which is
  // right: these were framed with empty space either side of a centred subject.
  const buffer = await sharp(join(SOURCE, file))
    .flatten({ background: '#ffffff' })
    .resize(OUT_W, OUT_H, { fit: 'cover', position: 'centre' })
    .webp({ quality: 84 })
    .toBuffer();

  const hash = createHash('sha1').update(buffer).digest('hex').slice(0, 8);
  const outName = `${slug}-${hash}.webp`;
  writeFileSync(join(OUT_DIR, outName), buffer);

  update.run(PREFIX + outName, cat.id);
  console.log(`${file.padEnd(20)} -> ${slug.padEnd(16)} ${outName}  (was ${cat.image})`);
  done++;
}

writeFileSync(BACKUP, JSON.stringify(backup, null, 2));
console.log(`\n${done} category images written to ${OUT_DIR}`);
console.log(`Originals recorded in ${BACKUP} -- run with --revert to undo.`);
if (unmatched.length) {
  console.log('\nNot matched:');
  unmatched.forEach(f => console.log('  - ' + f));
}
