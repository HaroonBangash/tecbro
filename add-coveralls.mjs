/**
 * One-off, November 2026: two new coveralls, everything but name and photos
 * copied from "Coveralls with Hood" (TB-01) in the same database -- tagline,
 * description, features, specs, rating, warmth, jobs, sizes, colours and
 * every variant's price and stock -- so the size chart, custom size and the
 * rest follow as they do for TB-01.
 *
 *   TB-18  CHILL-BLOC® Fur Collar Coveralls   /product/chill-bloc-fur-collar-coveralls
 *   TB-19  CHILL-BLOC® Reflective Coveralls   /product/chill-bloc-reflective-coveralls
 *
 * They go in the shop order straight after the last coverall; everything
 * after moves down two places. The photos are already in the uploads folder
 * (made web-sized as photo-upload.js does); their names are in the manifest.
 *
 * Safe to run twice: a product whose slug exists is left alone.
 *
 *   node add-coveralls.mjs <path to tecbro.db> <path to manifest.json>
 */
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';

const [file, manifestFile] = process.argv.slice(2);
if (!file || !manifestFile) { console.error('usage: node add-coveralls.mjs <tecbro.db> <manifest.json>'); process.exit(1); }
const db = new DatabaseSync(file);
const manifest = JSON.parse(readFileSync(manifestFile, 'utf8'));

const NEW = [
  { slug: 'chill-bloc-fur-collar-coveralls', sku: 'TB-18', name: 'Fur Collar Coveralls' },
  { slug: 'chill-bloc-reflective-coveralls', sku: 'TB-19', name: 'Reflective Coveralls' },
];
const COPY = ['line', 'category_id', 'tagline', 'description', 'features', 'specs', 'sizes', 'colors', 'jobs', 'rating', 'warmth'];

db.exec('BEGIN');
try {
  const t = db.prepare(`SELECT * FROM products WHERE slug = 'chill-bloc-coveralls-with-hood'`).get();
  if (!t) throw new Error('Coveralls with Hood not found');
  const variants = db.prepare('SELECT size, color, price, in_stock FROM variants WHERE product_id = ?').all(t.id);

  for (const p of NEW) {
    if (db.prepare('SELECT 1 FROM products WHERE slug = ? OR sku = ?').get(p.slug, p.sku)) {
      console.log(`${p.sku} ${p.slug}: already there, left alone`);
      continue;
    }
    const images = manifest[p.slug];
    if (!images?.length) throw new Error(`no photos for ${p.slug} in the manifest`);

    // straight after the last coverall
    const after = db.prepare('SELECT MAX(position) AS m FROM products WHERE category_id = ?').get(t.category_id).m;
    db.prepare('UPDATE products SET position = position + 1 WHERE position > ?').run(after);

    const cols = { slug: p.slug, sku: p.sku, name: p.name, images: JSON.stringify(images), position: after + 1,
                   badge: '', featured: 0, published: 1 };
    for (const k of COPY) cols[k] = t[k];
    const keys = Object.keys(cols);
    const id = Number(db.prepare(`INSERT INTO products (${keys.join(',')}) VALUES (${keys.map(() => '?').join(',')})`)
      .run(...keys.map(k => cols[k])).lastInsertRowid);
    for (const v of variants) {
      db.prepare('INSERT INTO variants (product_id, sku, size, color, price, in_stock) VALUES (?, ?, ?, ?, ?, ?)')
        .run(id, `${p.sku}-${v.size.toLowerCase()}-${v.color.toLowerCase().replace(/\s+/g, '-')}`, v.size, v.color, v.price, v.in_stock);
    }
    console.log(`${p.sku} ${p.slug}: added, ${images.length} photos, ${variants.length} sizes, position ${after + 1}`);
  }
  db.exec('COMMIT');
} catch (e) {
  db.exec('ROLLBACK');
  throw e;
}
