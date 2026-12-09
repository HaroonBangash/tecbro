/**
 * Homepage banners: their photos (admin › Homepage banners, Dec 2026).
 *
 * The banners themselves -- words, button, where the words sit, which photos
 * -- are the `home.heroSlides` content block, saved like any other content.
 * This route only takes a photo and makes it the banner's fixed shape, so
 * every banner is the same shape whatever is uploaded:
 *
 *   computer  16:9, 2400 x 1350
 *   phone      3:4, 1080 x 1440
 *
 * The photo is cropped to that shape around what matters in it (sharp's
 * "attention" crop: the busiest, most detailed part -- usually the people),
 * turned the right way up, and saved as WebP in the uploads folder. A photo
 * smaller than the shape is still used, and the answer says so, so the admin
 * can warn that it may look soft.
 */
import { Router } from 'express';
import multer from 'multer';
import sharp from 'sharp';
import { randomBytes } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { requireAdmin } from '../auth.js';
import { UPLOAD_DIR } from '../db.js';

export const SHAPES = {
  desktop: { width: 2400, height: 1350 },
  mobile: { width: 1080, height: 1440 },
};

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 30 * 1024 * 1024, files: 1, fields: 2 },
  fileFilter: (req, file, cb) => {
    const ok = /^image\/(jpeg|png|webp|avif)$/.test(file.mimetype);
    cb(ok ? null : Object.assign(new Error('Only jpg, png, webp or avif images up to 30MB.'), { status: 400 }), ok);
  },
});

export const bannersAdminRouter = Router();
bannersAdminRouter.use(requireAdmin);

bannersAdminRouter.post('/photo', (req, res) => {
  upload.single('file')(req, res, async err => {
    if (err) return res.status(400).json({ error: err.code === 'LIMIT_FILE_SIZE' ? 'That photo is over 30MB.' : err.message });
    const kind = SHAPES[req.body?.kind] ? req.body.kind : null;
    if (!kind) return res.status(400).json({ error: 'Say whether the photo is for computers or phones.' });
    if (!req.file) return res.status(400).json({ error: 'Choose a photo.' });
    const { width, height } = SHAPES[kind];
    try {
      const img = sharp(req.file.buffer, { failOn: 'error' }).rotate();
      const meta = await sharp(req.file.buffer).rotate().metadata();
      /* the size the photo has once turned upright */
      const turned = (meta.orientation || 1) >= 5;
      const w = turned ? meta.height : meta.width, h = turned ? meta.width : meta.height;
      const buffer = await img
        .resize(width, height, { fit: 'cover', position: sharp.strategy.attention })
        .toColourspace('srgb')
        .webp({ quality: 86, smartSubsample: true })
        .toBuffer();
      const name = `banner-${kind === 'desktop' ? 'd' : 'm'}-${Date.now()}-${randomBytes(4).toString('hex')}.webp`;
      writeFileSync(resolve(UPLOAD_DIR, name), buffer);
      /* how much of the photo the fixed shape kept, so the admin can say when a lot was cut */
      const kept = Math.min(1, (width / height) / (w / h), (w / h) / (width / height));
      res.status(201).json({ name: `uploads/${name}`, width, height, source: { width: w, height: h }, small: w < width * 0.8 || h < height * 0.8, kept: Math.round(kept * 100) });
    } catch (e) {
      console.error('banner photo', e.message);
      res.status(422).json({ error: 'That file could not be read as a photo.' });
    }
  });
});
