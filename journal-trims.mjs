/**
 * Trimmed copies of the journal photographs the homepage panel features.
 *
 * The journal's pictures are product shots with wide white margins, which is
 * right for an article header and wrong for the panel's tiles: there the
 * margin and the tile become one, and the garment shrinks to the middle of it.
 * So each featured article gets a copy with the white margin cut away -- the
 * same photograph, cropped to the garment, nothing else changed -- and the
 * panel's `featured` entry points at it. The article keeps its own image.
 *
 * Usage:  node journal-trims.mjs
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { DatabaseSync } from 'node:sqlite';

const ROOT = 'D:/zain-v9';
const sharp = createRequire(`${ROOT}/web/package.json`)('sharp');
const db = new DatabaseSync(`${ROOT}/server/data/tecbro.db`);
const OUT = `${ROOT}/web/public/img/journal/trim`;
mkdirSync(OUT, { recursive: true });

const journal = JSON.parse(db.prepare("SELECT value FROM content WHERE key='home.journal'").get().value);
const article = db.prepare('SELECT image FROM articles WHERE slug = ?');

for (const f of journal.featured || []) {
  const row = article.get(f.slug);
  if (!row?.image) { console.log(`skip ${f.slug}: no article image`); continue; }
  const src = `${ROOT}/web/public/img/${row.image}`;
  const flat = await sharp(src).flatten({ background: '#ffffff' }).toBuffer();
  const trimmed = await sharp(flat).trim({ background: '#ffffff', threshold: 18 }).toBuffer();
  const m = await sharp(trimmed).metadata();
  const out = await sharp(trimmed).webp({ quality: 86 }).toBuffer();
  const file = `${f.slug}-${createHash('sha1').update(out).digest('hex').slice(0, 8)}.webp`;
  writeFileSync(`${OUT}/${file}`, out);
  f.image = `journal/trim/${file}`;
  console.log(`${f.slug.padEnd(44)} -> ${m.width}x${m.height}`);
}

db.prepare("UPDATE content SET value = ?, updated_at = datetime('now') WHERE key = 'home.journal'")
  .run(JSON.stringify(journal));
console.log('\nhome.journal featured images updated');
