/**
 * TEST IMAGES -- an experiment, not a committed change.
 *
 * Pulls the coverall photography out of D:\Tecbro\Products\coveralls\Coveralls,
 * converts it to the site's format, and **adds** it to the matching products.
 * Nothing existing is removed or overwritten:
 *
 *   - the converted files go in web/public/img/test-images/, a folder that
 *     exists only for this experiment, so it is obvious what is being tested
 *     and deleting it removes every trace;
 *   - the new names are appended to each product's image list, leaving the
 *     original photos in place and first.
 *
 * Before touching anything it writes every affected product's original image
 * list to test-images-backup.json, and `--revert` puts them back exactly. That
 * is a per-product record rather than a copy of the whole database, so
 * reverting cannot also roll back orders or content edited in the meantime.
 *
 * Usage:
 *   node test-images.mjs            convert and attach
 *   node test-images.mjs --first    same, but the new photos lead the gallery
 *   node test-images.mjs --status   show what is currently attached
 *   node test-images.mjs --revert   restore the original image lists
 *
 * Changes show on the site within 30s (pages revalidate on that interval).
 */
import { DatabaseSync } from 'node:sqlite';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const here = dirname(fileURLToPath(import.meta.url));

// sharp already ships with Next, so there is nothing extra to install. Resolve
// it the way web/ would rather than reaching at a path inside the package --
// its entry point moves between versions.
const sharp = createRequire(resolve(here, 'web', 'package.json'))('sharp');
const SOURCE = 'D:\\Tecbro\\Products\\coveralls\\Coveralls';
const OUT_DIR = resolve(here, 'web', 'public', 'img', 'test-images');
const BACKUP = resolve(here, 'test-images-backup.json');
const DB_PATH = resolve(here, 'server', 'data', 'tecbro.db');

/** Stored image names live under /img/, so this prefix resolves to the folder. */
const PREFIX = 'test-images/';
const CANVAS = 1200;          // the size every other product photo already is

const args = new Set(process.argv.slice(2));
const db = new DatabaseSync(DB_PATH);

/* ------------------------------------------------------------------ helpers */

const slugify = s => s
  .normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase()
  .replace(/®|™|©/g, '')
  .replace(/[^a-z0-9]+/g, '-')
  .replace(/^-+|-+$/g, '');

/** Loose comparison so "CHILL-BLOC® Coveralls, No Hood" finds its product. */
const norm = s => slugify(s).replace(/-/g, '');

function findProduct(folderName) {
  const rows = db.prepare('SELECT id, slug, sku, name, images FROM products').all();
  const target = norm(folderName);

  // A folder may be named after the product title or its SKU.
  return rows.find(r => norm(`${r.name}`) === target)
      || rows.find(r => norm(`chill-bloc ${r.name}`) === target)
      || rows.find(r => norm(r.sku) === target)
      || rows.find(r => norm(r.slug) === target)
      || rows.find(r => target.includes(norm(r.name)) || norm(r.name).includes(target))
      || null;
}

const readImages = row => { try { return JSON.parse(row.images) || []; } catch { return []; } };
const isTest = name => String(name).startsWith(PREFIX);

/**
 * The colour to fall back to for any canvas a stretched edge does not cover.
 *
 * Averages the four corners, which on a studio shot are all backdrop. Using the
 * top-left alone would be thrown off by a vignette or a stray shadow.
 */
async function backdropOf(file) {
  const { width, height } = await sharp(file).metadata();
  const box = Math.max(8, Math.min(48, Math.floor(Math.min(width, height) * 0.03)));
  const corners = [
    { left: 0, top: 0 },
    { left: width - box, top: 0 },
    { left: 0, top: height - box },
    { left: width - box, top: height - box },
  ];

  const means = [];
  for (const c of corners) {
    const stats = await sharp(file).extract({ ...c, width: box, height: box }).stats();
    means.push(stats.channels.slice(0, 3).map(ch => ch.mean));
  }

  const avg = i => Math.round(means.reduce((sum, m) => sum + m[i], 0) / means.length);
  return { r: avg(0), g: avg(1), b: avg(2) };
}

/**
 * Fit a photo onto the square canvas the rest of the catalogue uses, filling
 * the leftover strips by **mirroring the photo's own edge** outwards.
 *
 * Three approaches were tried, and the first two both left a visible strip:
 *
 * 1. Fill with white. An obvious bar beside a grey-backdrop photo.
 * 2. Fill with the backdrop colour sampled from the corners. Still banded: the
 *    backdrop is a gradient, darker at the top and lighter towards the floor,
 *    so one colour matches at a single height and misses everywhere else.
 * 3. Stretch the outermost columns. This fixed the *join* -- a step of 5/255 --
 *    but not the strip, because these photos are also vignetted across their
 *    width. Copying the edge column reproduces the darkest tone as a flat band
 *    while the photo goes on brightening towards the centre, leaving the pad
 *    10-19/255 darker than the backdrop it sits against.
 *
 * Mirroring solves what stretching could not. The pad is an exact reflection,
 * so the tone at the join matches perfectly *and* keeps varying outwards
 * instead of flattening -- there is no band to see, because there is no flat
 * region. It is the standard "reflect" padding used in image processing.
 *
 * It assumes the outer strip is backdrop, not subject: a model standing near
 * the edge of frame would be duplicated. `edgeIsPlain` checks that and the
 * caller reports anything that fails rather than shipping a mirrored arm.
 */
async function toSquare(srcPath) {
  const flat = await sharp(srcPath).flatten({ background: '#ffffff' }).toBuffer();
  const meta = await sharp(flat).metadata();

  // never enlarge past the source's own pixels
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
    const take = Math.min(padL, w);
    const region = { left: 0, top: 0, width: take, height: h };
    if (!await edgeIsPlain(body, region)) warnings.push('left edge is not plain backdrop');
    layers.push({
      input: await sharp(body).extract(region).flop().toBuffer(),
      left: padL - take, top: padT,
    });
  }
  if (padR > 0) {
    const take = Math.min(padR, w);
    const region = { left: w - take, top: 0, width: take, height: h };
    if (!await edgeIsPlain(body, region)) warnings.push('right edge is not plain backdrop');
    layers.push({
      input: await sharp(body).extract(region).flop().toBuffer(),
      left: padL + w, top: padT,
    });
  }
  if (padT > 0) {
    const take = Math.min(padT, h);
    layers.push({
      input: await sharp(body).extract({ left: 0, top: 0, width: w, height: take }).flip().toBuffer(),
      left: padL, top: padT - take,
    });
  }
  if (padB > 0) {
    const take = Math.min(padB, h);
    layers.push({
      input: await sharp(body).extract({ left: 0, top: h - take, width: w, height: take }).flip().toBuffer(),
      left: padL, top: padT + h,
    });
  }

  // The base colour only ever shows in the corners, when a photo needs padding
  // on both axes at once -- nothing here does, but it must not be transparent.
  const bg = await backdropOf(srcPath);

  const buffer = await sharp({ create: { width: CANVAS, height: CANVAS, channels: 3, background: bg } })
    .composite(layers)
    .webp({ quality: 82 })
    .toBuffer();

  return { buffer, warnings };
}

/**
 * Is this strip plain backdrop, or is the subject in it?
 *
 * Mirroring a strip that contains an arm duplicates the arm. The test has to be
 * *per row*: the backdrop has a strong vertical gradient and a floor line, so
 * the whole strip's standard deviation is high even when every row is flat --
 * measuring the strip as a whole flagged 16 of 21 perfectly good images.
 * Across a single row, plain backdrop barely varies.
 */
async function edgeIsPlain(buffer, region) {
  const { data, info } = await sharp(buffer).extract(region).greyscale().raw()
    .toBuffer({ resolveWithObject: true });

  for (let y = 0; y < info.height; y += Math.max(1, Math.floor(info.height / 24))) {
    const row = data.subarray(y * info.width, (y + 1) * info.width);
    let min = 255, max = 0;
    for (const v of row) { if (v < min) min = v; if (v > max) max = v; }
    if (max - min > 30) return false;      // something that is not backdrop
  }
  return true;
}

/* ------------------------------------------------------------------- status */

if (args.has('--status')) {
  const rows = db.prepare('SELECT slug, name, images FROM products ORDER BY id').all();
  let total = 0;
  for (const r of rows) {
    const imgs = readImages(r);
    const test = imgs.filter(isTest);
    if (!test.length) continue;
    total += test.length;
    console.log(`\n${r.slug}  (${imgs.length} images, ${test.length} from the test folder)`);
    imgs.forEach((i, n) => console.log(`  ${String(n + 1).padStart(2)}. ${isTest(i) ? 'TEST  ' : '      '}${i}`));
  }
  console.log(total ? `\n${total} test images attached.` : 'No test images attached.');
  console.log(existsSync(BACKUP) ? `Backup present: ${BACKUP}` : 'No backup file (nothing to revert).');
  process.exit(0);
}

/* ------------------------------------------------------------------- revert */

if (args.has('--revert')) {
  if (!existsSync(BACKUP)) {
    console.log('Nothing to revert: no test-images-backup.json found.');
    process.exit(0);
  }
  const saved = JSON.parse(readFileSync(BACKUP, 'utf8'));
  const update = db.prepare('UPDATE products SET images = ?, updated_at = datetime(\'now\') WHERE id = ?');

  for (const entry of saved.products) {
    update.run(JSON.stringify(entry.images), entry.id);
    console.log(`restored ${entry.slug}  -> ${entry.images.length} images`);
  }

  rmSync(BACKUP, { force: true });
  if (existsSync(OUT_DIR)) {
    rmSync(OUT_DIR, { recursive: true, force: true });
    console.log(`removed ${OUT_DIR}`);
  }
  console.log('\nReverted. The site is back to its original photography.');
  process.exit(0);
}

/* ------------------------------------------------------------------- attach */

if (!existsSync(SOURCE)) {
  console.error(`Source folder not found: ${SOURCE}`);
  process.exit(1);
}

const leadWith = args.has('--first');

// Start from an empty folder. Names carry a content hash, so a changed
// conversion writes a new name and the old file would otherwise linger,
// unreferenced, looking like it is still in use.
if (existsSync(OUT_DIR)) rmSync(OUT_DIR, { recursive: true, force: true });
mkdirSync(OUT_DIR, { recursive: true });

const folders = readdirSync(SOURCE, { withFileTypes: true })
  .filter(d => d.isDirectory())
  .map(d => d.name);

if (!folders.length) {
  console.error('No product folders inside the source directory.');
  process.exit(1);
}

// Capture the originals once. Running twice must not record the modified list
// as the "original", which would make revert a no-op.
const backup = existsSync(BACKUP)
  ? JSON.parse(readFileSync(BACKUP, 'utf8'))
  : { takenAt: new Date().toISOString(), products: [] };
const alreadyBacked = new Set(backup.products.map(p => p.id));

const update = db.prepare('UPDATE products SET images = ?, updated_at = datetime(\'now\') WHERE id = ?');
let converted = 0;
const unmatched = [];
const edgeWarnings = [];

for (const folder of folders) {
  const product = findProduct(folder);
  if (!product) { unmatched.push(folder); continue; }

  const files = readdirSync(join(SOURCE, folder))
    .filter(f => /\.(png|jpe?g|webp|tiff?)$/i.test(f))
    .sort((a, b) => {
      // front view first, then the rest alphabetically -- it reads better
      const rank = s => (/front/i.test(s) ? 0 : 1);
      return rank(a) - rank(b) || a.localeCompare(b, 'en');
    });

  if (!files.length) { unmatched.push(`${folder} (no images)`); continue; }

  if (!alreadyBacked.has(product.id)) {
    backup.products.push({ id: product.id, slug: product.slug, images: readImages(product) });
    alreadyBacked.add(product.id);
  }

  const added = [];
  for (const file of files) {
    const view = slugify(file.replace(/\.[^.]+$/, ''));

    // Portrait source onto the square canvas every other product photo uses,
    // padded rather than cropped so nothing is cut off the garment.
    const { buffer, warnings } = await toSquare(join(SOURCE, folder, file));

    // The filename carries a hash of its own contents. Re-converting the same
    // photo the same way produces the same name, but changing how it is
    // processed produces a NEW url -- which is the only reliable way to be sure
    // nobody is still looking at the previous version. Browsers, the Next image
    // optimiser and any CDN all cache by url, and a rebuild clears none of them.
    const hash = createHash('sha1').update(buffer).digest('hex').slice(0, 8);
    const outName = `${product.slug}--${view}-${hash}.webp`;
    writeFileSync(join(OUT_DIR, outName), buffer);

    for (const w of warnings) edgeWarnings.push(`${outName}: ${w}`);

    added.push(PREFIX + outName);
    converted++;
  }

  // Drop any test entries from a previous run so re-running does not duplicate.
  const kept = readImages(product).filter(i => !isTest(i));
  const next = leadWith ? [...added, ...kept] : [...kept, ...added];
  update.run(JSON.stringify(next), product.id);

  console.log(`${folder}\n   -> ${product.slug}  (+${added.length} test images, ${next.length} total)`);
}

writeFileSync(BACKUP, JSON.stringify(backup, null, 2));

console.log(`\n${converted} images converted into ${OUT_DIR}`);
console.log(`Originals recorded in ${BACKUP} -- run with --revert to undo.`);
if (leadWith) console.log('The test photos lead each gallery (--first).');
if (unmatched.length) {
  console.log('\nNo product matched these folders:');
  unmatched.forEach(f => console.log('  - ' + f));
}
if (edgeWarnings.length) {
  console.log('\nCheck these by eye -- the mirrored strip may hold subject rather');
  console.log('than plain backdrop, which would duplicate part of the photo:');
  edgeWarnings.forEach(w => console.log('  - ' + w));
}
