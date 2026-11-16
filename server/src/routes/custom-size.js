/**
 * The custom-size consent form's files (custom-size.js).
 *
 *   POST /api/custom-size/files            the shopper's signature, or front photo
 *   GET  /api/admin/consents/:file          either, to a signed-in admin
 *   GET  /api/admin/consents/form/:ref/:i   order line i's signed form, ready to print
 *
 * Uploads are re-encoded (which also drops what a camera writes into a photo,
 * the place it was taken among it), given a random name, and kept in
 * data/consents -- not under uploads/, which anyone can open.
 */
import { Router } from 'express';
import multer from 'multer';
import sharp from 'sharp';
import { randomBytes } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { CONSENT_DIR, db } from '../db.js';
import { requireAdmin } from '../auth.js';
import { BODY, CONSENT_FILE } from '../custom-size.js';

export const customSizeRouter = Router();
export const consentAdminRouter = Router();

/* --------------------------------------------------------------- uploads */
const PER_HOUR = 30;
const seen = new Map();   // address -> times of its uploads this hour
const addressOf = req => String(req.headers['x-real-ip'] || req.headers['x-forwarded-for'] || req.ip || '').split(',')[0].trim();
function allowed(who) {
  const now = Date.now();
  const times = (seen.get(who) || []).filter(t => t > now - 3600e3);
  if (times.length >= PER_HOUR) return false;
  times.push(now);
  seen.set(who, times);
  if (seen.size > 5000) for (const [k, v] of seen) if (v[v.length - 1] < now - 3600e3) seen.delete(k);
  return true;
}

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 15 * 1024 * 1024, files: 1, fields: 2 } });

customSizeRouter.post('/custom-size/files', upload.single('file'), async (req, res) => {
  const kind = req.body?.kind === 'photo' ? 'photo' : 'signature';
  if (!req.file) return res.status(400).json({ error: kind === 'photo' ? 'Choose a photo.' : 'Please sign the consent form.' });
  if (!allowed(addressOf(req))) return res.status(429).json({ error: 'Too many uploads. Please try again in a while.' });
  try {
    const img = sharp(req.file.buffer, { limitInputPixels: 50e6, failOn: 'error' });
    const meta = await img.metadata();
    if (!meta.width || !meta.height) throw new Error('not an image');
    const name = `${randomBytes(12).toString('hex')}.${kind === 'photo' ? 'jpg' : 'png'}`;
    const out = kind === 'photo'
      ? await img.rotate().resize(1600, 1600, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 84 }).toBuffer()
      : await img.resize(1400, 700, { fit: 'inside', withoutEnlargement: true }).flatten({ background: '#ffffff' })
        .png({ compressionLevel: 9, palette: true }).toBuffer();
    writeFileSync(resolve(CONSENT_DIR, name), out);
    res.status(201).json({ file: name });
  } catch {
    res.status(400).json({ error: kind === 'photo' ? 'That photo could not be read. Try a JPG or PNG.' : 'Your signature could not be saved. Please sign again.' });
  }
});

/* ------------------------------------------------------------------ admin */
consentAdminRouter.use(requireAdmin);

consentAdminRouter.get('/:file', (req, res) => {
  if (!CONSENT_FILE.test(req.params.file)) return res.status(404).json({ error: 'No such file.' });
  res.set('Cache-Control', 'private, no-store');
  res.sendFile(resolve(CONSENT_DIR, req.params.file), err => { if (err && !res.headersSent) res.status(404).json({ error: 'No such file.' }); });
});

const LABEL = {
  Chest: 'Chest (circumference)', Waist: 'Waist (circumference)', Hip: 'Hip (circumference)',
  Thigh: 'Thigh (circumference)', 'Side length': 'Waist to bottom (side length)',
  Inseam: 'Crotch to bottom (inseam)', Shoulders: 'Shoulder to shoulder', Torso: 'Torso, neck to crotch',
  Sleeve: 'Sleeve length',
};
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/** the signed form, laid out like the shop's paper one, for printing or saving as PDF */
consentAdminRouter.get('/form/:reference/:line', (req, res) => {
  const order = db.prepare('SELECT * FROM orders WHERE reference = ?').get(String(req.params.reference).toUpperCase());
  let items = [];
  try { items = JSON.parse(order?.items || '[]'); } catch { /* none */ }
  const item = items[Number(req.params.line)];
  const custom = item?.custom, c = custom?.consent;
  if (!c) return res.status(404).send('No signed form for that order line.');

  const unit = custom.unit === 'cm' ? 'cm' : 'in';
  const names = BODY.some(b => b.name in custom.values) ? BODY.map(b => b.name) : Object.keys(custom.values);
  const rows = names.map((n, i) => `<tr><td>${i + 1}</td><td>${esc(LABEL[n] || n)}</td><td>${n in custom.values ? `${esc(custom.values[n])} ${unit}` : '<span class="na">not given</span>'}</td></tr>`).join('');
  const height = c.height === undefined ? '' : unit === 'cm' ? `${c.height} cm` : `${Math.floor(c.height / 12)} ft ${Math.round((c.height % 12) * 10) / 10} in (${c.height} in)`;
  const when = c.signedAt ? new Date(c.signedAt).toUTCString() : '';

  res.set('Cache-Control', 'private, no-store');
  res.type('html').send(`<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Consent form ${esc(order.reference)}</title>
<meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex">
<style>
 body{font:14px/1.45 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#111;background:#fff;margin:0;padding:24px}
 .sheet{max-width:820px;margin:0 auto;border:2px solid #111}
 h1{margin:0;padding:12px;text-align:center;font-size:22px;letter-spacing:.02em;background:#dbe8fb;border-bottom:2px solid #111}
 .head{display:grid;grid-template-columns:1fr 1fr;gap:10px 24px;padding:16px;border-bottom:2px solid #111}
 .head b{display:inline-block;min-width:118px}
 table{width:100%;border-collapse:collapse} th,td{border:1px solid #111;padding:8px 10px;text-align:left}
 th{background:#dbe8fb} td:first-child,th:first-child{width:44px;text-align:center}
 .na{color:#888} .block{padding:14px 16px;border-top:2px solid #111} .block h2{font-size:13px;margin:0 0 6px;text-transform:uppercase;letter-spacing:.04em}
 .sig{display:flex;gap:24px;align-items:flex-end;flex-wrap:wrap} .sig img{max-width:360px;max-height:140px;border-bottom:1px solid #111}
 .photo img{max-width:240px;max-height:320px;border:1px solid #ccc} .meta{color:#555;font-size:12px}
 .print{display:block;margin:0 auto 16px;padding:8px 18px;font:inherit;cursor:pointer}
 @media print{.print{display:none} body{padding:0}}
</style></head><body>
<button class="print" onclick="print()">Print or save as PDF</button>
<div class="sheet">
 <h1>MEASUREMENTS &amp; CONSENT FORM</h1>
 <div class="head">
  <div><b>Name:</b> ${esc(c.name)}</div><div><b>Order number:</b> ${esc(order.reference)}</div>
  <div><b>Exact weight:</b> ${c.weight === undefined ? '—' : `${esc(c.weight)} ${esc(c.weightUnit || 'lb')}`}</div><div><b>Exact height:</b> ${esc(height || '—')}</div>
  <div><b>Product:</b> ${esc(item.title)}${item.color ? ` · ${esc(item.color)}` : ''}</div><div><b>Quantity:</b> ${esc(item.quantity)}</div>
 </div>
 <table><thead><tr><th>#</th><th>Body parts</th><th>Customer's size in ${unit === 'cm' ? 'centimetres' : 'inches'}</th></tr></thead><tbody>${rows}</tbody></table>
 <div class="block"><h2>Customer's comments &amp; suggestions</h2>${custom.note ? esc(custom.note) : '<span class="na">None</span>'}</div>
 <div class="block photo"><h2>Front photo</h2>${c.photo ? `<img src="/api/admin/consents/${esc(c.photo)}" alt="The customer's front photo">` : '<span class="na">Not provided</span>'}</div>
 <div class="block"><h2>Terms agreed to</h2>${esc(c.terms)}${c.lang === 'es' ? '<p class="meta">Shown to the customer in Spanish.</p>' : ''}</div>
 <div class="block sig"><div><h2>Signature</h2><img src="/api/admin/consents/${esc(c.signature)}" alt="The customer's signature"></div>
  <div class="meta">Signed by ${esc(c.name)}<br>${esc(when)}<br>From ${esc(c.ip || 'unknown address')}<br>${esc(c.agent || '')}</div></div>
</div></body></html>`);
});
