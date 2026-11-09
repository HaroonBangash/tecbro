/**
 * One-off, November 2026: three new bib overalls, everything but name, colour
 * and photos copied from "Bib Overalls" (TB-05) in the same database --
 * tagline, description, features, specs, rating, warmth, jobs, sizes and
 * every variant's price and stock -- so the size chart, custom size and the
 * rest follow as they do for TB-05.
 *
 *   TB-20  CHILL-BLOC® Camo Bib Overalls       Camo
 *   TB-21  CHILL-BLOC® Two-Tone Bib Overalls   Charcoal
 *   TB-22  CHILL-BLOC® Hi-Vis Bib Overalls     Black
 *
 * The colour is each garment's own: it replaces TB-05's in the colour list,
 * the variants and the "Color" line of the specs.
 *
 * They go in the shop order straight after the last bib overall; everything
 * after moves down. The photos are already in the uploads folder (made
 * web-sized as photo-upload.js does); their names are in the manifest.
 *
 * Safe to run twice: a product whose slug exists is left alone.
 *
 *   node add-bibs.mjs <path to tecbro.db> <path to manifest.json>
 */
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';

const [file, manifestFile] = process.argv.slice(2);
if (!file || !manifestFile) { console.error('usage: node add-bibs.mjs <tecbro.db> <manifest.json>'); process.exit(1); }
const db = new DatabaseSync(file);
const manifest = JSON.parse(readFileSync(manifestFile, 'utf8'));

const NEW = [
  { slug: 'chill-bloc-camo-bib-overalls', sku: 'TB-20', name: 'Camo Bib Overalls', color: { name: 'Camo', hex: '#7a6a45' } },
  { slug: 'chill-bloc-two-tone-bib-overalls', sku: 'TB-21', name: 'Two-Tone Bib Overalls', color: { name: 'Charcoal', hex: '#3c3f44' } },
  { slug: 'chill-bloc-hivis-bib-overalls', sku: 'TB-22', name: 'Hi-Vis Bib Overalls', color: { name: 'Black', hex: '#16181c' } },
];
const COPY = ['line', 'category_id', 'tagline', 'description', 'features', 'sizes', 'jobs', 'rating', 'warmth'];

db.exec('BEGIN');
try {
  const t = db.prepare(`SELECT * FROM products WHERE slug = 'chill-bloc-bib-overalls'`).get();
  if (!t) throw new Error('Bib Overalls not found');
  // one colour's worth of sizes and prices (TB-05 is made in one colour)
  const firstColor = JSON.parse(t.colors)[0]?.name;
  const variants = db.prepare('SELECT size, color, price, in_stock FROM variants WHERE product_id = ?').all(t.id)
    .filter(v => v.color === firstColor);

  for (const p of NEW) {
    if (db.prepare('SELECT 1 FROM products WHERE slug = ? OR sku = ?').get(p.slug, p.sku)) {
      console.log(`${p.sku} ${p.slug}: already there, left alone`);
      continue;
    }
    const images = manifest[p.slug];
    if (!images?.length) throw new Error(`no photos for ${p.slug} in the manifest`);

    const after = db.prepare('SELECT MAX(position) AS m FROM products WHERE category_id = ?').get(t.category_id).m;
    db.prepare('UPDATE products SET position = position + 1 WHERE position > ?').run(after);

    const specs = JSON.parse(t.specs).map(([k, v]) => (/^colou?rs?$/i.test(k) ? [k, p.color.name] : [k, v]));
    const cols = { slug: p.slug, sku: p.sku, name: p.name, images: JSON.stringify(images), position: after + 1,
                   colors: JSON.stringify([p.color]), specs: JSON.stringify(specs), badge: '', featured: 0, published: 1 };
    for (const k of COPY) cols[k] = t[k];
    const keys = Object.keys(cols);
    const id = Number(db.prepare(`INSERT INTO products (${keys.join(',')}) VALUES (${keys.map(() => '?').join(',')})`)
      .run(...keys.map(k => cols[k])).lastInsertRowid);
    for (const v of variants) {
      db.prepare('INSERT INTO variants (product_id, sku, size, color, price, in_stock) VALUES (?, ?, ?, ?, ?, ?)')
        .run(id, `${p.sku}-${v.size.toLowerCase()}-${p.color.name.toLowerCase().replace(/\s+/g, '-')}`, v.size, p.color.name, v.price, v.in_stock);
    }
    console.log(`${p.sku} ${p.slug}: added, ${images.length} photos, ${variants.length} sizes, ${p.color.name}, position ${after + 1}`);
  }
  db.exec('COMMIT');
} catch (e) {
  db.exec('ROLLBACK');
  throw e;
}
