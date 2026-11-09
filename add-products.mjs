/**
 * Adds new products modelled on one already in the shop: everything but name,
 * code and photos (and, if given, colour) is copied from the template product
 * in the same database -- category, tagline, description, features, specs,
 * rating, warmth, jobs, sizes, colours and every variant's price and stock --
 * so the size chart, custom size and the rest follow as they do for it.
 *
 * The plan is a JSON file:
 *
 *   {
 *     "template": "chill-blocparka",                  // the product to copy
 *     "products": [
 *       { "slug": "chill-bloc-hivis-parka", "sku": "TB-23", "name": "Hi-Vis Parka",
 *         "color": { "name": "Black", "hex": "#16181c" },          // optional
 *         "edits": [["detachable hood", "padded collar"], ...],     // optional
 *         "images": ["uploads/chill-bloc-hivis-parka-01-ab12cd34.webp", ...] }
 *     ]
 *   }
 *
 * A colour, when given, replaces the template's in the colour list, the
 * variants and the "Color" line of the specs (the template's first colour
 * supplies the sizes and prices). Edits are [find, replace] pairs applied to
 * the copied description, features and specs, for where the new product
 * differs (no hood, say); an edit that finds nothing stops the run, so a
 * template changed in the admin is noticed. The photos must already be in the uploads
 * folder, made web-sized as photo-upload.js does.
 *
 * Each goes in the shop order straight after the last product in its
 * category; everything after moves down. Safe to run twice: a product whose
 * slug or code exists is left alone.
 *
 *   node add-products.mjs <path to tecbro.db> <path to plan.json>
 *
 * (add-coveralls.mjs and add-bibs.mjs were the first two runs of this.)
 */
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';

const [file, planFile] = process.argv.slice(2);
if (!file || !planFile) { console.error('usage: node add-products.mjs <tecbro.db> <plan.json>'); process.exit(1); }
const db = new DatabaseSync(file);
const plan = JSON.parse(readFileSync(planFile, 'utf8'));
const COPY = ['line', 'category_id', 'tagline', 'description', 'features', 'specs', 'sizes', 'colors', 'jobs', 'rating', 'warmth'];
const skuPart = s => String(s).toLowerCase().replace(/\s+/g, '-');

db.exec('BEGIN');
try {
  const t = db.prepare('SELECT * FROM products WHERE slug = ?').get(plan.template);
  if (!t) throw new Error(`template ${plan.template} not found`);
  const all = db.prepare('SELECT size, color, price, in_stock FROM variants WHERE product_id = ?').all(t.id);
  const firstColor = JSON.parse(t.colors)[0]?.name;

  for (const p of plan.products) {
    if (!p.slug || !p.sku || !p.name || !p.images?.length) throw new Error(`incomplete entry: ${JSON.stringify(p).slice(0, 80)}`);
    if (db.prepare('SELECT 1 FROM products WHERE slug = ? OR sku = ?').get(p.slug, p.sku)) {
      console.log(`${p.sku} ${p.slug}: already there, left alone`);
      continue;
    }
    const after = db.prepare('SELECT MAX(position) AS m FROM products WHERE category_id = ?').get(t.category_id).m;
    db.prepare('UPDATE products SET position = position + 1 WHERE position > ?').run(after);

    const cols = { slug: p.slug, sku: p.sku, name: p.name, images: JSON.stringify(p.images), position: after + 1,
                   badge: '', featured: 0, published: 1 };
    for (const k of COPY) cols[k] = t[k];
    for (const [find, replace] of p.edits || []) {
      const hit = ['description', 'features', 'specs'].filter(k => cols[k].includes(find));
      if (!hit.length) throw new Error(`${p.slug}: edit "${find}" matches nothing in ${plan.template}`);
      for (const k of hit) cols[k] = cols[k].split(find).join(replace);
    }
    let variants = all;
    if (p.color) {
      cols.colors = JSON.stringify([p.color]);
      cols.specs = JSON.stringify(JSON.parse(cols.specs).map(([k, v]) => (/^colou?rs?$/i.test(k) ? [k, p.color.name] : [k, v])));
      variants = all.filter(v => v.color === firstColor).map(v => ({ ...v, color: p.color.name }));
    }
    const keys = Object.keys(cols);
    const id = Number(db.prepare(`INSERT INTO products (${keys.join(',')}) VALUES (${keys.map(() => '?').join(',')})`)
      .run(...keys.map(k => cols[k])).lastInsertRowid);
    for (const v of variants) {
      db.prepare('INSERT INTO variants (product_id, sku, size, color, price, in_stock) VALUES (?, ?, ?, ?, ?, ?)')
        .run(id, `${p.sku}-${skuPart(v.size)}-${skuPart(v.color)}`, v.size, v.color, v.price, v.in_stock);
    }
    console.log(`${p.sku} ${p.slug}: added from ${plan.template}, ${p.images.length} photos, ${variants.length} variants, position ${after + 1}`);
  }
  db.exec('COMMIT');
} catch (e) {
  db.exec('ROLLBACK');
  throw e;
}
