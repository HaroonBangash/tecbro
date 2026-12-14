/**
 * SQLite via Node's built-in driver, so there is no native module to compile.
 * The schema is deliberately small: products and their variants, the editable
 * page content, journal articles, orders, and the admin users table.
 */
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { photoFit } from './photo-fit.js';
import { spinFor } from './spin.js';

const here = dirname(fileURLToPath(import.meta.url));
export const DATA_DIR = resolve(here, '..', 'data');
export const UPLOAD_DIR = resolve(DATA_DIR, 'uploads');
mkdirSync(UPLOAD_DIR, { recursive: true });
/* Files customers attach to enquiries. NOT under UPLOAD_DIR, which is
   served publicly: these are only ever sent to a signed-in admin. */
export const ENQUIRY_DIR = resolve(DATA_DIR, 'enquiries');
mkdirSync(ENQUIRY_DIR, { recursive: true });
/* Custom-size consent forms: the customer's signature and, if they chose to
   add one, their photo. Private like the enquiries: admin only. */
export const CONSENT_DIR = resolve(DATA_DIR, 'consents');
mkdirSync(CONSENT_DIR, { recursive: true });

export const db = new DatabaseSync(resolve(DATA_DIR, 'tecbro.db'));

db.exec('PRAGMA journal_mode = WAL');
db.exec('PRAGMA foreign_keys = ON');

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id         INTEGER PRIMARY KEY,
  email      TEXT NOT NULL UNIQUE,
  password   TEXT NOT NULL,
  name       TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS categories (
  id       INTEGER PRIMARY KEY,
  slug     TEXT NOT NULL UNIQUE,
  name     TEXT NOT NULL,
  blurb    TEXT NOT NULL DEFAULT '',
  image    TEXT NOT NULL DEFAULT '',
  position INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS products (
  id          INTEGER PRIMARY KEY,
  slug        TEXT NOT NULL UNIQUE,
  sku         TEXT NOT NULL UNIQUE,
  line        TEXT NOT NULL DEFAULT '',
  name        TEXT NOT NULL,
  category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
  tagline     TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '[]',   -- JSON array of paragraphs
  features    TEXT NOT NULL DEFAULT '[]',   -- JSON array of strings
  specs       TEXT NOT NULL DEFAULT '[]',   -- JSON array of [label, value]
  images      TEXT NOT NULL DEFAULT '[]',   -- JSON array of image names
  sizes       TEXT NOT NULL DEFAULT '[]',   -- JSON array, in wearing order
  colors      TEXT NOT NULL DEFAULT '[]',   -- JSON array of {name, hex}
  jobs        TEXT NOT NULL DEFAULT '[]',   -- JSON array of job slugs
  rating      TEXT NOT NULL DEFAULT '',     -- manufacturer-stated, or empty
  warmth      INTEGER NOT NULL DEFAULT 0,   -- 1-5, for the warmth finder
  badge       TEXT NOT NULL DEFAULT '',
  featured    INTEGER NOT NULL DEFAULT 0,
  published   INTEGER NOT NULL DEFAULT 1,
  position    INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS variants (
  id         INTEGER PRIMARY KEY,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  sku        TEXT NOT NULL,
  size       TEXT NOT NULL DEFAULT '',
  color      TEXT NOT NULL DEFAULT '',
  price      REAL NOT NULL DEFAULT 0,
  in_stock   INTEGER NOT NULL DEFAULT 1,
  UNIQUE (product_id, size, color)
);

CREATE TABLE IF NOT EXISTS articles (
  id         INTEGER PRIMARY KEY,
  slug       TEXT NOT NULL UNIQUE,
  title      TEXT NOT NULL,
  category   TEXT NOT NULL DEFAULT '',
  excerpt    TEXT NOT NULL DEFAULT '',
  body       TEXT NOT NULL DEFAULT '[]',    -- JSON array of {type, text}
  image      TEXT NOT NULL DEFAULT '',
  published  INTEGER NOT NULL DEFAULT 1,
  published_at TEXT NOT NULL DEFAULT (datetime('now')),
  position   INTEGER NOT NULL DEFAULT 0
);

-- every editable block of page copy lives here, addressed by key
CREATE TABLE IF NOT EXISTS content (
  key        TEXT PRIMARY KEY,
  value      TEXT NOT NULL,                 -- JSON
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS orders (
  id            INTEGER PRIMARY KEY,
  reference     TEXT NOT NULL UNIQUE,
  email         TEXT NOT NULL,
  first_name    TEXT NOT NULL DEFAULT '',
  last_name     TEXT NOT NULL DEFAULT '',
  phone         TEXT NOT NULL DEFAULT '',
  address1      TEXT NOT NULL DEFAULT '',
  address2      TEXT NOT NULL DEFAULT '',
  city          TEXT NOT NULL DEFAULT '',
  region        TEXT NOT NULL DEFAULT '',
  postcode      TEXT NOT NULL DEFAULT '',
  country       TEXT NOT NULL DEFAULT 'US',
  notes         TEXT NOT NULL DEFAULT '',
  items         TEXT NOT NULL DEFAULT '[]', -- JSON snapshot of the basket
  subtotal      REAL NOT NULL DEFAULT 0,
  shipping      REAL NOT NULL DEFAULT 0,
  total         REAL NOT NULL DEFAULT 0,
  status        TEXT NOT NULL DEFAULT 'pending',
  payment_ref   TEXT NOT NULL DEFAULT '',
  payment_state TEXT NOT NULL DEFAULT 'unpaid',
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS sessions (
  token      TEXT PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS messages (
  id         INTEGER PRIMARY KEY,
  name       TEXT NOT NULL,
  email      TEXT NOT NULL,
  subject    TEXT NOT NULL DEFAULT '',
  body       TEXT NOT NULL,
  handled    INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS subscribers (
  email      TEXT PRIMARY KEY,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

/* Shoppers' accounts, separate from the admin's users. An account made only
   through Google, Facebook or Apple has no password. email_verified is set
   only when one of those confirmed the address: there is no email sending
   yet, so an address typed into the sign-up form is unconfirmed. */
CREATE TABLE IF NOT EXISTS customers (
  id             INTEGER PRIMARY KEY,
  email          TEXT NOT NULL UNIQUE,
  name           TEXT NOT NULL DEFAULT '',
  password       TEXT,
  email_verified INTEGER NOT NULL DEFAULT 0,
  google_id      TEXT UNIQUE,
  facebook_id    TEXT UNIQUE,
  apple_id       TEXT UNIQUE,
  created_at     TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS customer_sessions (
  token       TEXT PRIMARY KEY,
  customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  expires_at  INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_products_category ON products(category_id);
CREATE INDEX IF NOT EXISTS idx_variants_product  ON variants(product_id);
CREATE INDEX IF NOT EXISTS idx_orders_created    ON orders(created_at DESC);
`);

/* ---------------------------------------------------------------- helpers */

const J = (v, fallback) => {
  try { return JSON.parse(v); } catch { return fallback; }
};

export const SIZE_ORDER = ['XS', 'S', 'M', 'L', 'XL', '2XL', '3XL', '4XL', '5XL', 'OS'];
export const sortSizes = list =>
  [...list].sort((a, b) => SIZE_ORDER.indexOf(a) - SIZE_ORDER.indexOf(b));

/* a size is for sale: switched on, and not counted down to 0 (stock.js) */
const canBuy = v => !!v.in_stock && (v.quantity === null || v.quantity === undefined || v.quantity > 0);

/** Turns a products row plus its variants into the shape the frontend wants. */
export function shapeProduct(row, variants = []) {
  if (!row) return null;
  const prices = variants.map(v => v.price);
  return {
    id: row.id,
    slug: row.slug,
    sku: row.sku,
    line: row.line,
    name: row.name,
    title: [row.line, row.name].filter(Boolean).join(' '),
    category: row.category_slug || null,
    categoryName: row.category_name || null,
    tagline: row.tagline,
    description: J(row.description, []),
    features: J(row.features, []),
    specs: J(row.specs, []),
    images: J(row.images, []),
    /* whether the main photo fills the card's portrait frame or, being of a
       wide product, shows whole on its own background (photo-fit.js) */
    cardPhoto: photoFit(J(row.images, [])[0]),
    /* each photo's background colour, in order (photo-fit.js): the phone
       gallery shows a photo on white whole, and fills its frame with any
       other (a close-up, a studio shot) */
    photoBgs: J(row.images, []).map(n => photoFit(n)?.bg || null),
    /* the 360° view, when the product has one: { frames, color } (spin.js) */
    spin: spinFor(row.slug),
    sizes: sortSizes(J(row.sizes, [])),
    colors: J(row.colors, []),
    jobs: J(row.jobs, []),
    rating: row.rating,
    warmth: row.warmth,
    badge: row.badge,
    featured: !!row.featured,
    published: !!row.published,
    updatedAt: row.updated_at || null,   // the sitemap's lastmod (web/app/sitemap.js)
    minPrice: prices.length ? Math.min(...prices) : 0,
    maxPrice: prices.length ? Math.max(...prices) : 0,
    /* what a custom size costs on top of the largest size's price (admin; shown
       "+$90"); an old fixed custom price, until it is turned into an extra, as
       the difference from the dearest size */
    customExtra: row.custom_extra > 0 ? row.custom_extra
      : row.custom_price > 0 && prices.length ? Math.max(0, Math.round((row.custom_price - Math.max(...prices)) * 100) / 100) : 0,
    /* The running sale, attached here so the storefront shows the same number
       priceBasket() will charge. A sale is something the shop is running, not
       a property of the garment, so it is read from content rather than stored
       on the row -- and it is absent, not false, when there is no sale on. */
    ...salePart(row.slug, prices),
    /* a size can be bought when it is switched on and, if the shop counts
       it, not down to nothing (stock.js); `left` only when few remain */
    inStock: variants.some(canBuy),
    variants: variants.map(v => ({
      id: v.id, sku: v.sku, size: v.size, color: v.color,
      price: v.price, inStock: canBuy(v),
      ...(canBuy(v) && v.quantity !== null && v.quantity !== undefined && v.quantity <= 5 ? { left: v.quantity } : {}),
    })),
  };
}

/**
 * The running sale: which products are reduced and by how much.
 *
 * It lives here rather than in sale.js because the product shaping above needs
 * it and sale.js reads content from this file -- putting the definition the
 * other side of that line would be a cycle.
 *
 * `shop.sale` holds the sale's name, its end date, the products in it
 * (`products`, slugs) and each one's discount: `percents[slug]`, a whole
 * number from 1 to 90, set on the product's own admin page (Dec 2026); a
 * product with none set takes the sale's `percent`. A sale with no product
 * at a valid discount reads as off.
 *
 * `percent` in the answer is the biggest discount (what "up to" means), and
 * `uniform` says whether every product has the same one.
 */
export const validPercent = n => (Number.isInteger(Number(n)) && Number(n) >= 1 && Number(n) <= 90 ? Number(n) : null);

export function saleDefinition() {
  const row = db.prepare('SELECT value FROM content WHERE key = ?').get('shop.sale');
  const blk = row ? J(row.value, null) : null;
  if (!blk) return null;
  const base = Number(blk.percent);
  const own = blk.percents && typeof blk.percents === 'object' ? blk.percents : {};
  const percents = {};
  for (const slug of new Set((blk.products || []).filter(Boolean))) {
    const pct = validPercent(own[slug]) ?? (Number.isFinite(base) && base > 0 && base < 100 ? base : null);
    if (pct) percents[slug] = pct;
  }
  const products = Object.keys(percents);
  if (!products.length) return null;
  const all = Object.values(percents);
  return {
    title: blk.title || 'Sale', percent: Math.max(...all), uniform: all.every(n => n === all[0]),
    products, percents, endsAt: blk.endsAt || null,
  };
}

/** The sale fields for one product, or nothing when it is not reduced. */
function salePart(slug, prices) {
  const def = saleDefinition();
  const pct = def?.percents[slug];
  if (!pct || !prices.length) return {};
  /* a sale price is whole dollars, rounded down ($85.50 -> $85; owner, Dec 2026). The same sum in db.js, sale.js (what the basket charges), rail.js and the storefront */
  const cut = p => Math.floor(Math.round(p * (100 - pct)) / 100) || Math.round(p * (100 - pct)) / 100;
  return {
    salePercent: pct,
    saleMinPrice: cut(Math.min(...prices)),
    saleMaxPrice: cut(Math.max(...prices)),
  };
}

const PRODUCT_SELECT = `
  SELECT p.*, c.slug AS category_slug, c.name AS category_name
  FROM products p LEFT JOIN categories c ON c.id = p.category_id
`;

export function getProducts({ category, featured, search, includeUnpublished = false } = {}) {
  const where = [];
  const args = [];
  if (!includeUnpublished) where.push('p.published = 1');
  if (category) { where.push('c.slug = ?'); args.push(category); }
  if (featured) where.push('p.featured = 1');
  /* every word has to match somewhere -- the name, the line, the SKU, the
     tagline or the category -- so "camo coveralls" and "coveralls camo"
     find the same thing */
  for (const word of String(search || '').trim().split(/\s+/).filter(Boolean).slice(0, 8)) {
    where.push('(p.name LIKE ? OR p.line LIKE ? OR p.sku LIKE ? OR p.tagline LIKE ? OR c.name LIKE ?)');
    const q = `%${word}%`;
    args.push(q, q, q, q, q);
  }
  const sql = `${PRODUCT_SELECT} ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
               ORDER BY p.position ASC, p.id ASC`;
  const rows = db.prepare(sql).all(...args);
  const variants = db.prepare('SELECT * FROM variants ORDER BY id').all();
  const byProduct = new Map();
  for (const v of variants) {
    if (!byProduct.has(v.product_id)) byProduct.set(v.product_id, []);
    byProduct.get(v.product_id).push(v);
  }
  return rows.map(r => shapeProduct(r, byProduct.get(r.id) || []));
}

export function getProduct(slugOrId, { includeUnpublished = false } = {}) {
  const byId = typeof slugOrId === 'number' || /^\d+$/.test(String(slugOrId));
  const row = db.prepare(`${PRODUCT_SELECT} WHERE ${byId ? 'p.id' : 'p.slug'} = ?`)
    .get(byId ? Number(slugOrId) : slugOrId);
  if (!row) return null;
  if (!includeUnpublished && !row.published) return null;
  const variants = db.prepare('SELECT * FROM variants WHERE product_id = ? ORDER BY id').all(row.id);
  const shaped = shapeProduct(row, variants);
  // variants are stored unordered; present sizes the way people wear them
  shaped.variants.sort((a, b) =>
    SIZE_ORDER.indexOf(a.size) - SIZE_ORDER.indexOf(b.size) || a.color.localeCompare(b.color));
  return shaped;
}

export function getCategories() {
  return db.prepare(`
    SELECT c.*, (SELECT COUNT(*) FROM products p WHERE p.category_id = c.id AND p.published = 1) AS count
    FROM categories c ORDER BY c.position ASC, c.id ASC
  `).all();
}

/**
 * Columns added after the first release.
 *
 * CREATE TABLE IF NOT EXISTS does nothing to a database that already exists,
 * so a new column has to be stated separately and added only when it is
 * missing. Safe to run on every boot, and safe on a fresh database too.
 */
function addColumn(table, column, definition) {
  const present = db.prepare(`PRAGMA table_info(${table})`).all().some(c => c.name === column);
  if (!present) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
}

// what a bundle took off the order; 0 on every order placed before bundles
addColumn('orders', 'discount', 'REAL NOT NULL DEFAULT 0');
addColumn('messages', 'attachment', "TEXT NOT NULL DEFAULT ''");        // stored file name in ENQUIRY_DIR
addColumn('messages', 'attachment_name', "TEXT NOT NULL DEFAULT ''");   // the customer's own file name, for display
// the signed-in shopper who placed the order, if anyone was signed in
addColumn('orders', 'customer_id', 'INTEGER');
/* Nov 2026: urgent delivery and coupons. `discount` is every saving on the
   order (sale, bundles and coupon) and `shipping` the regular delivery
   charge; these say how much came from a coupon, and what urgent delivery added. */
addColumn('orders', 'urgent_fee', 'REAL NOT NULL DEFAULT 0');
addColumn('orders', 'coupon_code', "TEXT NOT NULL DEFAULT ''");
addColumn('orders', 'coupon_discount', 'REAL NOT NULL DEFAULT 0');
/* order emails (order-emails.js): the shopper's language, when each was sent, the last failure */
addColumn('orders', 'lang', "TEXT NOT NULL DEFAULT 'en'");
addColumn('orders', 'confirm_email_at', "TEXT NOT NULL DEFAULT ''");
addColumn('orders', 'ship_email_at', "TEXT NOT NULL DEFAULT ''");
addColumn('orders', 'email_error', "TEXT NOT NULL DEFAULT ''");
addColumn('orders', 'deliver_email_at', "TEXT NOT NULL DEFAULT ''");
/* the shipment (carriers.js): carrier fedex | ups | usps | dhl | other, its tracking number;
   for "other" the courier's name and tracking link */
addColumn('orders', 'carrier', "TEXT NOT NULL DEFAULT ''");
addColumn('orders', 'tracking_number', "TEXT NOT NULL DEFAULT ''");
addColumn('orders', 'carrier_other', "TEXT NOT NULL DEFAULT ''");
addColumn('orders', 'tracking_url', "TEXT NOT NULL DEFAULT ''");
/* (Dec 2026) stock (stock.js): how many of a size are on the shelf, NULL
   while the shop does not count it; and whether an order has taken its
   sizes: 1 taken, 0 not (or given back), -1 placed before the shop counted --
   the column's default, so every older order is left alone; a new order is
   written with 0 */
addColumn('variants', 'quantity', 'INTEGER');
/* (Dec 2026) when the owner was emailed about the order (alerts.js) */
addColumn('orders', 'owner_alert_at', "TEXT NOT NULL DEFAULT ''");
addColumn('orders', 'stock_taken', 'INTEGER NOT NULL DEFAULT -1');
/* "completed" became "delivered" (Dec 2026), with its own email to the shopper */
db.exec("UPDATE orders SET status = 'delivered' WHERE status = 'completed'");
/* (Nov 2026) what a custom size costs, set per product in the admin; empty:
   the dearest variant in the colour chosen, as before */
addColumn('products', 'custom_price', 'REAL');
/* (Dec 2026) a custom size costs the largest size's price plus this extra,
   set per product in the admin and shown as "Custom size · +$90". It took
   over from custom_price (a fixed total): scripts/custom-extra.mjs turned
   each total into its extra. Empty: no extra. */
addColumn('products', 'custom_extra', 'REAL');

export function getContent(key) {
  const row = db.prepare('SELECT value FROM content WHERE key = ?').get(key);
  return row ? J(row.value, null) : null;
}

export function getAllContent() {
  const out = {};
  for (const row of db.prepare('SELECT key, value FROM content').all()) {
    out[row.key] = J(row.value, null);
  }
  return out;
}

export function setContent(key, value) {
  db.prepare(`
    INSERT INTO content (key, value, updated_at) VALUES (?, ?, datetime('now'))
    ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
  `).run(key, JSON.stringify(value));
}

export function shapeArticle(row) {
  if (!row) return null;
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    category: row.category,
    excerpt: row.excerpt,
    body: J(row.body, []),
    image: row.image,
    published: !!row.published,
    publishedAt: row.published_at,
  };
}

export function getArticles({ includeUnpublished = false, limit } = {}) {
  const rows = db.prepare(`
    SELECT * FROM articles ${includeUnpublished ? '' : 'WHERE published = 1'}
    ORDER BY position ASC, published_at DESC
    ${limit ? 'LIMIT ' + Number(limit) : ''}
  `).all();
  return rows.map(shapeArticle);
}

export function getArticle(slug, { includeUnpublished = false } = {}) {
  const row = db.prepare('SELECT * FROM articles WHERE slug = ?').get(slug);
  if (!row) return null;
  if (!includeUnpublished && !row.published) return null;
  return shapeArticle(row);
}
