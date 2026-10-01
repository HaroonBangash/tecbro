/**
 * Installs the Shop by Job tile artwork.
 *
 * The four frames were generated in Canva and have to be downloaded from there
 * at full size -- the API only hands back a 149px thumbnail, which is nowhere
 * near enough for a tile that renders around 700x930 on a retina laptop.
 *
 *   https://www.canva.com/M/MAHWwV2Wtu0   cold storage & freezers
 *   https://www.canva.com/M/MAHWwo7v0Mw   construction & job sites
 *   https://www.canva.com/M/MAHWwsCTxWk   logistics & distribution
 *   https://www.canva.com/M/MAHWwly0RkE   outdoor work
 *
 * Save all four into one folder, named so the job is in the filename --
 * "cold", "construction", "logistics", "outdoor" is enough -- then:
 *
 *   node job-images.mjs "D:/Tecbro/Products/jobs"
 *
 * It crops each to 3:4 from the centre, resizes to 900x1200, writes WebP into
 * web/public/img/jobs/ under a content-hashed name, and repoints the
 * home.shopByJob content block. Content hashing matters here because
 * next/image caches optimised variants by URL: reusing a filename would keep
 * serving the old picture until the cache is cleared by hand.
 *
 * Run with MSYS_NO_PATHCONV=1 in Git Bash.
 */
import { existsSync, mkdirSync, readdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, extname } from 'node:path';
import { createRequire } from 'node:module';
import { DatabaseSync } from 'node:sqlite';

const ROOT = 'D:/zain-v9';
const sharp = createRequire(`${ROOT}/web/package.json`)('sharp');
const OUT = `${ROOT}/web/public/img/jobs`;

const W = 900, H = 1200;

/** job slug -> the words that identify its file in the source folder */
const JOBS = [
  { slug: 'cold-storage', match: ['cold', 'freezer', 'storage'] },
  { slug: 'construction', match: ['construction', 'site', 'build'] },
  { slug: 'logistics',    match: ['logistic', 'dock', 'distribution', 'warehouse'] },
  { slug: 'outdoor',      match: ['outdoor', 'snow', 'utility', 'field'] },
];

const src = process.argv[2];
if (!src || !existsSync(src)) {
  console.log('Usage: node job-images.mjs "<folder with the four downloaded frames>"');
  console.log('\nSee the header of this file for the four Canva links.');
  process.exit(1);
}

const files = readdirSync(src).filter(f => /\.(jpe?g|png|webp)$/i.test(f));
if (!files.length) { console.log(`No images in ${src}`); process.exit(1); }

mkdirSync(OUT, { recursive: true });
const manifest = {};
const unmatched = [];

for (const job of JOBS) {
  const file = files.find(f => job.match.some(m => f.toLowerCase().includes(m)));
  if (!file) { unmatched.push(job.slug); continue; }

  const buf = await sharp(join(src, file))
    // cover, from the centre: these are scenes, and the worker is composed
    // centrally in all four
    .resize(W, H, { fit: 'cover', position: 'centre' })
    .webp({ quality: 82 })
    .toBuffer();

  const name = `job-${job.slug}-${createHash('sha1').update(buf).digest('hex').slice(0, 8)}.webp`;
  // drop any earlier build of this job so the folder does not accumulate
  for (const old of readdirSync(OUT)) if (old.startsWith(`job-${job.slug}-`)) rmSync(join(OUT, old));
  writeFileSync(join(OUT, name), buf);
  manifest[job.slug] = `jobs/${name}`;
  console.log(`${job.slug.padEnd(14)} ${file}  ->  ${name}  (${(buf.length / 1024).toFixed(0)} KB)`);
}

if (unmatched.length) {
  console.log(`\nNo file matched: ${unmatched.join(', ')}`);
  console.log('Rename the downloads so the job is in the filename, or edit JOBS in this file.');
}

if (!Object.keys(manifest).length) process.exit(1);

const db = new DatabaseSync(`${ROOT}/server/data/tecbro.db`);
const row = db.prepare("SELECT value FROM content WHERE key = 'home.shopByJob'").get();
if (row) {
  const data = JSON.parse(row.value);
  for (const item of data.items) if (manifest[item.slug]) item.image = manifest[item.slug];
  db.prepare("UPDATE content SET value = ?, updated_at = datetime('now') WHERE key = 'home.shopByJob'")
    .run(JSON.stringify(data));
  console.log('\nhome.shopByJob now points at:');
  data.items.forEach(i => console.log(`  ${i.slug.padEnd(14)} ${i.image}`));
}

/* keep the seed in step, so a reseed does not undo this */
const seedPath = `${ROOT}/server/src/seed-content.js`;
let seed = readFileSync(seedPath, 'utf8');
let changed = 0;
for (const [slug, path] of Object.entries(manifest)) {
  const re = new RegExp(`("slug": "${slug}"[\\s\\S]{0,400}?"image": ")[^"]+(")`, 'm');
  if (re.test(seed)) { seed = seed.replace(re, `$1${path}$2`); changed++; }
}
if (changed) { writeFileSync(seedPath, seed); console.log(`\nseed-content.js updated (${changed} of 4)`); }
else console.log('\nseed-content.js not updated -- check the image paths there by hand');

console.log('\nNow rebuild: cd web && npm run build');
