/**
 * Installs the supplied journal card photographs.
 *
 * Unlike the product frames these replace, these are real studio shots with
 * their own grey backdrop filling the frame -- nothing to cut out, and nothing
 * that wants cutting out. They are all 1145x1374, which is exactly 5:6, so the
 * card's panel is set to 5:6 too and the whole photograph is visible with no
 * crop and no letterboxing.
 *
 * Only the three articles shown on the homepage are touched. The rest keep the
 * transparent cutouts from journal-images.mjs, which is what the journal
 * listing and the article pages are built around.
 *
 * Usage:  node journal-photos.mjs        (MSYS_NO_PATHCONV=1 in Git Bash)
 */
import { existsSync, readdirSync, writeFileSync, rmSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { DatabaseSync } from 'node:sqlite';

const ROOT = 'D:/zain-v9';
const sharp = createRequire(`${ROOT}/web/package.json`)('sharp');
const db = new DatabaseSync(`${ROOT}/server/data/tecbro.db`);

const SRC = process.argv[2] || 'D:/Tecbro/Products/Journal';
const OUT = `${ROOT}/web/public/img/journal`;

/* The card renders about 451px wide on a desktop, so 1000px covers a 2x
   screen with room to spare; next/image resizes from here per `sizes`. */
const W = 1000, H = 1200;   // 5:6, matching the source exactly

/** article slug -> the words that identify its file */
const MAP = [
  { slug: 'what-a-temperature-rating-actually-tells-you', match: f => /^coverall\.(png|jpe?g|webp)$/i.test(f) },
  { slug: 'dressing-for-a-shift-in-cold-storage',         match: f => /^bib\./i.test(f) },
  { slug: 'layering-under-insulated-coveralls',           match: f => /^coverall ?2\./i.test(f) },
];

if (!existsSync(SRC)) { console.log(`No such folder: ${SRC}`); process.exit(1); }
const files = readdirSync(SRC).filter(f => /\.(png|jpe?g|webp)$/i.test(f));
if (!files.length) { console.log(`No images in ${SRC}`); process.exit(1); }

let done = 0;
for (const entry of MAP) {
  const file = files.find(entry.match);
  if (!file) { console.log(`no file matched ${entry.slug}`); continue; }

  const row = db.prepare('SELECT id, image FROM articles WHERE slug = ?').get(entry.slug);
  if (!row) { console.log(`no article ${entry.slug}`); continue; }

  const buf = await sharp(join(SRC, file))
    // the source is already 5:6, so cover crops nothing; it is here so an
    // odd-sized replacement later fills the panel rather than letterboxing
    .resize(W, H, { fit: 'cover', position: 'centre' })
    .webp({ quality: 82 })
    .toBuffer();

  const name = `${entry.slug}-${createHash('sha1').update(buf).digest('hex').slice(0, 8)}.webp`;
  // drop the frame this replaces so the folder does not accumulate
  for (const old of readdirSync(OUT)) {
    if (old.startsWith(`${entry.slug}-`)) rmSync(join(OUT, old));
  }
  writeFileSync(join(OUT, name), buf);
  db.prepare('UPDATE articles SET image = ? WHERE id = ?').run(`journal/${name}`, row.id);

  const m = await sharp(join(SRC, file)).metadata();
  console.log(`${entry.slug.padEnd(46)} ${file.padEnd(16)} ${m.width}x${m.height} -> ${W}x${H}  (${(buf.length / 1024).toFixed(0)} KB)`);
  done++;
}

console.log(`\n${done} of ${MAP.length} replaced`);
console.log('the other articles keep their cutouts -- the journal pages are built around those');
