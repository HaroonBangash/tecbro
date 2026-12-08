/** Read-only endpoints the storefront uses. */
import { Router } from 'express';
import { getRates } from '../rates.js';
import multer from 'multer';
import { randomBytes } from 'node:crypto';
import { openSync, readSync, closeSync, unlinkSync, readdirSync, statSync, renameSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  db, ENQUIRY_DIR, getProducts, getProduct, getCategories,
  getAllContent, getContent, getArticles, getArticle,
} from '../db.js';
import { tr } from '../i18n.js';

export const publicRouter = Router();

/**
 * The new arrivals: the slugs listed in `home.newArrivals.products`, in the
 * shop's chosen order. They lead the homepage's New Arrivals row and, under
 * "Default sorting", the top of every listing they appear in -- the shop,
 * each category, search, job and size filters -- and "More from" on a
 * product page. Edit the list in the admin (Content > home.newArrivals);
 * empty it and listings go back to plain A-Z.
 */
const spotlight = () => {
  const list = getContent('home.newArrivals')?.products;
  return new Map((Array.isArray(list) ? list : []).map((slug, i) => [slug, i]));
};
/** new arrivals first, in their listed order; the rest by `then` */
function spotlightFirst(items, then = () => 0) {
  const rank = spotlight();
  const at = p => (rank.has(p.slug) ? rank.get(p.slug) : Infinity);
  return items.sort((a, b) => (at(a) - at(b)) || then(a, b));
}
const byName = (a, b) => a.title.localeCompare(b.title);

/**
 * The shop's own order, page by page (admin › Product order, Dec 2026):
 * `shop.order` holds a list of product slugs for each listing --
 *   shop              the shop page (and its search, job and size filters)
 *   sale              the sale page
 *   category:<slug>   a category page, and "More from" on its product pages
 * Under "Default sorting" a listing with a list follows it exactly, first to
 * last; a product not in the list yet (added since) comes after, in the
 * automatic order (new arrivals, then A-Z). No list: the automatic order.
 * A shopper's own sort (price, name, warmth) still wins.
 */
const ORDER_KEY = /^(shop|sale|category:[a-z0-9-]+)$/;
function listingOrder(items, key, then = byName) {
  spotlightFirst(items, then);
  const list = key && ORDER_KEY.test(key) ? getContent('shop.order')?.[key] : null;
  if (!Array.isArray(list) || !list.length) return items;
  const rank = new Map(list.map((slug, i) => [slug, i]));
  const at = p => (rank.has(p.slug) ? rank.get(p.slug) : Infinity);
  return items.sort((a, b) => at(a) - at(b));   // stable: the rest keep the automatic order
}

publicRouter.get('/content', (req, res) => {
  res.json(getAllContent());
});

/* the rates for showing prices in another currency (prices stay USD) */
publicRouter.get('/rates', async (req, res) => {
  res.set('Cache-Control', 'public, max-age=900');
  res.json(await getRates());
});

publicRouter.get('/content/:key', (req, res) => {
  const value = getContent(req.params.key);
  if (value === null) return res.status(404).json({ error: 'No such content block' });
  res.json(value);
});

publicRouter.get('/categories', (req, res) => {
  res.json(getCategories());
});

publicRouter.get('/products', (req, res) => {
  const { category, featured, search, job, size, sort, limit, ids, order } = req.query;
  /* On a Spanish page a search matches the Spanish too ("guantes", "overol")
     as well as the English, accents optional: each word has to be found in
     the name, line, SKU, tagline or category, in either language. */
  const spanish = req.lang && search;
  let items = getProducts({
    category: category || undefined,
    featured: featured === '1' || featured === 'true',
    search: spanish ? undefined : search || undefined,
  });
  if (spanish) {
    const plain = x => String(x || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
    const words = plain(search).trim().split(/\s+/).filter(Boolean).slice(0, 8);
    items = items.filter(p => {
      const hay = plain([p.name, p.line, p.sku, p.tagline, p.categoryName,
        tr(p.name, req.lang), tr(p.tagline, req.lang), tr(p.categoryName, req.lang)].join(' '));
      return words.every(w => hay.includes(w));
    });
  }

  // The wishlist and compare tray live in the visitor's browser as bare ids, so
  // they ask for exactly those products rather than pulling the whole catalogue
  // and filtering in the page. Order follows the ids as given, which is the
  // order the visitor added them in.
  if (ids !== undefined) {
    const wanted = String(ids).split(',').map(Number).filter(Number.isFinite).slice(0, 50);
    const byId = new Map(items.map(p => [p.id, p]));
    items = wanted.map(id => byId.get(id)).filter(Boolean);
  }

  if (job) items = items.filter(p => p.jobs.includes(job));
  if (size) items = items.filter(p => p.sizes.includes(size));

  switch (sort) {
    case 'price-asc': items.sort((a, b) => a.minPrice - b.minPrice); break;
    case 'price-desc': items.sort((a, b) => b.maxPrice - a.maxPrice); break;
    case 'name': items.sort(byName); break;
    case 'new': listingOrder(items, String(order || '')); break;   // "Default sorting" on the listings
    case 'warmth': items.sort((a, b) => b.warmth - a.warmth); break;
    default: break;                                    // catalogue order
  }

  const total = items.length;
  if (limit) items = items.slice(0, Number(limit));
  res.json({ total, items });
});

publicRouter.get('/products/:slug', (req, res) => {
  const product = getProduct(req.params.slug);
  if (!product) return res.status(404).json({ error: 'No such product' });

  const related = listingOrder(getProducts({ category: product.category })
    .filter(p => p.id !== product.id), `category:${product.category}`, () => 0)
    .slice(0, 4);
  res.json({ ...product, related });
});

publicRouter.get('/journal', (req, res) => {
  res.json(getArticles({ limit: req.query.limit }));
});

publicRouter.get('/journal/:slug', (req, res) => {
  const article = getArticle(req.params.slug);
  if (!article) return res.status(404).json({ error: 'No such article' });
  /* "Keep reading": articles on the same subject first, then the newest */
  const others = getArticles().filter(a => a.slug !== article.slug);
  const more = [...others.filter(a => a.category === article.category), ...others.filter(a => a.category !== article.category)].slice(0, 3);
  res.json({ ...article, more });
});

/* ---------------------------------------------------- enquiry attachments
   The bulk order form may attach one file: a purchase order, a size list, a
   logo. Anyone can post this form, so the file is treated as hostile:
   - one file, 8MB at most, and only JPG, PNG, WebP or PDF -- judged by the
     file's first bytes, not its name or the type the browser claims;
   - saved under a random name in ENQUIRY_DIR, which is not served publicly;
     only a signed-in admin can download it, from the Messages inbox;
   - at most 10 files an hour from one address, and 500MB stored in all. */
const ATTACH_MAX = 8 * 1024 * 1024;
const ATTACH_TYPES = [
  { ext: '.pdf', test: b => b.subarray(0, 5).toString('latin1') === '%PDF-' },
  { ext: '.png', test: b => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  { ext: '.jpg', test: b => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { ext: '.webp', test: b => b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP' },
];
export const ATTACH_ERROR = 'Attach a PDF or an image (JPG, PNG or WebP) up to 8MB.';
const STORE_CAP = 500 * 1024 * 1024;
const recent = new Map();   // address -> upload times in the last hour

const attach = multer({
  storage: multer.diskStorage({
    destination: ENQUIRY_DIR,
    filename: (req, file, cb) => cb(null, `${Date.now()}-${randomBytes(8).toString('hex')}.upload`),
  }),
  limits: { fileSize: ATTACH_MAX, files: 1, fields: 20 },
  fileFilter: (req, file, cb) => {
    const ok = /\.(pdf|jpe?g|png|webp)$/i.test(file.originalname)
      && /^(application\/pdf|image\/(jpeg|png|webp))$/.test(file.mimetype);
    cb(ok ? null : new Error(ATTACH_ERROR), ok);
  },
});

function sniff(path) {
  const fd = openSync(path, 'r');
  try { const b = Buffer.alloc(16); readSync(fd, b, 0, 16, 0); return ATTACH_TYPES.find(t => t.test(b)) || null; }
  finally { closeSync(fd); }
}
const storedBytes = () => readdirSync(ENQUIRY_DIR).reduce((n, f) => {
  try { return n + statSync(resolve(ENQUIRY_DIR, f)).size; } catch { return n; }
}, 0);

/* contact form, bulk enquiries and newsletter all land in the admin panel */
publicRouter.post('/messages', attach.single('file'), (req, res) => {
  const file = req.file;
  const drop = () => { if (file) try { unlinkSync(file.path); } catch { /* already gone */ } };

  const { name, email, subject, body } = req.body || {};
  if (!name || !email || !body) {
    drop();
    return res.status(400).json({ error: 'Name, email and message are all required.' });
  }
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    drop();
    return res.status(400).json({ error: 'That email address does not look right.' });
  }

  let stored = '', original = '';
  if (file) {
    const who = String(req.headers['x-forwarded-for'] || req.ip || '').split(',')[0].trim();
    const hour = Date.now() - 3600e3;
    const times = (recent.get(who) || []).filter(t => t > hour);
    const type = sniff(file.path);
    if (!type) { drop(); return res.status(400).json({ error: ATTACH_ERROR }); }
    if (times.length >= 10) { drop(); return res.status(429).json({ error: 'Too many files sent from here in the last hour. Email the file to us instead.' }); }
    if (storedBytes() > STORE_CAP) { drop(); return res.status(503).json({ error: 'We cannot take files right now. Send the enquiry without it and email the file.' }); }
    recent.set(who, [...times, Date.now()]);
    // named for what the file actually is
    stored = file.filename.replace(/\.upload$/, type.ext);
    try { renameSync(file.path, resolve(ENQUIRY_DIR, stored)); }
    catch { drop(); return res.status(500).json({ error: 'That file could not be saved.' }); }
    original = String(file.originalname).replace(/[^\w.\- ()]+/g, '_').slice(0, 120);
  }

  db.prepare('INSERT INTO messages (name, email, subject, body, attachment, attachment_name) VALUES (?, ?, ?, ?, ?, ?)')
    .run(String(name).slice(0, 120), String(email).slice(0, 160),
         String(subject || '').slice(0, 200),
         String(body).replace(/\r\n?/g, '\n').slice(0, 5000),   // a multipart form sends CRLF line ends
         stored, original);
  res.status(201).json({ ok: true });
});

publicRouter.post('/subscribe', (req, res) => {
  const email = String(req.body?.email || '').toLowerCase().trim();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    return res.status(400).json({ error: 'Enter a valid email address.' });
  }
  db.prepare('INSERT INTO subscribers (email) VALUES (?) ON CONFLICT(email) DO NOTHING').run(email);
  res.status(201).json({ ok: true });
});
