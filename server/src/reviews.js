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
 */
import { db } from './db.js';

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

export function addReview({ productId, name, email, rating, size, body, ip }) {
  const { lastInsertRowid } = db.prepare(
    'INSERT INTO reviews (product_id, name, email, rating, size, body, ip) VALUES (?, ?, ?, ?, ?, ?, ?)',
  ).run(productId, name, email, rating, size, body, ip);
  return Number(lastInsertRowid);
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
  return db.prepare('DELETE FROM reviews WHERE id = ?').run(id).changes > 0;
}
