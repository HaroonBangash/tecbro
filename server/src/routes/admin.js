/** Everything behind the /admin login: products, content, journal, orders, uploads. */
import { Router } from 'express';
import { extname, resolve } from 'node:path';
import { unlinkSync } from 'node:fs';
import multer from 'multer';
import { optimiseUpload } from '../photo-upload.js';
import bcrypt from 'bcryptjs';
import {
  db, UPLOAD_DIR, ENQUIRY_DIR, getProducts, getProduct, getCategories,
  getAllContent, getContent, setContent, getArticles, getArticle, sortSizes, validPercent,
} from '../db.js';
import { login, logout, userFor, requireAdmin, COOKIE, cookieOptions } from '../auth.js';
import { queueOrderEmail, sendOrderEmail } from '../order-emails.js';
import { cleanShipment, numberWarning, shipmentOf } from '../carriers.js';
import { stampShipped } from '../returns.js';
import { cleanQuantity, stockForStatus } from '../stock.js';
import { alertStatus, saveAlertSettings, sendTestAlert } from '../alerts.js';
import { veeqoSettings, saveVeeqo, disconnectVeeqo } from '../veeqo.js';
import { careQr, careUrl } from '../care-qr.js';
import { pingProduct } from '../seo.js';

export const adminRouter = Router();

/* ------------------------------------------------------------------ auth */
adminRouter.post('/login', (req, res) => {
  const session = login(req.body?.email, req.body?.password);
  if (!session) return res.status(401).json({ error: 'Wrong email or password.' });
  res.cookie(COOKIE, session.token, cookieOptions());
  res.json({ user: session.user });
});

adminRouter.post('/logout', (req, res) => {
  logout(req.cookies?.[COOKIE]);
  res.clearCookie(COOKIE, { path: '/' });
  res.json({ ok: true });
});

adminRouter.get('/me', (req, res) => {
  const user = userFor(req.cookies?.[COOKIE]);
  if (!user) return res.status(401).json({ error: 'Not signed in' });
  res.json({ user });
});

adminRouter.post('/password', requireAdmin, (req, res) => {
  const { current, next } = req.body || {};
  const row = db.prepare('SELECT password FROM users WHERE id = ?').get(req.user.id);
  if (!bcrypt.compareSync(String(current || ''), row.password)) {
    return res.status(400).json({ error: 'Current password is wrong.' });
  }
  if (String(next || '').length < 8) {
    return res.status(400).json({ error: 'New password must be at least 8 characters.' });
  }
  db.prepare('UPDATE users SET password = ? WHERE id = ?').run(bcrypt.hashSync(next, 10), req.user.id);
  db.prepare('DELETE FROM sessions WHERE user_id = ? AND token != ?')
    .run(req.user.id, req.cookies[COOKIE]);   // sign other devices out
  res.json({ ok: true });
});

/* everything below requires a session */
adminRouter.use(requireAdmin);

/* --------------------------------------------------------------- summary */
adminRouter.get('/summary', (req, res) => {
  const one = (sql, ...a) => db.prepare(sql).get(...a);
  res.json({
    products: one('SELECT COUNT(*) n FROM products').n,
    published: one('SELECT COUNT(*) n FROM products WHERE published = 1').n,
    variants: one('SELECT COUNT(*) n FROM variants').n,
    outOfStock: one('SELECT COUNT(*) n FROM variants WHERE in_stock = 0 OR quantity = 0').n,
    articles: one('SELECT COUNT(*) n FROM articles').n,
    orders: one('SELECT COUNT(*) n FROM orders').n,
    pendingOrders: one("SELECT COUNT(*) n FROM orders WHERE status = 'pending'").n,
    revenue: one("SELECT COALESCE(SUM(total),0) t FROM orders WHERE status != 'cancelled'").t,
    messages: one('SELECT COUNT(*) n FROM messages WHERE handled = 0').n,
    pendingReviews: one("SELECT COUNT(*) n FROM reviews WHERE status = 'pending'").n,
    subscribers: one('SELECT COUNT(*) n FROM subscribers').n,
    recentOrders: db.prepare(`
      SELECT reference, first_name, last_name, total, status, created_at
      FROM orders ORDER BY created_at DESC LIMIT 6`).all(),
    /* where every order stands right now, for the dashboard's "orders to fulfil" */
    byStatus: Object.fromEntries(db.prepare('SELECT status, COUNT(*) n FROM orders GROUP BY status').all().map(r => [r.status, r.n])),
  });
});

/* ------------------------------------------------- notifications (alerts.js)
   who is emailed about new orders and reviews */
adminRouter.get('/alerts', (req, res) => res.json(alertStatus()));
adminRouter.put('/alerts', (req, res) => {
  const out = saveAlertSettings(req.body || {});
  if (out.error) return res.status(400).json({ error: out.error });
  res.json(alertStatus());
});
adminRouter.post('/alerts/test', async (req, res) => {
  const list = alertStatus().emails;
  if (!list.length) return res.status(400).json({ error: 'Add an address and save first.' });
  const out = await sendTestAlert(list);
  if (out.error) return res.status(502).json({ error: out.error });
  res.json({ ok: true, to: out.to });
});

/* ------------------------------------------------------ Veeqo (veeqo.js)
   the API key (checked with Veeqo, never sent back), the store and warehouse */
adminRouter.get('/veeqo', (req, res) => res.json(veeqoSettings()));
adminRouter.put('/veeqo', async (req, res) => {
  try { res.json(await saveVeeqo(req.body || {})); }
  catch (err) { res.status(400).json({ error: err.message }); }
});
adminRouter.delete('/veeqo', (req, res) => res.json(disconnectVeeqo()));

/* ------------------------------------------- care-label QR codes (care-qr.js)
   the link and the code for one product's care page; ?format=png for a PNG,
   &download=1 to save it as a file */
adminRouter.get('/care-qr/:slug', async (req, res) => {
  const product = getProduct(req.params.slug, { includeUnpublished: true });
  if (!product) return res.status(404).json({ error: 'No such product' });
  if (req.query.format === 'link') return res.json({ url: careUrl(product.slug) });
  const png = req.query.format === 'png';
  try {
    const out = await careQr(product.slug, png ? 'png' : 'svg', req.query.width);
    if (req.query.download) res.attachment(`care-qr-${product.slug}.${png ? 'png' : 'svg'}`);
    res.type(out.type).set('Cache-Control', 'no-store').send(out.body);
  } catch (err) { res.status(500).json({ error: 'Could not make the QR code: ' + err.message }); }
});

/* the small counts beside the admin menu: reviews waiting, paid orders not yet shipped */
adminRouter.get('/badges', (req, res) => {
  const one = sql => db.prepare(sql).get().n;
  res.json({
    reviews: one("SELECT COUNT(*) n FROM reviews WHERE status = 'pending'"),
    orders: one("SELECT COUNT(*) n FROM orders WHERE status = 'processing'"),
  });
});

/* -------------------------------------------------------------- products */
/* the admin sees every size's count (stock.js): quantity, null while not
   counted; and inStock is the tick box itself, not "can be bought" as the
   shop has it -- a size sold down to 0 must not be saved back switched off */
function withQuantities(products) {
  const q = new Map(db.prepare('SELECT id, quantity, in_stock FROM variants').all().map(v => [v.id, v]));
  for (const p of products) for (const v of p?.variants || []) {
    const row = q.get(v.id);
    v.quantity = row?.quantity ?? null;
    v.inStock = !!row?.in_stock;
  }
  return products;
}
const adminProduct = id => withQuantities([getProduct(id, { includeUnpublished: true })])[0];

adminRouter.get('/products', (req, res) => {
  res.json(withQuantities(getProducts({ includeUnpublished: true, search: req.query.search || undefined })));
});

adminRouter.get('/products/:id', (req, res) => {
  const product = adminProduct(Number(req.params.id));
  if (!product) return res.status(404).json({ error: 'No such product' });
  res.json(product);
});

const PRODUCT_JSON = ['description', 'features', 'specs', 'images', 'sizes', 'colors', 'jobs'];

function productColumns(body) {
  const cat = body.category
    ? db.prepare('SELECT id FROM categories WHERE slug = ?').get(body.category)
    : null;
  return {
    slug: String(body.slug || '').trim(),
    sku: String(body.sku || '').trim(),
    line: String(body.line || ''),
    name: String(body.name || '').trim(),
    category_id: cat ? cat.id : null,
    tagline: String(body.tagline || ''),
    description: JSON.stringify(body.description || []),
    features: JSON.stringify(body.features || []),
    specs: JSON.stringify(body.specs || []),
    images: JSON.stringify(body.images || []),
    sizes: JSON.stringify(sortSizes(body.sizes || [])),
    colors: JSON.stringify(body.colors || []),
    jobs: JSON.stringify(body.jobs || []),
    rating: String(body.rating || ''),
    warmth: Number(body.warmth) || 0,
    badge: String(body.badge || ''),
    featured: body.featured ? 1 : 0,
    published: body.published === false ? 0 : 1,
    position: Number(body.position) || 0,
    /* a custom size: the largest size's price plus this; empty or 0, no extra
       (the old fixed custom_price is retired: scripts/custom-extra.mjs) */
    custom_extra: Number(body.customExtra) > 0 ? Math.round(Number(body.customExtra) * 100) / 100 : null,
    custom_price: null,
  };
}


/**
 * A product's place in the sale, from its own admin page (Dec 2026): `sale`
 * in the product form is { on, percent } -- on, the product is in the
 * `shop.sale` list at that discount (a whole number, 1-90); off, it is out.
 * A product whose slug changes keeps its place under the new slug, and a
 * deleted product leaves the list. The sale's name and end date stay as
 * they are. Returns an error message, or null.
 */
function saleCheck(sale) {
  if (!sale || typeof sale !== 'object' || !sale.on) return null;
  return validPercent(sale.percent) ? null : 'The sale discount must be a whole number from 1 to 90 (percent).';
}
function setProductSale(oldSlug, slug, sale) {
  const blk = { title: 'Sale', ...(getContent('shop.sale') || {}) };
  const products = [...new Set((blk.products || []).filter(Boolean))];
  const percents = { ...(blk.percents && typeof blk.percents === 'object' ? blk.percents : {}) };
  const was = products.includes(oldSlug);
  const wasPct = percents[oldSlug];
  const out = products.filter(x => x !== oldSlug && x !== slug);
  delete percents[oldSlug]; delete percents[slug];
  if (sale && typeof sale === 'object') {
    if (sale.on) { out.push(slug); percents[slug] = validPercent(sale.percent); }
  } else if (was && slug) {            // no sale in the form: keep it as it was, under the new slug
    out.push(slug);
    if (wasPct !== undefined) percents[slug] = wasPct;
  }
  const before = blk.percents && typeof blk.percents === 'object' ? blk.percents : {};
  if (JSON.stringify(out) === JSON.stringify(products) && JSON.stringify(percents) === JSON.stringify(before)) return;   // nothing changed
  setContent('shop.sale', { ...blk, products: out, percents });
}

adminRouter.post('/products', (req, res) => {
  const cols = productColumns(req.body || {});
  if (!cols.slug || !cols.name || !cols.sku) {
    return res.status(400).json({ error: 'Slug, name and SKU are all required.' });
  }
  if (db.prepare('SELECT 1 FROM products WHERE slug = ? OR sku = ?').get(cols.slug, cols.sku)) {
    return res.status(409).json({ error: 'A product with that slug or SKU already exists.' });
  }
  const saleError = saleCheck(req.body?.sale);
  if (saleError) return res.status(400).json({ error: saleError });
  const keys = Object.keys(cols);
  const info = db.prepare(
    `INSERT INTO products (${keys.join(',')}) VALUES (${keys.map(() => '?').join(',')})`
  ).run(...keys.map(k => cols[k]));
  if (req.body?.sale) setProductSale(cols.slug, cols.slug, req.body.sale);
  pingProduct(Number(info.lastInsertRowid));   // Bing & co. hear of it now (seo.js)
  res.status(201).json(adminProduct(Number(info.lastInsertRowid)));
});

adminRouter.put('/products/:id', (req, res) => {
  const id = Number(req.params.id);
  if (!db.prepare('SELECT 1 FROM products WHERE id = ?').get(id)) {
    return res.status(404).json({ error: 'No such product' });
  }
  const cols = productColumns(req.body || {});
  if (!cols.slug || !cols.name || !cols.sku) {
    return res.status(400).json({ error: 'Slug, name and SKU are all required.' });
  }
  const clash = db.prepare('SELECT id FROM products WHERE (slug = ? OR sku = ?) AND id != ?')
    .get(cols.slug, cols.sku, id);
  if (clash) return res.status(409).json({ error: 'Another product already uses that slug or SKU.' });
  const saleError = saleCheck(req.body?.sale);
  if (saleError) return res.status(400).json({ error: saleError });
  const oldSlug = db.prepare('SELECT slug FROM products WHERE id = ?').get(id).slug;

  const keys = Object.keys(cols);
  db.prepare(`UPDATE products SET ${keys.map(k => `${k} = ?`).join(', ')}, updated_at = datetime('now') WHERE id = ?`)
    .run(...keys.map(k => cols[k]), id);

  // variants come along with the product form
  if (Array.isArray(req.body.variants)) {
    const keep = new Set();
    for (const v of req.body.variants) {
      const size = String(v.size || '');
      const color = String(v.color || '');
      keep.add(`${size}|${color}`);
      db.prepare(`
        INSERT INTO variants (product_id, sku, size, color, price, in_stock)
        VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT(product_id, size, color) DO UPDATE SET
          sku = excluded.sku, price = excluded.price, in_stock = excluded.in_stock
      `).run(id, String(v.sku || `${cols.sku}-${size}-${color}`.toLowerCase()),
             size, color, Number(v.price) || 0, v.inStock === false ? 0 : 1);
      /* the count is written only when the admin changed it from what the page
         loaded (quantityWas): orders keep taking from it while the page is
         open, and saving the photos must not put those back (stock.js) */
      if ('quantity' in v) {
        const q = cleanQuantity(v.quantity);
        if (!('quantityWas' in v) || q !== cleanQuantity(v.quantityWas)) {
          db.prepare('UPDATE variants SET quantity = ? WHERE product_id = ? AND size = ? AND color = ?').run(q, id, size, color);
        }
      }
    }
    for (const v of db.prepare('SELECT id, size, color FROM variants WHERE product_id = ?').all(id)) {
      if (!keep.has(`${v.size}|${v.color}`)) db.prepare('DELETE FROM variants WHERE id = ?').run(v.id);
    }
  }

  if (req.body?.sale || oldSlug !== cols.slug) setProductSale(oldSlug, cols.slug, req.body?.sale);
  pingProduct(id);
  res.json(adminProduct(id));
});

adminRouter.delete('/products/:id', (req, res) => {
  const gone = db.prepare('SELECT slug FROM products WHERE id = ?').get(Number(req.params.id));
  const info = db.prepare('DELETE FROM products WHERE id = ?').run(Number(req.params.id));
  if (!info.changes) return res.status(404).json({ error: 'No such product' });
  if (gone) setProductSale(gone.slug, null, { on: false });   // out of the sale with it
  res.json({ ok: true });
});

/* ------------------------------------------------------------ categories */
adminRouter.get('/categories', (req, res) => res.json(getCategories()));

adminRouter.put('/categories/:slug', (req, res) => {
  const { name, blurb, image, position } = req.body || {};
  const info = db.prepare('UPDATE categories SET name = ?, blurb = ?, image = ?, position = ? WHERE slug = ?')
    .run(String(name || ''), String(blurb || ''), String(image || ''), Number(position) || 0, req.params.slug);
  if (!info.changes) return res.status(404).json({ error: 'No such category' });
  res.json(getCategories().find(c => c.slug === req.params.slug));
});

/* --------------------------------------------------------------- content */
adminRouter.get('/content', (req, res) => res.json(getAllContent()));

adminRouter.put('/content/:key', (req, res) => {
  if (req.body?.value === undefined) return res.status(400).json({ error: 'Missing value' });
  setContent(req.params.key, req.body.value);
  res.json({ ok: true, key: req.params.key, value: req.body.value });
});

/* -------------------------------------------------------------- articles */
adminRouter.get('/journal', (req, res) => res.json(getArticles({ includeUnpublished: true })));

adminRouter.get('/journal/:slug', (req, res) => {
  const article = getArticle(req.params.slug, { includeUnpublished: true });
  if (!article) return res.status(404).json({ error: 'No such article' });
  res.json(article);
});

function articleColumns(body) {
  return {
    slug: String(body.slug || '').trim(),
    title: String(body.title || '').trim(),
    category: String(body.category || ''),
    excerpt: String(body.excerpt || ''),
    body: JSON.stringify(body.body || []),
    image: String(body.image || ''),
    published: body.published === false ? 0 : 1,
    position: Number(body.position) || 0,
  };
}

adminRouter.post('/journal', (req, res) => {
  const cols = articleColumns(req.body || {});
  if (!cols.slug || !cols.title) return res.status(400).json({ error: 'Slug and title are required.' });
  if (db.prepare('SELECT 1 FROM articles WHERE slug = ?').get(cols.slug)) {
    return res.status(409).json({ error: 'An article with that slug already exists.' });
  }
  const keys = Object.keys(cols);
  db.prepare(`INSERT INTO articles (${keys.join(',')}) VALUES (${keys.map(() => '?').join(',')})`)
    .run(...keys.map(k => cols[k]));
  res.status(201).json(getArticle(cols.slug, { includeUnpublished: true }));
});

adminRouter.put('/journal/:slug', (req, res) => {
  const existing = db.prepare('SELECT id FROM articles WHERE slug = ?').get(req.params.slug);
  if (!existing) return res.status(404).json({ error: 'No such article' });
  const cols = articleColumns(req.body || {});
  if (!cols.slug || !cols.title) return res.status(400).json({ error: 'Slug and title are required.' });
  const keys = Object.keys(cols);
  db.prepare(`UPDATE articles SET ${keys.map(k => `${k} = ?`).join(', ')} WHERE id = ?`)
    .run(...keys.map(k => cols[k]), existing.id);
  res.json(getArticle(cols.slug, { includeUnpublished: true }));
});

adminRouter.delete('/journal/:slug', (req, res) => {
  const info = db.prepare('DELETE FROM articles WHERE slug = ?').run(req.params.slug);
  if (!info.changes) return res.status(404).json({ error: 'No such article' });
  res.json({ ok: true });
});

/* ---------------------------------------------------------------- orders */
adminRouter.get('/orders', (req, res) => {
  const rows = db.prepare('SELECT * FROM orders ORDER BY created_at DESC LIMIT 200').all();
  res.json(rows.map(r => ({
    ...r,
    shipment: shipmentOf(r),
    items: (() => { try { return JSON.parse(r.items); } catch { return []; } })(),
  })));
});

const ORDER_STATUSES = ['pending', 'processing', 'shipped', 'delivered', 'cancelled'];

adminRouter.put('/orders/:reference', (req, res) => {
  const { status } = req.body || {};
  if (!ORDER_STATUSES.includes(status)) {
    return res.status(400).json({ error: `Status must be one of: ${ORDER_STATUSES.join(', ')}` });
  }
  const info = db.prepare('UPDATE orders SET status = ? WHERE reference = ?')
    .run(status, req.params.reference);
  if (!info.changes) return res.status(404).json({ error: 'No such order' });
  /* cancelled puts its sizes back on the shelf; out of cancelled takes them again (stock.js) */
  stockForStatus(db.prepare('SELECT id FROM orders WHERE reference = ?').get(req.params.reference).id, status);
  // "on its way" the first time an order is set to Shipped, "delivered" when Delivered (order-emails.js)
  if (status === 'shipped' || status === 'delivered') {
    stampShipped(req.params.reference);   // the return window starts (returns.js)
    queueOrderEmail(db.prepare('SELECT id FROM orders WHERE reference = ?').get(req.params.reference).id, status);
  }
  res.json({ ok: true });
});

/*
 * The order's shipment: { carrier, trackingNumber, carrierOther, trackingUrl, markShipped }.
 * markShipped also sets the order to Shipped, which sends the "on its way"
 * email (once) with the carrier and tracking number in it. Changing the
 * number after that email went says so (resend), so the admin can send the
 * customer the corrected one.
 */
adminRouter.put('/orders/:reference/shipment', (req, res) => {
  const row = db.prepare('SELECT * FROM orders WHERE reference = ?').get(req.params.reference);
  if (!row) return res.status(404).json({ error: 'No such order' });
  const s = cleanShipment(req.body || {});
  if (s.carrier === 'other' && !s.carrier_other) return res.status(400).json({ error: 'Type the name of the courier.' });
  if (req.body?.markShipped && !s.carrier) return res.status(400).json({ error: 'Choose the carrier first.' });
  if (req.body?.markShipped && row.status === 'cancelled') return res.status(400).json({ error: 'This order is cancelled.' });
  const changed = s.carrier !== row.carrier || s.tracking_number !== row.tracking_number
    || s.carrier_other !== row.carrier_other || s.tracking_url !== row.tracking_url;
  db.prepare('UPDATE orders SET carrier = ?, tracking_number = ?, carrier_other = ?, tracking_url = ? WHERE id = ?')
    .run(s.carrier, s.tracking_number, s.carrier_other, s.tracking_url, row.id);
  let status = row.status;
  if (req.body?.markShipped && !['shipped', 'delivered'].includes(row.status)) {
    db.prepare("UPDATE orders SET status = 'shipped' WHERE id = ?").run(row.id);
    stampShipped(row.reference);
    queueOrderEmail(row.id, 'shipped');
    status = 'shipped';
  }
  const fresh = db.prepare('SELECT * FROM orders WHERE id = ?').get(row.id);
  res.json({
    ok: true, status, shipment: shipmentOf(fresh), warning: numberWarning(s.carrier, s.tracking_number),
    /* the customer already has the "on its way" email, with the old details */
    resend: changed && !!row.ship_email_at,
  });
});

/* send an order's email (again): { kind: 'confirmation' | 'shipped' | 'delivered' }; waits for the answer */
adminRouter.post('/orders/:reference/email', async (req, res) => {
  const row = db.prepare('SELECT id FROM orders WHERE reference = ?').get(req.params.reference);
  if (!row) return res.status(404).json({ error: 'No such order' });
  const kind = ['shipped', 'delivered'].includes(req.body?.kind) ? req.body.kind : 'confirmation';
  const out = await sendOrderEmail(row.id, kind, { force: true });
  if (out.error) return res.status(502).json({ error: out.error });
  res.json({ ok: true, from: out.from });
});

/* -------------------------------------------------- messages and signups */
adminRouter.get('/messages', (req, res) => {
  res.json(db.prepare('SELECT * FROM messages ORDER BY created_at DESC LIMIT 200').all());
});

/* An enquiry's attachment. Always a download (never shown inline), with the
   type fixed from the extension the server gave it after checking it. */
adminRouter.get('/messages/:id/attachment', (req, res) => {
  const m = db.prepare('SELECT attachment, attachment_name FROM messages WHERE id = ?').get(req.params.id);
  if (!m || !m.attachment || !/^[\w-]+\.(pdf|jpg|png|webp)$/.test(m.attachment)) return res.status(404).json({ error: 'No attachment' });
  const types = { pdf: 'application/pdf', jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };
  res.set('X-Content-Type-Options', 'nosniff');
  res.type(types[m.attachment.split('.').pop()]);
  res.download(resolve(ENQUIRY_DIR, m.attachment), m.attachment_name || m.attachment);
});

adminRouter.put('/messages/:id', (req, res) => {
  db.prepare('UPDATE messages SET handled = ? WHERE id = ?')
    .run(req.body?.handled ? 1 : 0, Number(req.params.id));
  res.json({ ok: true });
});

adminRouter.get('/subscribers', (req, res) => {
  res.json(db.prepare('SELECT * FROM subscribers ORDER BY created_at DESC').all());
});

/* --------------------------------------------------------------- uploads */
const ALLOWED = new Set(['.jpg', '.jpeg', '.png', '.webp', '.avif']);

const upload = multer({
  storage: multer.diskStorage({
    destination: UPLOAD_DIR,
    filename: (req, file, cb) => {
      const safe = file.originalname.toLowerCase()
        .replace(/[^a-z0-9.\-_]+/g, '-').replace(/-+/g, '-').slice(0, 80);
      cb(null, `${Date.now()}-${safe}`);
    },
  }),
  // camera originals, up to 30MB each: photo-upload.js brings them to web size
  limits: { fileSize: 30 * 1024 * 1024, files: 10 },
  fileFilter: (req, file, cb) => {
    const ok = ALLOWED.has(extname(file.originalname).toLowerCase())
      && /^image\//.test(file.mimetype);
    cb(ok ? null : new Error('Only jpg, png, webp or avif images up to 30MB.'), ok);
  },
});

adminRouter.post('/uploads', upload.array('files', 10), async (req, res) => {
  const files = [];
  for (const f of req.files || []) {
    try {
      const name = await optimiseUpload(f.path);
      files.push({ name, url: `/uploads/${name}` });
    } catch (err) {
      console.error('upload', f.originalname, err.message);
      try { unlinkSync(f.path); } catch {}
      return res.status(422).json({ error: `${f.originalname} could not be read as an image.` });
    }
  }
  res.status(201).json({ files });
});

adminRouter.delete('/uploads/:name', (req, res) => {
  const name = req.params.name.replace(/[\\/]/g, '');
  try {
    unlinkSync(resolve(UPLOAD_DIR, name));
    res.json({ ok: true });
  } catch {
    res.status(404).json({ error: 'No such upload' });
  }
});
