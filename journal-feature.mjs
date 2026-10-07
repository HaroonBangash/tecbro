/**
 * The photographs for the homepage's Tips and inspiration panel.
 *
 * Supplied in D:\Tecbro\Products\Journal: "journal main" is the poster (the
 * wide tile), the other three sit under it in equal tiles. Each is resized for
 * its tile, converted to WebP, and set on its `home.journal.featured` entry --
 * which also says which article the picture opens and where its subject sits
 * (`focus`, an object-position), so the crop keeps the person in frame.
 *
 * The articles keep their own images; these are the panel's.
 *
 * Usage:  node journal-feature.mjs
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { DatabaseSync } from 'node:sqlite';

const ROOT = 'D:/zain-v9';
const SRC = 'D:/Tecbro/Products/Journal';
const sharp = createRequire(`${ROOT}/web/package.json`)('sharp');
const db = new DatabaseSync(`${ROOT}/server/data/tecbro.db`);
const OUT = `${ROOT}/web/public/img/journal/feature`;
mkdirSync(OUT, { recursive: true });

/* poster first, then the row; which article each picture opens is by what
   it shows */
const PHOTOS = [
  { file: 'journal main.png', width: 1800, slug: 'high-visibility-in-low-light-and-cold', label: 'Hi-vis in low light', focus: '63% 40%' },
  { file: 'jounal coverall.png', width: 1000, slug: 'layering-under-insulated-coveralls', focus: '52% 35%' },
  { file: 'tecbro gloves.png', width: 1000, slug: 'choosing-gloves-you-can-still-work-in', focus: '55% 45%' },
  { file: 'warehouse.jpg.jpeg', width: 1000, slug: 'sizing-a-crew-from-one-order', focus: '62% 40%' },
];

const exists = db.prepare('SELECT 1 FROM articles WHERE slug = ? AND published = 1');
const featured = [];
for (const p of PHOTOS) {
  if (!exists.get(p.slug)) throw new Error(`no published article ${p.slug}`);
  const out = await sharp(`${SRC}/${p.file}`)
    .resize({ width: p.width, withoutEnlargement: true })
    .webp({ quality: 82 })
    .toBuffer();
  const m = await sharp(out).metadata();
  const base = p.slug.split('-').slice(0, 3).join('-');
  const file = `${base}-${createHash('sha1').update(out).digest('hex').slice(0, 8)}.webp`;
  writeFileSync(`${OUT}/${file}`, out);
  const entry = { slug: p.slug, image: `journal/feature/${file}`, focus: p.focus };
  if (p.label) entry.label = p.label;
  featured.push(entry);
  console.log(`${p.file.padEnd(22)} -> ${file}  ${m.width}x${m.height}  ${(out.length / 1024).toFixed(0)} KB`);
}

const journal = JSON.parse(db.prepare("SELECT value FROM content WHERE key='home.journal'").get().value);
journal.featured = featured;
db.prepare("UPDATE content SET value = ?, updated_at = datetime('now') WHERE key = 'home.journal'")
  .run(JSON.stringify(journal));
console.log('\nhome.journal featured updated');
console.log(JSON.stringify(featured, null, 2));
