/**
 * One-off (7 Dec 2026, SEO): six Journal buying guides and the guide under
 * each category's products (content blocks `shop.category.<slug>`, shown by
 * web/components/CategoryGuide.jsx). The words are in add-seo-guides.json;
 * the same articles and blocks are in src/seed-journal.json and
 * src/seed-content.js for a fresh database, and the Spanish for every string
 * is in src/i18n/es.json.
 *
 *   node scripts/add-seo-guides.mjs data/tecbro.db          (dry run: what would change)
 *   node scripts/add-seo-guides.mjs data/tecbro.db --write  (change it)
 *
 * Only adds: an article whose address is already taken, or a block that
 * already exists (edited in the admin), is left as it is. Safe to run twice.
 */
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';

const [file, flag] = process.argv.slice(2);
if (!file) { console.error('usage: node scripts/add-seo-guides.mjs <db> [--write]'); process.exit(1); }
const write = flag === '--write';
const db = new DatabaseSync(file);
const { articles, content } = JSON.parse(readFileSync(new URL('./add-seo-guides.json', import.meta.url), 'utf8'));

const hasArticle = db.prepare('SELECT 1 FROM articles WHERE slug = ?');
const addArticle = db.prepare(`INSERT INTO articles (slug, title, category, excerpt, body, image, published, published_at, position)
  VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)`);
const hasBlock = db.prepare('SELECT 1 FROM content WHERE key = ?');
const addBlock = db.prepare("INSERT INTO content (key, value, updated_at) VALUES (?, ?, datetime('now'))");

db.exec('BEGIN');
try {
  for (const a of articles) {
    if (hasArticle.get(a.slug)) { console.log('article already there:', a.slug); continue; }
    console.log(write ? 'article added:' : 'would add article:', a.slug);
    if (write) addArticle.run(a.slug, a.title, a.category, a.excerpt, JSON.stringify(a.body), a.image, a.publishedAt, a.position ?? 0);
  }
  for (const [key, value] of Object.entries(content)) {
    if (hasBlock.get(key)) { console.log('block already there:', key); continue; }
    console.log(write ? 'block added:' : 'would add block:', key);
    if (write) addBlock.run(key, JSON.stringify(value));
  }
  db.exec('COMMIT');
} catch (err) { db.exec('ROLLBACK'); throw err; }
if (!write) console.log('\n(dry run: nothing changed; add --write)');
