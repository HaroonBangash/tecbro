/** Email campaigns: the admin's routes, and the two public ones an email needs (its pictures, unsubscribing). See campaigns.js. */
import { Router } from 'express';
import sharp from 'sharp';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve, join, sep } from 'node:path';
import { requireAdmin } from '../auth.js';
import { DATA_DIR, UPLOAD_DIR } from '../db.js';
import { settings, connected } from '../outreach/store.js';
import {
  DAILY_CAP, cleanCampaign, listCampaigns, getCampaign, createCampaign, saveCampaign, copyCampaign, deleteCampaign,
  audienceCounts, recipients, renderCampaign, sendTest, startSending, pauseSending, resumeSending,
  sentToday, defaultMailbox, emailForToken, optOut,
} from '../campaigns.js';

export const campaignsAdminRouter = Router();
campaignsAdminRouter.use(requireAdmin);

const boxes = () => connected(settings()).map(m => m.address);
const fail = (res, err) => res.status(400).json({ error: err.message || 'Something went wrong' });

campaignsAdminRouter.get('/', (req, res) => {
  res.json({ campaigns: listCampaigns(), counts: audienceCounts(), mailboxes: boxes(), defaultMailbox: defaultMailbox(), dailyCap: DAILY_CAP, sentToday: sentToday() });
});
campaignsAdminRouter.post('/', (req, res) => res.status(201).json(createCampaign(String(req.body?.template || 'blank'))));
campaignsAdminRouter.get('/:id', (req, res) => {
  const c = getCampaign(req.params.id);
  if (!c) return res.status(404).json({ error: 'No such campaign' });
  res.json(c);
});
campaignsAdminRouter.put('/:id', (req, res) => {
  try {
    const c = saveCampaign(req.params.id, req.body || {});
    if (!c) return res.status(404).json({ error: 'No such campaign' });
    res.json(c);
  } catch (err) { fail(res, err); }
});
campaignsAdminRouter.delete('/:id', (req, res) => {
  try { res.json({ ok: deleteCampaign(req.params.id) }); } catch (err) { fail(res, err); }
});
campaignsAdminRouter.post('/:id/copy', (req, res) => {
  const c = copyCampaign(req.params.id);
  if (!c) return res.status(404).json({ error: 'No such campaign' });
  res.status(201).json(c);
});

/* the email as it would arrive, from what is on the admin's screen (saved or not) */
campaignsAdminRouter.post('/preview', (req, res) => {
  const base = /^https?:\/\/[a-z0-9.:-]+$/i.test(String(req.body?.base || '')) ? req.body.base : undefined;
  const { subject, html } = renderCampaign(cleanCampaign(req.body?.campaign || {}), { email: '', name: 'Alex' }, base ? { base } : undefined);
  res.json({ subject, html });
});
/* who it would go to */
campaignsAdminRouter.post('/audience', (req, res) => {
  const { list, skipped } = recipients(req.body?.audience || {});
  res.json({ total: list.length, skipped, sample: list.slice(0, 8).map(p => p.email) });
});

campaignsAdminRouter.post('/:id/test', async (req, res) => {
  try { res.json(await sendTest(req.params.id, req.body?.to)); }
  catch (err) { res.status(400).json({ error: err.response || err.responseText || err.message }); }
});
campaignsAdminRouter.post('/:id/send', (req, res) => {
  try { res.json(startSending(req.params.id)); } catch (err) { fail(res, err); }
});
campaignsAdminRouter.post('/:id/pause', (req, res) => res.json(pauseSending(req.params.id, 'Paused by you.')));
campaignsAdminRouter.post('/:id/resume', (req, res) => res.json(resumeSending(req.params.id)));
campaignsAdminRouter.get('/:id/sends', (req, res) => {
  const c = getCampaign(req.params.id);
  if (!c) return res.status(404).json({ error: 'No such campaign' });
  res.json({ progress: c.progress, status: c.status, error: c.error });
});

/* ------------------------------------------------------------- public */
export const campaignsPublicRouter = Router();

/**
 * A picture for an email, as JPEG: the shop's photos are WebP, which Outlook
 * and older mail apps do not show. `src` is a picture as the shop stores it
 * ("uploads/x.webp", "about/x.webp", or a product photo's bare name); only
 * the widths the emails use are made. Kept on disk once made.
 */
const WIDTHS = [560, 1200];
const IMG_CACHE = resolve(DATA_DIR, 'mail-img');
const PUBLIC_IMG = resolve(import.meta.dirname, '../../../web/public/img');
mkdirSync(IMG_CACHE, { recursive: true });
function sourceFile(src) {
  const s = String(src || '').replace(/\\/g, '/').replace(/^\/+/, '');
  if (!s || s.includes('..') || /^https?:/i.test(s)) return null;
  const inside = (root, rel) => { const p = resolve(root, rel); return p.startsWith(root + sep) && existsSync(p) ? p : null; };
  if (s.startsWith('uploads/')) return inside(UPLOAD_DIR, s.slice(8));
  if (s.includes('/')) return inside(PUBLIC_IMG, s);
  return inside(PUBLIC_IMG, `products/${s}${/\.\w{3,4}$/.test(s) ? '' : '.webp'}`);
}
campaignsPublicRouter.get('/mail/img', async (req, res) => {
  const w = WIDTHS.includes(Number(req.query.w)) ? Number(req.query.w) : 1200;
  /* fit=wide: a banner, 2:1, cut to its most interesting part (the outreach spotlight's trade photo) */
  const wide = req.query.fit === 'wide' && w === 1200;
  const file = sourceFile(req.query.src);
  if (!file) return res.status(404).end();
  const cached = join(IMG_CACHE, `${createHash('md5').update(`${file}|${w}|v2${wide ? '|wide' : ''}`).digest('hex')}.jpg`);
  try {
    if (!existsSync(cached)) {
      writeFileSync(cached, await sharp(file).rotate().resize(wide ? { width: 1200, height: 600, fit: 'cover', position: 'attention' } : w === 560
        ? { width: 560, height: 700, fit: 'contain', background: '#ffffff' }     // product tiles: all one shape (4:5), so the rows line up
        : { width: w, withoutEnlargement: true })
        .flatten({ background: '#ffffff' }).jpeg({ quality: 84, mozjpeg: true }).toBuffer());
    }
    res.set('Cache-Control', 'public, max-age=31536000, immutable').type('jpeg').send(readFileSync(cached));
  } catch { res.status(404).end(); }
});

/* The link shows a button rather than unsubscribing on sight: mail filters
   open every link in an email to check it, and would unsubscribe everyone. A
   mail app's own "Unsubscribe" (List-Unsubscribe-Post) posts straight here. */
const page = (title, body) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${title} · Tecbro</title>
<style>body{margin:0;font-family:Arial,Helvetica,sans-serif;background:#f2f2f2;color:#111;display:grid;place-items:center;min-height:100vh}main{background:#fff;border-radius:14px;padding:36px 32px;max-width:420px;margin:16px;text-align:center}h1{font-size:22px;margin:0 0 10px}p{color:#555;line-height:1.5;margin:0 0 20px}button{background:#f07a2c;color:#fff;border:0;border-radius:999px;padding:13px 28px;font-size:15px;font-weight:bold;cursor:pointer}a{color:#f07a2c}</style></head><body><main>${body}</main></body></html>`;
campaignsPublicRouter.get('/mail/unsubscribe/:token', (req, res) => {
  if (req.params.token === 'preview') return res.send(page('Unsubscribe', '<h1>This is the preview</h1><p>In the real email this link is the reader&rsquo;s own unsubscribe link.</p>'));
  const email = emailForToken(req.params.token);
  if (!email) return res.status(404).send(page('Link not found', '<h1>This link is not valid</h1><p>Reply to the email and we will take you off the list.</p>'));
  res.send(page('Unsubscribe', `<h1>Stop emails from Tecbro?</h1><p>We will not send offers or news to <b>${email.replace(/[<>&"]/g, '')}</b> again. Emails about your orders still arrive.</p><form method="post"><button type="submit">Unsubscribe</button></form>`));
});
campaignsPublicRouter.post('/mail/unsubscribe/:token', (req, res) => {
  const email = emailForToken(req.params.token);
  if (!email) return res.status(404).send(page('Link not found', '<h1>This link is not valid</h1>'));
  optOut(email);
  res.send(page('Unsubscribed', '<h1>You are unsubscribed</h1><p>You will not get offers or news from us again. <a href="/">Back to the shop</a></p>'));
});
