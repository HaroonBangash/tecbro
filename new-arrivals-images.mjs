/**
 * Puts the photography in "D:\Tecbro\Products\New Arrivals" at the front of
 * each matching product's image list.
 *
 * Read this before running it: the New Arrivals carousel has no images of its
 * own. It renders product cards, and a card shows the product's **lead image**.
 * So changing what appears in New Arrivals changes that product's lead photo
 * everywhere else too -- shop grid, category pages, the product page, related
 * carousels and cart thumbnails. That is almost certainly what you want, but it
 * is not a homepage-only edit.
 *
 * The new photo is PREPENDED rather than swapped in, so nothing is lost. The
 * previous lead image becomes second, which is what a card cross-fades to on
 * hover -- so hovering a card now goes from the new scene shot to the old
 * studio shot. Worth a look before you decide you like it.
 *
 * Cards are square with `object-fit: contain`, and these sources are portrait,
 * so each is padded out to square by mirroring its own edge. A plain fill can't
 * work: the studio backdrop is a gradient, so any single colour bands. See the
 * long note in test-images.mjs for the three approaches that were tried.
 *
 * Usage:
 *   node new-arrivals-images.mjs           convert and apply
 *   node new-arrivals-images.mjs --status  show which products carry one
 *   node new-arrivals-images.mjs --revert  restore the original image lists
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

const SOURCE = 'D:\\Tecbro\\Products\\New Arrivals';
const OUT_DIR = resolve(here, 'web', 'public', 'img', 'new-arrivals');
const BACKUP = resolve(here, 'new-arrivals-backup.json');
const DB_PATH = resolve(here, 'server', 'data', 'tecbro.db');

const PREFIX = 'new-arrivals/';
const CANVAS = 1200;                 // the size every other product photo is

const args = new Set(process.argv.slice(2));
const db = new DatabaseSync(DB_PATH);

const slugify = s => s
  .normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase().replace(/®|™|©/g, '')
  .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
const norm = s => slugify(s).replace(/-/g, '');

const readImages = row => { try { return JSON.parse(row.images) || []; } catch { return []; } };
const isNew = name => String(name).startsWith(PREFIX);

function findProduct(fileBase) {
  // `title` is derived (line + name), not a column
  const rows = db.prepare('SELECT id, slug, sku, line, name, images FROM products').all()
    .map(r => ({ ...r, title: `${r.line} ${r.name}`.trim() }));
  const target = norm(fileBase);
  return rows.find(r => norm(r.title) === target)
      || rows.find(r => norm(r.name) === target)
      || rows.find(r => norm(r.slug) === target)
      || rows.find(r => norm(r.sku) === target)
      || rows.find(r => target.includes(norm(r.name)) && norm(r.name).length > 6)
      || null;
}

/* ------------------------------------------------------------------ status */

if (args.has('--status')) {
  for (const p of db.prepare('SELECT slug, images FROM products ORDER BY id').all()) {
    const imgs = readImages(p);
    const lead = imgs[0] || '(none)';
    if (isNew(lead)) console.log(`  ${p.slug.padEnd(34)} NEW  ${lead}`);
  }
  console.log(existsSync(BACKUP) ? `\nBackup present: ${BACKUP}` : '\nNo backup file.');
  process.exit(0);
}

/* ------------------------------------------------------------------ revert */

if (args.has('--revert')) {
  if (!existsSync(BACKUP)) { console.log('Nothing to revert.'); process.exit(0); }
  const saved = JSON.parse(readFileSync(BACKUP, 'utf8'));
  const update = db.prepare('UPDATE products SET images = ?, updated_at = datetime(\'now\') WHERE id = ?');
  for (const p of saved.products) {
    update.run(JSON.stringify(p.images), p.id);
    console.log(`restored ${p.slug} -> ${p.images.length} images`);
  }
  rmSync(BACKUP, { force: true });
  if (existsSync(OUT_DIR)) { rmSync(OUT_DIR, { recursive: true, force: true }); console.log(`removed ${OUT_DIR}`); }
  console.log('\nReverted.');
  process.exit(0);
}

/* --------------------------------------------------------------- squaring */

/** Plain backdrop, or is the subject in the strip we are about to mirror? */
async function edgeIsPlain(buffer, region) {
  const { data, info } = await sharp(buffer).extract(region).greyscale().raw()
    .toBuffer({ resolveWithObject: true });
  for (let y = 0; y < info.height; y += Math.max(1, Math.floor(info.height / 24))) {
    const row = data.subarray(y * info.width, (y + 1) * info.width);
    let min = 255, max = 0;
    for (const v of row) { if (v < min) min = v; if (v > max) max = v; }
    if (max - min > 30) return false;
  }
  return true;
}

/**
 * Build one side's pad strip, exactly `padWidth` x `h`.
 *
 * Mirroring the full pad width is ideal, but only when that much of the frame
 * edge is genuinely empty backdrop. Where a model stands close to the edge, a
 * deep mirror duplicates a recognisable boot or hand out into the pad -- which
 * is exactly what a viewer notices.
 *
 * So: find the deepest strip from this edge that is still plain, mirror that,
 * and fill whatever is left by stretching its outermost column. That column is
 * plain by construction, and stretching a column reproduces the backdrop's
 * vertical gradient row for row, so nothing bands. A light blur on top hides
 * any residual repetition.
 */
async function sidePad(body, w, h, side, padWidth) {
  const regionAt = t => side === 'left'
    ? { left: 0, top: 0, width: t, height: h }
    : { left: w - t, top: 0, width: t, height: h };

  let take = Math.min(padWidth, w);
  let shrunk = 0;
  while (take > 12 && !(await edgeIsPlain(body, regionAt(take)))) {
    take = Math.floor(take * 0.7);
    shrunk = take;
  }

  const mirrored = await sharp(body).extract(regionAt(take)).flop().png().toBuffer();
  const blur = Math.max(3, padWidth / 40);

  if (take >= padWidth) {
    return { buffer: await sharp(mirrored).blur(blur).png().toBuffer(), shrunk: 0 };
  }

  // Not enough clean backdrop to mirror: stretch the mirror's outermost column
  // across the remainder. For a left pad that column sits at its left edge; for
  // a right pad, at its right edge.
  const gap = padWidth - take;
  const edgeCol = side === 'left'
    ? { left: 0, top: 0, width: 2, height: h }
    : { left: take - 2, top: 0, width: 2, height: h };
  const stretched = await sharp(mirrored).extract(edgeCol)
    .resize(gap, h, { fit: 'fill' }).png().toBuffer();

  const parts = side === 'left'
    ? [{ input: stretched, left: 0, top: 0 }, { input: mirrored, left: gap, top: 0 }]
    : [{ input: mirrored, left: 0, top: 0 }, { input: stretched, left: take, top: 0 }];

  // A `create` source has no inherited format, so state one before toBuffer()
  const composed = await sharp({ create: { width: padWidth, height: h, channels: 3, background: '#ffffff' } })
    .composite(parts).png().toBuffer();

  return { buffer: await sharp(composed).blur(blur).png().toBuffer(), shrunk };
}

async function toSquare(srcPath) {
  const flat = await sharp(srcPath).flatten({ background: '#ffffff' }).toBuffer();
  const meta = await sharp(flat).metadata();
  const scale = Math.min(1, CANVAS / Math.max(meta.width, meta.height));
  const w = Math.round(meta.width * scale);
  const h = Math.round(meta.height * scale);
  const body = await sharp(flat).resize(w, h).toBuffer();

  const padL = Math.floor((CANVAS - w) / 2);
  const padR = CANVAS - w - padL;
  const padT = Math.floor((CANVAS - h) / 2);
  const padB = CANVAS - h - padT;

  const layers = [{ input: body, left: padL, top: padT }];
  const warnings = [];

  if (padL > 0) {
    const { buffer, shrunk } = await sidePad(body, w, h, 'left', padL);
    if (shrunk) warnings.push(`left mirror reduced to ${shrunk}px -- subject was near the frame edge`);
    layers.push({ input: buffer, left: 0, top: padT });
  }
  if (padR > 0) {
    const { buffer, shrunk } = await sidePad(body, w, h, 'right', padR);
    if (shrunk) warnings.push(`right mirror reduced to ${shrunk}px -- subject was near the frame edge`);
    layers.push({ input: buffer, left: padL + w, top: padT });
  }
  if (padT > 0) {
    const take = Math.min(padT, h);
    layers.push({ input: await sharp(body).extract({ left: 0, top: 0, width: w, height: take }).flip().toBuffer(),
                  left: padL, top: padT - take });
  }
  if (padB > 0) {
    const take = Math.min(padB, h);
    layers.push({ input: await sharp(body).extract({ left: 0, top: h - take, width: w, height: take }).flip().toBuffer(),
                  left: padL, top: padT + h });
  }

  const buffer = await sharp({ create: { width: CANVAS, height: CANVAS, channels: 3, background: '#ffffff' } })
    .composite(layers).webp({ quality: 84 }).toBuffer();

  return { buffer, warnings };
}

/* ------------------------------------------------------------------- apply */

if (!existsSync(SOURCE)) { console.error(`Source folder not found: ${SOURCE}`); process.exit(1); }

if (existsSync(OUT_DIR)) rmSync(OUT_DIR, { recursive: true, force: true });
mkdirSync(OUT_DIR, { recursive: true });

const backup = existsSync(BACKUP)
  ? JSON.parse(readFileSync(BACKUP, 'utf8'))
  : { takenAt: new Date().toISOString(), products: [] };
const alreadyBacked = new Set(backup.products.map(p => p.id));

const update = db.prepare('UPDATE products SET images = ?, updated_at = datetime(\'now\') WHERE id = ?');
const files = readdirSync(SOURCE).filter(f => /\.(png|jpe?g|webp)$/i.test(f));
const unmatched = [], edgeWarnings = [];
let done = 0;

for (const file of files) {
  const base = file.replace(/\.[^.]+$/, '');
  const product = findProduct(base);
  if (!product) { unmatched.push(file); continue; }

  if (!alreadyBacked.has(product.id)) {
    backup.products.push({ id: product.id, slug: product.slug, images: readImages(product) });
    alreadyBacked.add(product.id);
  }

  const { buffer, warnings } = await toSquare(join(SOURCE, file));
  const hash = createHash('sha1').update(buffer).digest('hex').slice(0, 8);
  const outName = `${product.slug}-${hash}.webp`;
  writeFileSync(join(OUT_DIR, outName), buffer);
  for (const w of warnings) edgeWarnings.push(`${outName}: ${w}`);

  // Drop any previous run's entry so re-running cannot stack duplicates.
  const kept = readImages(product).filter(i => !isNew(i));
  const next = [PREFIX + outName, ...kept];
  update.run(JSON.stringify(next), product.id);

  console.log(`${file.padEnd(38)} -> ${product.slug.padEnd(34)} lead now ${outName}`);
  done++;
}

writeFileSync(BACKUP, JSON.stringify(backup, null, 2));
console.log(`\n${done} lead images written to ${OUT_DIR}`);
console.log(`Originals recorded in ${BACKUP} -- run with --revert to undo.`);
if (unmatched.length) {
  console.log('\nNo product matched:');
  unmatched.forEach(f => console.log('  - ' + f));
}
if (edgeWarnings.length) {
  console.log('\nCheck by eye -- the mirrored strip may hold subject, not backdrop:');
  edgeWarnings.forEach(w => console.log('  - ' + w));
}
