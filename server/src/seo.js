/**
 * Search engines (Dec 2026): the site-ownership codes Google Search Console
 * and Bing Webmaster Tools ask for, and IndexNow -- telling Bing (and Yandex,
 * Seznam, Naver) the moment a page is added or changed, instead of waiting for
 * a crawl. Google does not take IndexNow; it reads the sitemap.
 *
 * Settings in DATA_DIR/seo.json (never in git): { google, bing, indexNowKey,
 * lastPing }. The codes are not secrets -- they are printed in every page's
 * <head> -- so they are shown in full in the admin.
 *
 * IndexNow proves the site is ours with a key file at the site's root,
 * https://tecbro.co/<key>.txt, which the web app passes here
 * (next.config.mjs rewrite -> GET /api/seo/indexnow/:key).
 */
import { Router } from 'express';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { randomBytes } from 'node:crypto';
import { DATA_DIR, db } from './db.js';
import { requireAdmin } from './auth.js';

const FILE = resolve(DATA_DIR, 'seo.json');
const site = () => (process.env.PUBLIC_WEB_URL || 'http://127.0.0.1:3000').replace(/\/$/, '');
const INDEXNOW = process.env.INDEXNOW_URL || 'https://api.indexnow.org/indexnow';

function read() {
  let s = {};
  try { if (existsSync(FILE)) s = JSON.parse(readFileSync(FILE, 'utf8')); } catch { s = {}; }
  if (!/^[a-f0-9]{32}$/.test(s.indexNowKey || '')) {
    s.indexNowKey = randomBytes(16).toString('hex');
    write(s);
  }
  return s;
}
function write(s) { writeFileSync(FILE, JSON.stringify(s, null, 2), { mode: 0o600 }); }

/** "<meta name="google-site-verification" content="abc" />" or "abc" -> "abc" */
function codeFrom(v) {
  const s = String(v || '').trim();
  const m = s.match(/content=["']([^"']+)["']/i);
  const code = (m ? m[1] : s).trim();
  if (code && !/^[\w\-.=+/]{6,200}$/.test(code)) throw new Error('That does not look like a verification code. Paste the whole <meta …> line or just the code inside content="…".');
  return code;
}

/* ------------------------------------------------------------ IndexNow */

/** tell Bing & co. about these page addresses (up to 10,000 at once) */
export async function pingIndexNow(urls) {
  const list = [...new Set(urls)].filter(u => u.startsWith(site()));
  if (!list.length || !/^https:\/\//.test(site())) return { skipped: true };   // only for the real, public site
  const s = read();
  const res = await fetch(INDEXNOW, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify({ host: new URL(site()).host, key: s.indexNowKey, keyLocation: `${site()}/${s.indexNowKey}.txt`, urlList: list.slice(0, 10000) }),
    signal: AbortSignal.timeout(15000),
  });
  const result = { at: new Date().toISOString(), count: list.length, status: res.status };
  write({ ...read(), lastPing: result });
  if (res.status >= 400) throw new Error(`IndexNow answered ${res.status}`);
  return result;
}

/** a product's English and Spanish pages, after it is added or changed in the admin */
export function pingProduct(id) {
  const row = db.prepare('SELECT slug, published FROM products WHERE id = ?').get(Number(id));
  if (!row) return;
  const p = `/product/${row.slug}`;
  pingIndexNow([`${site()}${p}`, `${site()}/es${p}`, `${site()}/shop`]).catch(err => console.warn('IndexNow:', err.message));
}

/** every address in the sitemap */
async function sitemapUrls() {
  const res = await fetch(`${process.env.WEB_INTERNAL_URL || 'http://127.0.0.1:3000'}/sitemap.xml`, { signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`The sitemap answered ${res.status}`);
  return [...(await res.text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);
}

/** Google can need several codes at once (Search Console, Merchant Center): one per line */
const googleCodes = v => [...new Set((Array.isArray(v) ? v : String(v || '').split(/[\n,]+|(?=<meta)/))
  .map(codeFrom).filter(Boolean))];

/* -------------------------------------------------------------- routes */

export const seoPublicRouter = Router();

/* the codes for every page's <head> (web: app/[lang]/layout.jsx) */
seoPublicRouter.get('/seo/verification', (req, res) => {
  const s = read();
  res.set('Cache-Control', 'public, max-age=60');
  const google = googleCodes(s.google || []);
  res.json({ google: google.length ? google : null, bing: s.bing || null });
});

/* the IndexNow key file, https://tecbro.co/<key>.txt */
seoPublicRouter.get('/seo/indexnow/:key', (req, res) => {
  const { indexNowKey } = read();
  if (req.params.key !== indexNowKey) return res.status(404).type('text/plain').send('Not found');
  res.type('text/plain').send(indexNowKey);
});

export const seoAdminRouter = Router();
seoAdminRouter.use(requireAdmin);

const view = s => ({
  google: googleCodes(s.google || []).join('\n'), bing: s.bing || '', lastPing: s.lastPing || null,
  site: site(), sitemap: `${site()}/sitemap.xml`, feed: `${site()}/feeds/google-products.xml`,
  robots: `${site()}/robots.txt`, keyFile: `${site()}/${s.indexNowKey}.txt`,
});

seoAdminRouter.get('/', (req, res) => res.json(view(read())));

seoAdminRouter.put('/', (req, res) => {
  const s = read();
  try {
    if ('google' in (req.body || {})) s.google = googleCodes(req.body.google);
    if ('bing' in (req.body || {})) s.bing = codeFrom(req.body.bing);
  } catch (err) { return res.status(400).json({ error: err.message }); }
  write(s);
  res.json(view(s));
});

/* every page in the sitemap to Bing & co. now */
seoAdminRouter.post('/indexnow', async (req, res) => {
  try {
    const urls = await sitemapUrls();
    const r = await pingIndexNow(urls);
    res.json({ ...r, ...view(read()) });
  } catch (err) { res.status(502).json({ error: err.message }); }
});
