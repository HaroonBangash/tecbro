/**
 * The homepage hanging rail.
 *
 * Each garment on the rail is a row here: its two photos (front and side,
 * background already removed), the product it stands for, optionally which
 * of that product's colours it shows, an optional big word, whether it is
 * shown, and its place along the rail. Price, sale and sizes are NOT stored:
 * they are read from the product every time, so the rail can never disagree
 * with the shop.
 *
 * The settings (on/off, where on the homepage, an optional heading) are the
 * content block `home.rail`.
 */
import { mkdirSync, unlinkSync } from 'node:fs';
import { resolve } from 'node:path';
import { db, UPLOAD_DIR, getProduct } from './db.js';

export const RAIL_DIR = resolve(UPLOAD_DIR, 'rail');
mkdirSync(RAIL_DIR, { recursive: true });

db.exec(`
CREATE TABLE IF NOT EXISTS rail_items (
  id          INTEGER PRIMARY KEY,
  product_id  INTEGER REFERENCES products(id) ON DELETE SET NULL,
  color       TEXT NOT NULL DEFAULT '',      -- one of the product's colours, or '' for all
  word        TEXT NOT NULL DEFAULT '',      -- the big word; '' = worked out from the product name
  front       TEXT NOT NULL DEFAULT '',      -- file name in RAIL_DIR
  side        TEXT NOT NULL DEFAULT '',
  visible     INTEGER NOT NULL DEFAULT 1,
  position    INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
`);

/** Where on the homepage the rail can go, in page order. */
export const RAIL_POSITIONS = [
  ['before-arrivals', 'After the hero, before New Arrivals'],
  ['after-arrivals', 'After New Arrivals'],
  ['after-video', 'After the film (under New Arrivals)'],
  ['after-reviews', 'After the reviews'],
  ['after-categories', 'After Shop by category'],
  ['after-promises', 'After the promises band'],
  ['before-journal', 'Before the journal'],
];

/* under the film since 28 Nov 2026: New Arrivals now comes straight after
   the hero, then the film, then the rail */
export const RAIL_DEFAULTS = { enabled: true, position: 'after-video', heading: '' };

export function railSettings() {
  const row = db.prepare("SELECT value FROM content WHERE key = 'home.rail'").get();
  let v = {};
  try { v = row ? JSON.parse(row.value) : {}; } catch { v = {}; }
  const position = RAIL_POSITIONS.some(([k]) => k === v.position) ? v.position : RAIL_DEFAULTS.position;
  return { enabled: v.enabled !== false, position, heading: typeof v.heading === 'string' ? v.heading : '' };
}

export function saveRailSettings({ enabled, position, heading }) {
  const value = {
    enabled: enabled !== false,
    position: RAIL_POSITIONS.some(([k]) => k === position) ? position : RAIL_DEFAULTS.position,
    heading: String(heading || '').slice(0, 120),
  };
  db.prepare(`INSERT INTO content (key, value) VALUES ('home.rail', ?)
              ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`).run(JSON.stringify(value));
  return value;
}

/* ---------------------------------------------------- the big word
   The garment type, from the product's name: "CHILL-BLOC® Coveralls with
   Hood" -> COVERALL, "Bib Overalls" -> BIBS, "Polarlite Parka" -> PARKA. */
const WORDS = [
  [/\bbib\b/i, 'BIBS'], [/coverall/i, 'COVERALL'], [/overall/i, 'OVERALL'],
  [/parka/i, 'PARKA'], [/jacket/i, 'JACKET'], [/\bcoat\b/i, 'COAT'], [/hoodie/i, 'HOODIE'],
  [/\bvest\b/i, 'VEST'], [/glove/i, 'GLOVES'], [/balaclava/i, 'BALACLAVA'],
  [/gaiter/i, 'GAITER'], [/headband/i, 'HEADBAND'], [/\bhat\b|beanie/i, 'BEANIE'],
  [/trouser|pant/i, 'PANTS'], [/boot/i, 'BOOTS'], [/sock/i, 'SOCKS'],
];
export function defaultWord(title = '') {
  const hit = WORDS.find(([re]) => re.test(title));
  if (hit) return hit[1];
  const words = String(title).replace(/[®™©]/g, '').split(/[^A-Za-z]+/).filter(w => w.length > 2);
  return (words[words.length - 1] || 'TECBRO').toUpperCase().replace(/S$/, '');
}

/* ---------------------------------------------------- shaping */
const fileUrl = name => (name ? `/uploads/rail/${name}` : '');

/** The live product part of a garment: title, price, sale, sizes in stock. */
function liveProduct(productId, color) {
  if (!productId) return null;
  const p = getProduct(productId, { includeUnpublished: true });
  if (!p) return null;
  const variants = color ? p.variants.filter(v => v.color === color) : p.variants;
  const sizes = p.sizes.map(size => ({
    size,
    inStock: variants.some(v => v.size === size && v.inStock),
  })).filter(s => variants.some(v => v.size === s.size));
  const prices = variants.map(v => v.price);
  const min = prices.length ? Math.min(...prices) : p.minPrice;
  const max = prices.length ? Math.max(...prices) : p.maxPrice;
  /* whole dollars, as db.js salePart() */
  const cut = n => (p.salePercent ? Math.floor(Math.round(n * (100 - p.salePercent)) / 100) || Math.round(n * (100 - p.salePercent)) / 100 : null);
  return {
    id: p.id, slug: p.slug, sku: p.sku, title: p.title, published: p.published,
    line: p.line || '', name: p.name,   // so a Spanish rail's title is rebuilt from the translated name (i18n.js)
    colors: p.colors.map(c => c.name),
    inStock: variants.some(v => v.inStock),
    minPrice: min, maxPrice: max,
    ...(p.salePercent ? { salePercent: p.salePercent, saleMinPrice: cut(min), saleMaxPrice: cut(max) } : {}),
    sizes,
  };
}

function shapeItem(row) {
  const product = liveProduct(row.product_id, row.color);
  return {
    id: row.id,
    color: row.color,
    word: row.word,
    defaultWord: product ? defaultWord(product.title) : '',
    front: fileUrl(row.front),
    side: fileUrl(row.side),
    visible: !!row.visible,
    position: row.position,
    product,
  };
}

export function railItems() {
  return db.prepare('SELECT * FROM rail_items ORDER BY position ASC, id ASC').all().map(shapeItem);
}
export const railItem = id => {
  const row = db.prepare('SELECT * FROM rail_items WHERE id = ?').get(id);
  return row ? shapeItem(row) : null;
};

/**
 * What the homepage gets. A garment shows when it is set to show, has both
 * photos, and is linked to a product that is on sale in the shop --
 * published, with something in stock (in its colour, if it names one). The
 * rail itself shows only when it is on and at least two garments qualify.
 */
export function publicRail() {
  const settings = railSettings();
  const items = railItems()
    .filter(i => i.visible && i.front && i.side && i.product && i.product.published && i.product.inStock)
    .map(({ visible, position, defaultWord: dw, ...i }) => ({ ...i, word: (i.word || dw).toUpperCase() }));
  return { ...settings, show: settings.enabled && items.length >= 2, items };
}

/* ---------------------------------------------------- writes */
export function addRailItem({ front, side, productId = null, color = '', word = '', visible = true }) {
  const next = (db.prepare('SELECT MAX(position) m FROM rail_items').get().m ?? -1) + 1;
  const { lastInsertRowid } = db.prepare(
    'INSERT INTO rail_items (product_id, color, word, front, side, visible, position) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).run(productId || null, color, word, front, side, visible ? 1 : 0, next);
  return railItem(Number(lastInsertRowid));
}

export function updateRailItem(id, body) {
  const cur = db.prepare('SELECT * FROM rail_items WHERE id = ?').get(id);
  if (!cur) return null;
  const has = k => Object.prototype.hasOwnProperty.call(body, k);
  let productId = has('productId') ? (body.productId ? Number(body.productId) : null) : cur.product_id;
  if (productId && !getProduct(productId, { includeUnpublished: true })) throw Object.assign(new Error('No such product'), { status: 400 });
  // a colour only means something for the product it was picked for
  let color = has('color') ? String(body.color || '') : cur.color;
  if (has('productId') && productId !== cur.product_id && !has('color')) color = '';
  if (color && productId) {
    const p = getProduct(productId, { includeUnpublished: true });
    if (!p.colors.some(c => c.name === color)) color = '';
  }
  db.prepare('UPDATE rail_items SET product_id = ?, color = ?, word = ?, visible = ? WHERE id = ?').run(
    productId, color,
    has('word') ? String(body.word || '').trim().toUpperCase().slice(0, 24) : cur.word,
    has('visible') ? (body.visible ? 1 : 0) : cur.visible,
    id,
  );
  return railItem(id);
}

export function replaceRailPhoto(id, which, file) {
  const cur = db.prepare('SELECT * FROM rail_items WHERE id = ?').get(id);
  if (!cur) return null;
  const old = cur[which];
  db.prepare(`UPDATE rail_items SET ${which === 'front' ? 'front' : 'side'} = ? WHERE id = ?`).run(file, id);
  removeFile(old);
  return railItem(id);
}

export function reorderRail(ids) {
  const set = db.prepare('UPDATE rail_items SET position = ? WHERE id = ?');
  ids.map(Number).forEach((id, i) => set.run(i, id));
  return railItems();
}

export function deleteRailItem(id) {
  const cur = db.prepare('SELECT * FROM rail_items WHERE id = ?').get(id);
  if (!cur) return false;
  db.prepare('DELETE FROM rail_items WHERE id = ?').run(id);
  removeFile(cur.front); removeFile(cur.side);
  return true;
}

export function removeFile(name) {
  if (!name || !/^[\w-]+\.webp$/.test(name)) return;
  try { unlinkSync(resolve(RAIL_DIR, name)); } catch { /* already gone */ }
}
