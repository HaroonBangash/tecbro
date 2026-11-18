/**
 * What a signed-in shopper keeps with their account (Nov 2026): delivery
 * addresses, their sizes, and copies of their wishlist and basket so both
 * follow them from one device to another. HTTP in routes/profile.js.
 *
 * No card details live here, ever: saved cards are the payment processor's
 * (payments/provider.js), and the account only shows what it reports --
 * brand, last four digits and expiry.
 */
import { db } from './db.js';

db.exec(`
CREATE TABLE IF NOT EXISTS customer_addresses (
  id          INTEGER PRIMARY KEY,
  customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  label       TEXT NOT NULL DEFAULT '',
  first_name  TEXT NOT NULL DEFAULT '',
  last_name   TEXT NOT NULL DEFAULT '',
  phone       TEXT NOT NULL DEFAULT '',
  address1    TEXT NOT NULL DEFAULT '',
  address2    TEXT NOT NULL DEFAULT '',
  city        TEXT NOT NULL DEFAULT '',
  region      TEXT NOT NULL DEFAULT '',
  postcode    TEXT NOT NULL DEFAULT '',
  country     TEXT NOT NULL DEFAULT 'United States',
  is_default  INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS customer_addresses_customer ON customer_addresses (customer_id);

-- one row per shopper per kind: 'sizes', 'wishlist', 'basket'
CREATE TABLE IF NOT EXISTS customer_saved (
  customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  kind        TEXT NOT NULL,
  data        TEXT NOT NULL DEFAULT 'null',
  updated_at  TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (customer_id, kind)
);
`);

export const MAX_ADDRESSES = 10;

/* ------------------------------------------------------------ addresses */
const ADDRESS_FIELDS = {
  label: 40, firstName: 80, lastName: 80, phone: 40, address1: 160, address2: 160,
  city: 80, region: 80, postcode: 20, country: 60,
};
const REQUIRED = { firstName: 'First name', lastName: 'Last name', address1: 'Address', city: 'City', postcode: 'ZIP / postcode' };
const COLUMN = { firstName: 'first_name', lastName: 'last_name' };
const col = k => COLUMN[k] || k;

const shapeAddress = r => r && ({
  id: r.id, label: r.label, firstName: r.first_name, lastName: r.last_name, phone: r.phone,
  address1: r.address1, address2: r.address2, city: r.city, region: r.region,
  postcode: r.postcode, country: r.country, isDefault: !!r.is_default,
});

/** cleaned fields and { field: message } for what is missing */
export function checkAddress(body = {}) {
  const value = {};
  for (const [k, max] of Object.entries(ADDRESS_FIELDS)) value[k] = String(body[k] ?? '').trim().slice(0, max);
  if (!value.country) value.country = 'United States';
  const errors = {};
  for (const [k, label] of Object.entries(REQUIRED)) if (!value[k]) errors[k] = `${label} is required.`;
  return { value, errors };
}

export const addressesFor = customerId => db.prepare(
  'SELECT * FROM customer_addresses WHERE customer_id = ? ORDER BY is_default DESC, id ASC',
).all(customerId).map(shapeAddress);

const own = (customerId, id) => db.prepare('SELECT * FROM customer_addresses WHERE id = ? AND customer_id = ?').get(Number(id), customerId);

function makeDefault(customerId, id) {
  db.prepare('UPDATE customer_addresses SET is_default = (id = ?) WHERE customer_id = ?').run(Number(id), customerId);
}

/** the new address, or { error } when the account already has the most it may keep */
export function addAddress(customerId, value, { isDefault = false } = {}) {
  const count = db.prepare('SELECT COUNT(*) n FROM customer_addresses WHERE customer_id = ?').get(customerId).n;
  if (count >= MAX_ADDRESSES) return { error: `You can keep up to ${MAX_ADDRESSES} addresses. Remove one first.` };
  /* the same address again (as when a checkout offers to save it) is not a second copy */
  const same = db.prepare(`SELECT id FROM customer_addresses WHERE customer_id = ?
    AND lower(address1) = lower(?) AND lower(address2) = lower(?) AND lower(city) = lower(?) AND postcode = ?
    AND lower(first_name) = lower(?) AND lower(last_name) = lower(?)`)
    .get(customerId, value.address1, value.address2, value.city, value.postcode, value.firstName, value.lastName);
  if (same) {
    if (isDefault) makeDefault(customerId, same.id);
    return { address: shapeAddress(own(customerId, same.id)), existing: true };
  }
  const keys = Object.keys(ADDRESS_FIELDS);
  const info = db.prepare(`INSERT INTO customer_addresses (customer_id, ${keys.map(col).join(', ')}) VALUES (?, ${keys.map(() => '?').join(', ')})`)
    .run(customerId, ...keys.map(k => value[k]));
  const id = Number(info.lastInsertRowid);
  if (isDefault || count === 0) makeDefault(customerId, id);      // the first one is the default
  return { address: shapeAddress(own(customerId, id)) };
}

export function updateAddress(customerId, id, value, { isDefault = false } = {}) {
  if (!own(customerId, id)) return null;
  const keys = Object.keys(ADDRESS_FIELDS);
  db.prepare(`UPDATE customer_addresses SET ${keys.map(k => `${col(k)} = ?`).join(', ')} WHERE id = ? AND customer_id = ?`)
    .run(...keys.map(k => value[k]), Number(id), customerId);
  if (isDefault) makeDefault(customerId, id);
  return shapeAddress(own(customerId, id));
}

export function setDefaultAddress(customerId, id) {
  if (!own(customerId, id)) return false;
  makeDefault(customerId, id);
  return true;
}

export function removeAddress(customerId, id) {
  const row = own(customerId, id);
  if (!row) return false;
  db.prepare('DELETE FROM customer_addresses WHERE id = ?').run(row.id);
  /* the default went: the oldest one left takes its place */
  if (row.is_default) {
    const next = db.prepare('SELECT id FROM customer_addresses WHERE customer_id = ? ORDER BY id LIMIT 1').get(customerId);
    if (next) makeDefault(customerId, next.id);
  }
  return true;
}

/* ------------------------------------------------- sizes, wishlist, basket */
export const SIZE_GROUPS = {
  coveralls: ['XS', 'S', 'M', 'L', 'XL', '2XL', '3XL', '4XL', '5XL'],
  'jackets-parkas': ['XS', 'S', 'M', 'L', 'XL', '2XL', '3XL', '4XL', '5XL'],
  'bib-overalls': ['XS', 'S', 'M', 'L', 'XL', '2XL', '3XL', '4XL', '5XL'],
  gloves: ['S', 'M', 'L', 'XL', '2XL'],
};
/* inches and pounds, as the size guide; generous bounds, only to stop nonsense */
const MEASURES = { height: [48, 90], weight: [70, 500], chest: [24, 80], waist: [20, 80], inseam: [20, 44], hand: [5, 13] };

export function checkSizes(body = {}) {
  const sizes = {}, measures = {}, errors = {};
  for (const [group, allowed] of Object.entries(SIZE_GROUPS)) {
    const s = String(body.sizes?.[group] ?? '').trim().toUpperCase();
    if (!s) continue;
    if (allowed.includes(s)) sizes[group] = s;
    else errors[group] = 'Choose one of the sizes listed.';
  }
  for (const [k, [lo, hi]] of Object.entries(MEASURES)) {
    const raw = body.measures?.[k];
    if (raw === undefined || raw === null || raw === '') continue;
    const n = Number(raw);
    if (Number.isFinite(n) && n >= lo && n <= hi) measures[k] = Math.round(n * 10) / 10;
    else errors[k] = `Enter a number between ${lo} and ${hi}.`;
  }
  const fit = ['men', 'women'].includes(body.fit) ? body.fit : '';
  return { value: { fit, sizes, measures }, errors };
}

/* the wishlist: product ids, in the order added */
export function checkWishlist(list) {
  if (!Array.isArray(list)) return null;
  return [...new Set(list.map(Number).filter(n => Number.isInteger(n) && n > 0))].slice(0, 200);
}

/* the basket: as lib/cart.jsx keeps it -- variant id, quantity, and for a
   custom-size line its own id and the measurements; urgent: true for urgent delivery. Prices are never kept:
   the basket is re-priced by the server whenever it is shown. */
export function checkBasket(list) {
  if (!Array.isArray(list)) return null;
  const out = [];
  for (const l of list.slice(0, 100)) {
    const variantId = Number(l?.variantId);
    if (!Number.isInteger(variantId) || variantId <= 0) continue;
    const quantity = Math.max(1, Math.min(99, Math.round(Number(l.quantity) || 1)));
    const line = { variantId, quantity };
    if (l.custom && typeof l.custom === 'object' && l.id) {
      const custom = JSON.parse(JSON.stringify(l.custom));
      if (JSON.stringify(custom).length > 2000) continue;
      Object.assign(line, { id: String(l.id).slice(0, 24), custom });
    } else if (l.urgent) {
      line.urgent = true;   // urgent delivery chosen for it
    }
    out.push(line);
  }
  return out;
}

const CHECK = { sizes: b => checkSizes(b).value, wishlist: checkWishlist, basket: checkBasket };
export const KINDS = Object.keys(CHECK);
/** what may be kept for a kind, cleaned; null when it is not that shape at all */
export const cleanSaved = (kind, value) => CHECK[kind](value);
const EMPTY = { sizes: { fit: '', sizes: {}, measures: {} }, wishlist: [], basket: [] };

export function getSaved(customerId, kind) {
  const row = db.prepare('SELECT data, updated_at FROM customer_saved WHERE customer_id = ? AND kind = ?').get(customerId, kind);
  let data = EMPTY[kind];
  try { if (row) data = JSON.parse(row.data) ?? EMPTY[kind]; } catch { /* keep empty */ }
  return { data, updatedAt: row?.updated_at || null };
}

export function putSaved(customerId, kind, data) {
  db.prepare(`INSERT INTO customer_saved (customer_id, kind, data, updated_at) VALUES (?, ?, ?, datetime('now'))
    ON CONFLICT (customer_id, kind) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at`)
    .run(customerId, kind, JSON.stringify(data));
  return getSaved(customerId, kind);
}

/* ------------------------------------------------------------ the person */
export function renameCustomer(customerId, name) {
  db.prepare('UPDATE customers SET name = ? WHERE id = ?').run(String(name).trim().slice(0, 120), customerId);
}
