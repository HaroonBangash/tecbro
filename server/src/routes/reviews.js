/** Customer reviews: the shop's routes (read approved, write one, "Helpful") and the admin's. */
import { Router } from 'express';
import { requireAdmin } from '../auth.js';
import { getProduct } from '../db.js';
import {
  productReviews, addReview, markHelpful, adminReviews, reviewCounts, setReviewStatus, deleteReview,
} from '../reviews.js';

const addressOf = req => String(req.headers['x-real-ip'] || req.headers['x-forwarded-for'] || req.ip || '').split(',')[0].trim();

/* At most 5 reviews an hour from one address, and one "Helpful" per review
   per address -- enough for a real customer, a wall for a script. */
const written = new Map();    // address -> times in the last hour
const helped = new Set();     // `${address}:${id}`
const recentFrom = (who) => {
  const hour = Date.now() - 3600e3;
  const times = (written.get(who) || []).filter(t => t > hour);
  written.set(who, times);
  return times;
};

export const reviewsPublicRouter = Router();

reviewsPublicRouter.get('/products/:slug/reviews', (req, res) => {
  const product = getProduct(req.params.slug);
  if (!product) return res.status(404).json({ error: 'No such product' });
  res.set('Cache-Control', 'no-store');
  res.json(productReviews(product.id));
});

reviewsPublicRouter.post('/products/:slug/reviews', (req, res) => {
  const product = getProduct(req.params.slug);
  if (!product) return res.status(404).json({ error: 'No such product' });
  const b = req.body || {};

  // a field people cannot see: only a bot fills it. It is told all is well.
  if (b.website) return res.status(201).json({ ok: true, pending: true });

  const name = String(b.name || '').replace(/\s+/g, ' ').trim();
  const email = String(b.email || '').trim().toLowerCase();
  const body = String(b.body || '').replace(/\r\n?/g, '\n').trim();
  const rating = Number(b.rating);
  const size = String(b.size || '').trim();
  const errors = {};
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) errors.rating = 'Choose from one to five stars.';
  if (name.length < 2 || name.length > 40) errors.name = 'Add your name (2 to 40 characters).';
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || email.length > 160) errors.email = 'Add a valid email address.';
  if (body.length < 10) errors.body = 'Tell us a little more: at least 10 characters.';
  if (body.length > 2000) errors.body = 'Keep it under 2000 characters.';
  if (size && !(product.sizes || []).includes(size)) errors.size = 'Choose one of the sizes this comes in.';
  if (Object.keys(errors).length) return res.status(400).json({ error: Object.values(errors)[0], errors });

  const who = addressOf(req);
  const times = recentFrom(who);
  if (times.length >= 5) return res.status(429).json({ error: 'Too many reviews sent from here in the last hour. Please try again later.' });
  times.push(Date.now());

  addReview({ productId: product.id, name, email, rating, size, body, ip: who });
  res.status(201).json({ ok: true, pending: true });
});

reviewsPublicRouter.post('/reviews/:id/helpful', (req, res) => {
  const id = Number(req.params.id);
  const key = `${addressOf(req)}:${id}`;
  if (helped.has(key)) return res.json({ ok: true });
  if (!markHelpful(id)) return res.status(404).json({ error: 'No such review' });
  helped.add(key);
  if (helped.size > 50000) helped.clear();
  res.json({ ok: true });
});

export const reviewsAdminRouter = Router();
reviewsAdminRouter.use(requireAdmin);

reviewsAdminRouter.get('/', (req, res) => {
  res.json({ counts: reviewCounts(), items: adminReviews(req.query.status) });
});

reviewsAdminRouter.put('/:id', (req, res) => {
  if (!setReviewStatus(Number(req.params.id), req.body?.status)) return res.status(400).json({ error: 'Could not change that review.' });
  res.json({ ok: true, counts: reviewCounts() });
});

reviewsAdminRouter.delete('/:id', (req, res) => {
  if (!deleteReview(Number(req.params.id))) return res.status(404).json({ error: 'No such review' });
  res.json({ ok: true, counts: reviewCounts() });
});
