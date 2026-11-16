/** The homepage hanging rail: one public route, and the admin's. */
import { Router } from 'express';
import multer from 'multer';
import { randomBytes } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { requireAdmin } from '../auth.js';
import { cutout } from '../cutout.js';
import { onHanger } from '../hanger.js';
import {
  RAIL_DIR, RAIL_POSITIONS, railSettings, saveRailSettings, railItems, railItem, publicRail,
  addRailItem, updateRailItem, replaceRailPhoto, reorderRail, deleteRailItem, removeFile,
} from '../rail.js';

export const railPublicRouter = Router();
railPublicRouter.get('/rail', (req, res) => res.json(publicRail()));

export const railAdminRouter = Router();
railAdminRouter.use(requireAdmin);

const PHOTO_ERROR = 'Rail photos must be JPG, PNG or WebP images up to 15MB.';
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024, files: 2 },
  fileFilter: (req, file, cb) => {
    const ok = /\.(jpe?g|png|webp)$/i.test(file.originalname) && /^image\/(jpeg|png|webp)$/.test(file.mimetype);
    cb(ok ? null : new Error(PHOTO_ERROR), ok);
  },
});

/**
 * Background removed, scaled, saved; returns the file name and what happened.
 * A front photo without a hanger is put on one (hanger.js): the rail hangs
 * every garment from its hook.
 */
async function store(file, front = false) {
  let out;
  try { out = await cutout(file.buffer); }
  catch { throw Object.assign(new Error(PHOTO_ERROR), { status: 400 }); }   // not really an image
  if (front && out.removed) {
    try { out = { ...out, buffer: (await onHanger(out.buffer)).buffer }; } catch { /* keep the cut-out as it is */ }
  }
  const name = `${Date.now()}-${randomBytes(6).toString('hex')}.webp`;
  writeFileSync(resolve(RAIL_DIR, name), out.buffer);
  return { name, removed: out.removed };
}

const fail = (res, err) => res.status(err.status || 500).json({ error: err.status ? err.message : 'Something went wrong.' });

railAdminRouter.get('/', (req, res) => {
  res.json({ settings: railSettings(), positions: RAIL_POSITIONS.map(([value, label]) => ({ value, label })), items: railItems() });
});

railAdminRouter.put('/settings', (req, res) => res.json(saveRailSettings(req.body || {})));

/* a new garment: both photos, optionally its product */
railAdminRouter.post('/items', upload.fields([{ name: 'front', maxCount: 1 }, { name: 'side', maxCount: 1 }]), async (req, res) => {
  const front = req.files?.front?.[0], side = req.files?.side?.[0];
  if (!front || !side) return res.status(400).json({ error: 'Choose both photos: the front view and the side view.' });
  let a, b;
  try {
    a = await store(front, true);
    b = await store(side);
    const item = addRailItem({ front: a.name, side: b.name });
    const body = req.body || {};
    const done = body.productId || body.word || body.color ? updateRailItem(item.id, body) : item;
    res.status(201).json({ item: done, removed: { front: a.removed, side: b.removed } });
  } catch (err) {
    if (a) removeFile(a.name);
    if (b) removeFile(b.name);
    fail(res, err);
  }
});

railAdminRouter.put('/items/:id', (req, res) => {
  try {
    const item = updateRailItem(Number(req.params.id), req.body || {});
    if (!item) return res.status(404).json({ error: 'No such garment' });
    res.json(item);
  } catch (err) { fail(res, err); }
});

/* replace one photo: /items/7/photo/front or /side */
railAdminRouter.post('/items/:id/photo/:which', upload.single('file'), async (req, res) => {
  const which = req.params.which;
  if (which !== 'front' && which !== 'side') return res.status(404).json({ error: 'No such photo' });
  if (!req.file) return res.status(400).json({ error: 'Choose a photo.' });
  if (!railItem(Number(req.params.id))) return res.status(404).json({ error: 'No such garment' });
  try {
    const s = await store(req.file, which === 'front');
    res.json({ item: replaceRailPhoto(Number(req.params.id), which, s.name), removed: s.removed });
  } catch (err) { fail(res, err); }
});

railAdminRouter.put('/order', (req, res) => {
  const ids = Array.isArray(req.body?.ids) ? req.body.ids : null;
  if (!ids) return res.status(400).json({ error: 'Send the garments in their new order.' });
  res.json(reorderRail(ids));
});

railAdminRouter.delete('/items/:id', (req, res) => {
  if (!deleteRailItem(Number(req.params.id))) return res.status(404).json({ error: 'No such garment' });
  res.status(204).end();
});
