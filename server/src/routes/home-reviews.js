/**
 * Homepage reviews: their pictures (admin › Homepage reviews, Dec 2026).
 *
 * The reviews themselves -- name, date, stars, words, product, picture -- are
 * the `home.reviews` content block, saved like any other content. This route
 * only takes a picture and makes it fit the card (ReviewFan.jsx):
 *
 *   - a photo on a plain backdrop (a product shot on white, say) has the
 *     backdrop taken out (cutout.js) and is trimmed to the subject, so it
 *     stands on the card's grey studio backdrop like the others: `cutout`;
 *   - any other photo (a customer at work, a scene) is kept whole and fills
 *     the card's picture: `fill`. Asked for (`keep=1`), a photo is kept whole
 *     even on a plain backdrop.
 *
 * Saved as WebP in the uploads folder, at most 900px high (cut-outs) or
 * 1200px wide (photos) -- the card is at most 320px wide.
 */
import { Router } from 'express';
import multer from 'multer';
import sharp from 'sharp';
import { randomBytes } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { requireAdmin } from '../auth.js';
import { cutout } from '../cutout.js';
import { UPLOAD_DIR } from '../db.js';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 30 * 1024 * 1024, files: 1, fields: 2 },
  fileFilter: (req, file, cb) => {
    const ok = /^image\/(jpeg|png|webp|avif)$/.test(file.mimetype);
    cb(ok ? null : Object.assign(new Error('Only jpg, png, webp or avif images up to 30MB.'), { status: 400 }), ok);
  },
});

export const homeReviewsAdminRouter = Router();
homeReviewsAdminRouter.use(requireAdmin);

homeReviewsAdminRouter.post('/photo', (req, res) => {
  upload.single('file')(req, res, async err => {
    if (err) return res.status(400).json({ error: err.code === 'LIMIT_FILE_SIZE' ? 'That photo is over 30MB.' : err.message });
    if (!req.file) return res.status(400).json({ error: 'Choose a photo.' });
    const keep = req.body?.keep === '1';
    try {
      let buffer, fit;
      const cut = keep ? null : await cutout(req.file.buffer).catch(() => null);
      if (cut?.removed) {
        /* the subject alone: trimmed to its edges, 900px high */
        buffer = await sharp(cut.buffer).trim({ threshold: 8 }).resize({ height: 900, withoutEnlargement: true })
          .webp({ quality: 88, alphaQuality: 100, smartSubsample: true }).toBuffer();
        fit = 'cutout';
      } else {
        buffer = await sharp(req.file.buffer, { failOn: 'error' }).rotate()
          .resize({ width: 1200, height: 1200, fit: 'inside', withoutEnlargement: true })
          .toColourspace('srgb').webp({ quality: 86, smartSubsample: true }).toBuffer();
        fit = 'fill';
      }
      const meta = await sharp(buffer).metadata();
      const name = `review-${Date.now()}-${randomBytes(4).toString('hex')}.webp`;
      writeFileSync(resolve(UPLOAD_DIR, name), buffer);
      res.status(201).json({ name: `uploads/${name}`, width: meta.width, height: meta.height, fit });
    } catch (e) {
      console.error('review photo', e.message);
      res.status(422).json({ error: 'That file could not be read as a photo.' });
    }
  });
});
