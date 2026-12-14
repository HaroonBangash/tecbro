/**
 * Customer reviews, one row per review.
 *
 * Anyone can write one from a product page; it arrives as `pending` and is
 * NOT shown until the admin approves it (Reviews in the admin). The admin
 * can also hide an approved review again, or delete it. Only approved
 * reviews ever leave the server for the shop, and never with the writer's
 * email address, which is kept only so the shop can reply.
 *
 * `helpful` counts the "Helpful" taps on the review.
 *
 * `photos` (Dec 2026): up to three photos the customer added of what they
 * received, as file names in REVIEW_PHOTO_DIR (data/review-photos). They are
 * served only once their review is approved (/api/review-photos/...), and
 * to the admin before that; deleting a review deletes its photos.
 */
import { mkdirSync, unlinkSync } from 'node:fs';
import { resolve } from 'node:path';
import { db, DATA_DIR } from './db.js';

export const REVIEW_PHOTO_DIR = resolve(DATA_DIR, 'review-photos');
mkdirSync(REVIEW_PHOTO_DIR, { recursive: true });
export const MAX_REVIEW_PHOTOS = 3;

db.exec(`
CREATE TABLE IF NOT EXISTS reviews (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,   -- never reused: "Helpful" taps are remembered by id
  product_id  INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  name        TEXT NOT NULL,
  email       TEXT NOT NULL DEFAULT '',
  rating      INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  size        TEXT NOT NULL DEFAULT '',          -- the size they bought, if they said
  body        TEXT NOT NULL,
  status      TEXT NOT NULL DEFAULT 'pending',   -- pending | approved | hidden
  helpful     INTEGER NOT NULL DEFAULT 0,
  ip          TEXT NOT NULL DEFAULT '',
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  reviewed_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_reviews_product ON reviews(product_id, status);
`);
if (!db.prepare('PRAGMA table_info(reviews)').all().some(c => c.name === 'photos')) {
  db.exec("ALTER TABLE reviews ADD COLUMN photos TEXT NOT NULL DEFAULT '[]'");
}

/** a review's photo file names */
export const photosOf = r => { try { const a = JSON.parse(r?.photos || '[]'); return Array.isArray(a) ? a.filter(n => /^[\w.-]+\.webp$/.test(n)) : []; } catch { return []; } };
export const photoPath = name => resolve(REVIEW_PHOTO_DIR, name);

export const REVIEW_STATUSES = ['pending', 'approved', 'hidden'];

/** what the shop sees of an approved review */
const shapePublic = r => ({
  id: r.id,
  name: r.name,
  rating: r.rating,
  size: r.size,
  body: r.body,
  helpful: r.helpful,
  date: r.created_at,
  photos: photosOf(r).map(n => `/api/review-photos/${n}`),
});

/** The approved reviews of one product, newest first, with the summary. */
export function productReviews(productId) {
  const rows = db.prepare(
    "SELECT * FROM reviews WHERE product_id = ? AND status = 'approved' ORDER BY created_at DESC, id DESC",
  ).all(productId);
  const distribution = [5, 4, 3, 2, 1].map(star => rows.filter(r => r.rating === star).length);
  const count = rows.length;
  const average = count ? Math.round((rows.reduce((n, r) => n + r.rating, 0) / count) * 10) / 10 : 0;
  return { count, average, distribution, items: rows.map(shapePublic) };
}

export function addReview({ productId, name, email, rating, size, body, ip, photos = [] }) {
  const { lastInsertRowid } = db.prepare(
    'INSERT INTO reviews (product_id, name, email, rating, size, body, ip, photos) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
  ).run(productId, name, email, rating, size, body, ip, JSON.stringify(photos));
  return Number(lastInsertRowid);
}

/** may this photo be shown on the shop: it belongs to an approved review */
export function photoIsPublic(name) {
  return !!db.prepare("SELECT 1 FROM reviews WHERE status = 'approved' AND photos LIKE ?").get(`%"${name}"%`);
}

/** the admin takes one photo off a review (the words can stay) */
export function removeReviewPhoto(id, name) {
  const r = db.prepare('SELECT photos FROM reviews WHERE id = ?').get(id);
  const list = photosOf(r);
  if (!list.includes(name)) return false;
  db.prepare('UPDATE reviews SET photos = ? WHERE id = ?').run(JSON.stringify(list.filter(n => n !== name)), id);
  try { unlinkSync(photoPath(name)); } catch { /* already gone */ }
  return true;
}

export function markHelpful(id) {
  return db.prepare("UPDATE reviews SET helpful = helpful + 1 WHERE id = ? AND status = 'approved'").run(id).changes > 0;
}

/* ----------------------------------------------------------------- admin */

export function adminReviews(status) {
  const where = REVIEW_STATUSES.includes(status) ? 'WHERE r.status = ?' : '';
  const rows = db.prepare(`
    SELECT r.*, TRIM(p.line || ' ' || p.name) AS product_title, p.slug AS product_slug
    FROM reviews r LEFT JOIN products p ON p.id = r.product_id
    ${where}
    ORDER BY CASE r.status WHEN 'pending' THEN 0 ELSE 1 END, r.created_at DESC, r.id DESC
  `).all(...(where ? [status] : []));
  return rows.map(r => ({
    id: r.id, name: r.name, email: r.email, rating: r.rating, size: r.size, body: r.body,
    status: r.status, helpful: r.helpful, date: r.created_at, reviewedAt: r.reviewed_at,
    photos: photosOf(r).map(n => ({ name: n, url: `/api/admin/reviews/photo/${n}` })),
    product: { title: r.product_title, slug: r.product_slug },
  }));
}

export function reviewCounts() {
  const out = { pending: 0, approved: 0, hidden: 0 };
  for (const r of db.prepare('SELECT status, COUNT(*) n FROM reviews GROUP BY status').all()) out[r.status] = r.n;
  return out;
}

export function setReviewStatus(id, status) {
  if (!REVIEW_STATUSES.includes(status)) return false;
  return db.prepare("UPDATE reviews SET status = ?, reviewed_at = datetime('now') WHERE id = ?").run(status, id).changes > 0;
}

export function deleteReview(id) {
  const r = db.prepare('SELECT photos FROM reviews WHERE id = ?').get(id);
  const gone = db.prepare('DELETE FROM reviews WHERE id = ?').run(id).changes > 0;
  if (gone) for (const n of photosOf(r)) { try { unlinkSync(photoPath(n)); } catch { /* already gone */ } }
  return gone;
}
