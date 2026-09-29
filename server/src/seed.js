/**
 * Populates the database from the Tecbro catalogue and the seed content.
 * Re-runnable: rows are matched by their natural key and updated in place, so
 * running it again will not duplicate anything. Pass --force to wipe first.
 */
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';
import { db, setContent, sortSizes } from './db.js';
import { seedContent, seedCategories, CATEGORY_MAP } from './seed-content.js';

const here = dirname(fileURLToPath(import.meta.url));
const read = f => JSON.parse(readFileSync(resolve(here, f), 'utf8'));

const force = process.argv.includes('--force');
if (force) {
  for (const t of ['variants', 'products', 'categories', 'articles', 'content']) {
    db.exec(`DELETE FROM ${t}`);
  }
  console.log('wiped products, categories, articles and content');
}

/* ---------------------------------------------------------------- admin */
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'admin@tecbro.co';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'tecbro123';
const existingAdmin = db.prepare('SELECT id FROM users WHERE email = ?').get(ADMIN_EMAIL);
if (!existingAdmin) {
  db.prepare('INSERT INTO users (email, password, name) VALUES (?, ?, ?)')
    .run(ADMIN_EMAIL, bcrypt.hashSync(ADMIN_PASSWORD, 10), 'Tecbro admin');
  console.log(`admin created: ${ADMIN_EMAIL} / ${ADMIN_PASSWORD}`);
} else {
  console.log(`admin already present: ${ADMIN_EMAIL}`);
}

/* ------------------------------------------------------------ categories */
const upsertCategory = db.prepare(`
  INSERT INTO categories (slug, name, blurb, image, position)
  VALUES (?, ?, ?, ?, ?)
  ON CONFLICT(slug) DO UPDATE SET name = excluded.name, blurb = excluded.blurb,
    image = excluded.image, position = excluded.position
`);
for (const c of seedCategories) upsertCategory.run(c.slug, c.name, c.blurb, c.image, c.position);
const categoryId = Object.fromEntries(
  db.prepare('SELECT id, slug FROM categories').all().map(r => [r.slug, r.id]));
console.log(`categories: ${Object.keys(categoryId).length}`);

/* -------------------------------------------------------------- products */
const catalog = read('seed-catalog.json');
const FLAGSHIP = new Set(['TB-01', 'TB-03', 'TB-05', 'TB-06', 'TB-07', 'TB-08', 'TB-09', 'TB-04']);

const upsertProduct = db.prepare(`
  INSERT INTO products (slug, sku, line, name, category_id, tagline, description, features,
                        specs, images, sizes, colors, jobs, rating, warmth, badge, featured,
                        published, position, updated_at)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, datetime('now'))
  ON CONFLICT(slug) DO UPDATE SET
    sku = excluded.sku, line = excluded.line, name = excluded.name,
    category_id = excluded.category_id, tagline = excluded.tagline,
    description = excluded.description, features = excluded.features, specs = excluded.specs,
    images = excluded.images, sizes = excluded.sizes, colors = excluded.colors,
    jobs = excluded.jobs, rating = excluded.rating, warmth = excluded.warmth,
    badge = excluded.badge, featured = excluded.featured, position = excluded.position,
    updated_at = datetime('now')
`);
const upsertVariant = db.prepare(`
  INSERT INTO variants (product_id, sku, size, color, price, in_stock)
  VALUES (?, ?, ?, ?, ?, ?)
  ON CONFLICT(product_id, size, color) DO UPDATE SET
    sku = excluded.sku, price = excluded.price, in_stock = excluded.in_stock
`);

let variantCount = 0;
catalog.forEach((p, i) => {
  const catSlug = CATEGORY_MAP[p.cat];
  if (!catSlug) throw new Error(`unmapped catalogue category: ${p.cat}`);

  upsertProduct.run(
    p.slug, p.sku, p.line || '', p.name, categoryId[catSlug] ?? null, p.tagline || '',
    JSON.stringify(p.desc || []), JSON.stringify(p.features || []),
    JSON.stringify(p.specs || []), JSON.stringify(p.images || []),
    JSON.stringify(sortSizes(p.sizes || [])), JSON.stringify(p.colors || []),
    JSON.stringify(p.jobs || []), p.rating || '', p.warmth || 0, p.badge || '',
    FLAGSHIP.has(p.sku) ? 1 : 0, i,
  );

  const { id } = db.prepare('SELECT id FROM products WHERE slug = ?').get(p.slug);

  // drop variants that are no longer in the catalogue
  const wanted = new Set((p.variants || []).map(v => `${v.size}|${v.color}`));
  for (const v of db.prepare('SELECT id, size, color FROM variants WHERE product_id = ?').all(id)) {
    if (!wanted.has(`${v.size}|${v.color}`)) {
      db.prepare('DELETE FROM variants WHERE id = ?').run(v.id);
    }
  }

  for (const v of p.variants || []) {
    const sku = `${p.sku}-${String(v.size).toLowerCase().replace(/\s+/g, '')}-${String(v.color).toLowerCase().replace(/\s+/g, '-')}`;
    upsertVariant.run(id, sku, v.size, v.color, v.price, v.inStock ? 1 : 0);
    variantCount++;
  }
});
console.log(`products: ${catalog.length}   variants: ${variantCount}`);

/* -------------------------------------------------------------- articles */
const journal = read('seed-journal.json');
const upsertArticle = db.prepare(`
  INSERT INTO articles (slug, title, category, excerpt, body, image, published, position)
  VALUES (?, ?, ?, ?, ?, ?, 1, ?)
  ON CONFLICT(slug) DO UPDATE SET title = excluded.title, category = excluded.category,
    excerpt = excluded.excerpt, body = excluded.body, image = excluded.image,
    position = excluded.position
`);
for (const a of journal) {
  upsertArticle.run(a.slug, a.title, a.category, a.excerpt,
    JSON.stringify(a.body || []), a.image || '', a.position ?? 0);
}
console.log(`articles: ${journal.length}`);

/* --------------------------------------------------------------- content */
let contentCount = 0;
for (const [key, value] of Object.entries(seedContent)) {
  const exists = db.prepare('SELECT 1 FROM content WHERE key = ?').get(key);
  if (!exists || force) { setContent(key, value); contentCount++; }
}
console.log(`content blocks written: ${contentCount} (existing blocks are left alone unless --force)`);

console.log('\nseed complete.');
