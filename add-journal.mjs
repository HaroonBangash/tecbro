/**
 * Adds a batch of Journal articles (the blog), newest first, ahead of the ones
 * already there. Each article's cover is a file already in web/public/img
 * (journal/...webp), so it ships with the code; its Spanish is in
 * server/src/i18n/es.json, keyed by the English, like the rest of the shop.
 *
 *   [ { "slug", "title", "category", "excerpt", "image": "journal/x.webp",
 *       "publishedAt": "2026-11-10 09:00:00",
 *       "body": [ { "type": "text" | "heading", "text": "..." } ] } ]
 *
 * The plan's order is the order they are listed in. Safe to run twice: an
 * article whose slug is already there is left as it is, and the others only
 * move down to make room when something is actually added.
 *
 * With --update, articles already there get the plan's title, excerpt, body
 * and image (a rewrite, or a new photograph); their date, place and category
 * stay.
 *
 *   node add-journal.mjs <path to tecbro.db> <path to articles.json> [--update]
 */
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';

const [file, planFile, flag] = process.argv.slice(2);
if (!file || !planFile) { console.error('usage: node add-journal.mjs <tecbro.db> <articles.json> [--update]'); process.exit(1); }
const db = new DatabaseSync(file);
const plan = JSON.parse(readFileSync(planFile, 'utf8'));

const has = slug => !!db.prepare('SELECT 1 FROM articles WHERE slug = ?').get(slug);

for (const a of plan) {
  for (const k of ['slug', 'title', 'category', 'excerpt', 'image']) if (!a[k]) throw new Error(`${a.slug || '?'}: no ${k}`);
  if (!Array.isArray(a.body) || !a.body.length) throw new Error(`${a.slug}: no body`);
  if (a.body.some(b => !['text', 'heading'].includes(b.type) || !b.text)) throw new Error(`${a.slug}: a body block is not text/heading`);
}

if (flag === '--update') {
  const set = db.prepare('UPDATE articles SET title = ?, excerpt = ?, body = ?, image = ? WHERE slug = ?');
  let n = 0;
  for (const a of plan) if (has(a.slug)) n += Number(set.run(a.title, a.excerpt, JSON.stringify(a.body), a.image, a.slug).changes);
  console.log(`updated ${n} articles`);
}

const fresh = plan.filter(a => !has(a.slug));
if (!fresh.length) { console.log('nothing to add: every article is already there'); process.exit(0); }

db.exec('BEGIN');
try {
  /* the batch goes first, in its own order; everything else keeps its order after it */
  const planned = new Set(plan.map(a => a.slug));
  const others = db.prepare('SELECT id, slug FROM articles ORDER BY position ASC, published_at DESC').all()
    .filter(r => !planned.has(r.slug));
  const insert = db.prepare(`INSERT INTO articles (slug, title, category, excerpt, body, image, published, published_at, position)
                             VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)`);
  const move = db.prepare('UPDATE articles SET position = ? WHERE slug = ?');
  plan.forEach((a, i) => {
    if (has(a.slug)) move.run(i, a.slug);
    else insert.run(a.slug, a.title, a.category, a.excerpt, JSON.stringify(a.body), a.image,
                    a.publishedAt || new Date().toISOString().slice(0, 19).replace('T', ' '), i);
  });
  others.forEach((r, i) => move.run(plan.length + i, r.slug));
  db.exec('COMMIT');
} catch (e) {
  db.exec('ROLLBACK');
  throw e;
}
console.log(`added ${fresh.length}: ${fresh.map(a => a.slug).join(', ')}`);
console.log(`${db.prepare('SELECT COUNT(*) n FROM articles').get().n} articles in the Journal`);
