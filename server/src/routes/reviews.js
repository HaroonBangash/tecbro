/** Customer reviews: the shop's routes (read approved, write one, "Helpful") and the admin's. */
import { Router } from 'express';
import multer from 'multer';
import sharp from 'sharp';
import { randomBytes } from 'node:crypto';
import { readdirSync, statSync, unlinkSync } from 'node:fs';
import { requireAdmin } from '../auth.js';
import { getProduct } from '../db.js';
import {
  productReviews, addReview, markHelpful, adminReviews, reviewCounts, setReviewStatus, deleteReview,
  REVIEW_PHOTO_DIR, MAX_REVIEW_PHOTOS, photoPath, photoIsPublic, removeReviewPhoto,
} from '../reviews.js';
import { queueReviewAlert } from '../alerts.js';

/* ------------------------------------------------------------ photos
   A review may come with up to three photos of what the customer received.
   Anyone can post the form, so each file is treated as hostile: 10MB at
   most, held in memory until the review is valid, and kept only if sharp
   can read it as a real JPG, PNG, WebP or HEIC/AVIF picture. It is then made
   again from its pixels -- turned upright, at most 1600px, WebP -- which
   also drops everything else the file carried (the camera's GPS position
   included), and stored under a random name. 1GB stored at most. */
const PHOTO_MAX = 10 * 1024 * 1024;
const PHOTO_ERROR = 'Add up to 3 photos (JPG, PNG or WebP), each under 10MB.';
const PHOTO_CAP = 1024 * 1024 * 1024;
const photoUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: PHOTO_MAX, files: MAX_REVIEW_PHOTOS, fields: 12 },
  fileFilter: (req, file, cb) => cb(null, /^image\//.test(file.mimetype)),
}).array('photos', MAX_REVIEW_PHOTOS);
/* multer's own errors ("File too large", "Too many files") in the shop's words */
const takePhotos = (req, res, next) => photoUpload(req, res, err => (err ? res.status(400).json({ error: PHOTO_ERROR, errors: { photos: PHOTO_ERROR } }) : next()));
const storedBytes = () => readdirSync(REVIEW_PHOTO_DIR).reduce((n, f) => { try { return n + statSync(photoPath(f)).size; } catch { return n; } }, 0);

/** each upload re-made as a clean WebP; throws if one is not a picture */
async function savePhotos(files) {
  const names = [];
  try {
    for (const f of files) {
      const meta = await sharp(f.buffer, { failOn: 'error' }).metadata();
      if (!['jpeg', 'png', 'webp', 'heif', 'avif'].includes(meta.format)) throw new Error('not a photo');
      const name = `${Date.now()}-${randomBytes(8).toString('hex')}.webp`;
      await sharp(f.buffer, { failOn: 'error' })
        .rotate()
        .resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 82 })
        .toFile(photoPath(name));
      names.push(name);
    }
    return names;
  } catch (err) {
    for (const n of names) { try { unlinkSync(photoPath(n)); } catch { /* gone */ } }
    throw err;
  }
}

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

reviewsPublicRouter.post('/products/:slug/reviews', takePhotos, async (req, res) => {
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
  let photos = [];
  const files = req.files || [];
  if (files.length) {
    if (storedBytes() > PHOTO_CAP) return res.status(503).json({ error: 'We cannot take photos right now. Please send the review without them.' });
    try { photos = await savePhotos(files); }
    catch { return res.status(400).json({ error: PHOTO_ERROR, errors: { photos: PHOTO_ERROR } }); }
  }
  times.push(Date.now());

  const id = addReview({ productId: product.id, name, email, rating, size, body, ip: who, photos });
  /* the owner hears of it, photos attached (alerts.js) */
  queueReviewAlert({ id, name, email, rating, size, body }, product, photos.map(photoPath));
  res.status(201).json({ ok: true, pending: true, photos: photos.length });
});

/* a review's photo, once the review is approved */
reviewsPublicRouter.get('/review-photos/:name', (req, res) => {
  const name = String(req.params.name);
  if (!/^[\w-]+\.webp$/.test(name) || !photoIsPublic(name)) return res.status(404).json({ error: 'No such photo' });
  res.set('Cache-Control', 'public, max-age=86400');
  res.sendFile(photoPath(name), err => { if (err && !res.headersSent) res.status(404).end(); });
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

/* any review's photo, for the admin (waiting ones are not public yet) */
reviewsAdminRouter.get('/photo/:name', (req, res) => {
  const name = String(req.params.name);
  if (!/^[\w-]+\.webp$/.test(name)) return res.status(404).json({ error: 'No such photo' });
  res.set('Cache-Control', 'private, max-age=3600');
  res.sendFile(photoPath(name), err => { if (err && !res.headersSent) res.status(404).end(); });
});

/* take one photo off a review, keeping the words */
reviewsAdminRouter.delete('/:id/photos/:name', (req, res) => {
  if (!removeReviewPhoto(Number(req.params.id), String(req.params.name))) return res.status(404).json({ error: 'No such photo' });
  res.json({ ok: true });
});

reviewsAdminRouter.delete('/:id', (req, res) => {
  if (!deleteReview(Number(req.params.id))) return res.status(404).json({ error: 'No such review' });
  res.json({ ok: true, counts: reviewCounts() });
});
