/**
 * Coupon codes: made in the admin (Coupons), typed in at checkout.
 *
 * A coupon takes a percentage or a fixed amount off the products, after the
 * sale and any bundle saving (so it never discounts the same dollar twice),
 * and never off delivery. Its uses are counted from the orders themselves
 * (orders.coupon_code), leaving out cancelled ones, so the count cannot drift
 * from what was actually sold; the admin's list shows each order that used one.
 *
 * Dates are the shop's (New York) days, both inclusive: a coupon ending on
 * 30 November works all through the 30th.
 */
import { Router } from 'express';
import { db } from './db.js';
import { requireAdmin } from './auth.js';

db.exec(`
CREATE TABLE IF NOT EXISTS coupons (
  id                INTEGER PRIMARY KEY,
  code              TEXT NOT NULL UNIQUE COLLATE NOCASE,
  kind              TEXT NOT NULL DEFAULT 'percent',   -- percent | amount
  value             REAL NOT NULL,
  min_order         REAL NOT NULL DEFAULT 0,            -- products, after the sale and bundles
  max_uses          INTEGER,                            -- NULL: no limit
  once_per_customer INTEGER NOT NULL DEFAULT 0,         -- one order per email address
  starts_on         TEXT NOT NULL DEFAULT '',           -- YYYY-MM-DD, or '' for now
  ends_on           TEXT NOT NULL DEFAULT '',           -- YYYY-MM-DD, or '' for no end
  active            INTEGER NOT NULL DEFAULT 1,
  note              TEXT NOT NULL DEFAULT '',           -- for the admin only
  created_at        TEXT NOT NULL DEFAULT (datetime('now'))
)`);
/* the sign-up offer (Dec 2026): a coupon only an account holder can use, once
   per account; welcome.js applies it at checkout by itself and the gift button
   on the site offers it */
try { db.exec('ALTER TABLE coupons ADD COLUMN signup_only INTEGER NOT NULL DEFAULT 0'); } catch { /* there already */ }

const round = n => Math.round(n * 100) / 100;
const usd = n => `$${Number(n).toFixed(2)}`;
export const normalCode = c => String(c || '').trim().toUpperCase().replace(/\s+/g, '');

/** today in New York, YYYY-MM-DD */
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date());

const usesOf = code => db.prepare(
  "SELECT COUNT(*) n FROM orders WHERE coupon_code = ? COLLATE NOCASE AND status != 'cancelled'").get(code).n;

/** what a coupon's row says about it right now, for the admin's list */
function stateOf(c, uses) {
  const d = today();
  if (!c.active) return 'off';
  if (c.starts_on && d < c.starts_on) return 'scheduled';
  if (c.ends_on && d > c.ends_on) return 'expired';
  if (c.max_uses && uses >= c.max_uses) return 'used up';
  return 'live';
}

/** has this account (or its email address) already had an order with `code`? */
export function usedBy(code, customer, email = '') {
  const mails = [customer?.email, email].map(e => String(e || '').trim().toLowerCase()).filter(Boolean);
  return !!db.prepare(`SELECT 1 FROM orders WHERE coupon_code = ? COLLATE NOCASE AND status != 'cancelled'
                       AND (customer_id = ? OR lower(email) IN (${mails.map(() => '?').join(',') || "''"}))`)
    .get(code, customer?.id ?? -1, ...mails);
}

/**
 * Checks `code` against an order whose products come to `goods` (after the
 * sale and bundles). `email`, when known (at checkout), also checks a
 * once-per-customer coupon; `customer`, the signed-in shopper, a sign-up
 * offer. Returns { coupon, amount } or { error }.
 */
export function checkCoupon(code, goods, email = '', customer = null) {
  const c = db.prepare('SELECT * FROM coupons WHERE code = ?').get(normalCode(code));
  if (!c || !c.active) return { error: 'That coupon code is not valid.' };
  const d = today();
  if (c.starts_on && d < c.starts_on) return { error: 'That coupon code is not valid yet.' };
  if (c.ends_on && d > c.ends_on) return { error: 'That coupon code has expired.' };
  if (c.max_uses && usesOf(c.code) >= c.max_uses) return { error: 'That coupon code has been used up.' };
  if (c.min_order > 0 && goods < c.min_order) {
    return { error: `This coupon needs an order of at least ${usd(c.min_order)}.` };
  }
  if (c.signup_only) {
    if (!customer) return { error: 'Log in or create an account to use this offer.' };
    if (usedBy(c.code, customer, email)) return { error: 'You have already used your sign-up offer.' };
  } else if (c.once_per_customer && email) {
    const used = db.prepare(`SELECT 1 FROM orders WHERE coupon_code = ? COLLATE NOCASE
                             AND lower(email) = ? AND status != 'cancelled'`).get(c.code, String(email).trim().toLowerCase());
    if (used) return { error: 'You have already used this coupon code.' };
  }
  const amount = c.kind === 'amount' ? Math.min(c.value, goods) : round(goods * Math.min(100, c.value) / 100);
  return {
    coupon: { code: c.code, kind: c.kind, value: c.value, ...(c.signup_only ? { signup: true } : {}) },
    amount: round(Math.max(0, Math.min(amount, goods))),
  };
}

/* Guessing codes: at most 15 wrong ones an hour from one address. In memory,
   so a restart forgets -- which only ever lets a real shopper back in. */
const misses = new Map();
const addressOf = req => String(req.headers['x-real-ip'] || req.headers['x-forwarded-for'] || req.ip || '').split(',')[0].trim();
export function tooManyCouponTries(req) {
  const hour = Date.now() - 3600e3;
  const list = (misses.get(addressOf(req)) || []).filter(t => t > hour);
  misses.set(addressOf(req), list);
  return list.length >= 15;
}
export function noteCouponMiss(req) {
  const who = addressOf(req);
  misses.set(who, [...(misses.get(who) || []), Date.now()]);
}

/* ------------------------------------------------------------------ admin */

export const couponsAdminRouter = Router();
couponsAdminRouter.use(requireAdmin);

function shape(c) {
  const uses = usesOf(c.code);
  const given = db.prepare(`SELECT COALESCE(SUM(coupon_discount), 0) s FROM orders
                            WHERE coupon_code = ? COLLATE NOCASE AND status != 'cancelled'`).get(c.code).s;
  return {
    id: c.id, code: c.code, kind: c.kind, value: c.value, minOrder: c.min_order,
    maxUses: c.max_uses, oncePerCustomer: !!c.once_per_customer, signupOnly: !!c.signup_only,
    startsOn: c.starts_on, endsOn: c.ends_on, active: !!c.active, note: c.note,
    createdAt: c.created_at, uses, discountGiven: round(given), state: stateOf(c, uses),
  };
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
/** the admin's form, checked; { cols } or { errors } */
function readForm(body = {}) {
  const errors = {};
  const code = normalCode(body.code);
  if (!/^[A-Z0-9_-]{3,32}$/.test(code)) errors.code = 'Use 3 to 32 letters, numbers, - or _.';
  const kind = body.kind === 'amount' ? 'amount' : 'percent';
  const value = Number(body.value);
  if (!(value > 0)) errors.value = 'Enter how much it takes off.';
  else if (kind === 'percent' && value > 100) errors.value = 'A percentage can be at most 100.';
  const minOrder = body.minOrder === '' || body.minOrder == null ? 0 : Number(body.minOrder);
  if (!(minOrder >= 0)) errors.minOrder = 'Enter an amount, or leave it empty.';
  const maxUses = body.maxUses === '' || body.maxUses == null ? null : Math.round(Number(body.maxUses));
  if (maxUses !== null && !(maxUses >= 1)) errors.maxUses = 'Enter a number, or leave it empty for no limit.';
  const startsOn = String(body.startsOn || '');
  const endsOn = String(body.endsOn || '');
  if (startsOn && !DATE.test(startsOn)) errors.startsOn = 'Pick a date.';
  if (endsOn && !DATE.test(endsOn)) errors.endsOn = 'Pick a date.';
  if (startsOn && endsOn && endsOn < startsOn) errors.endsOn = 'The end comes before the start.';
  return {
    errors,
    cols: {
      code, kind, value, min_order: minOrder || 0, max_uses: maxUses,
      once_per_customer: body.oncePerCustomer || body.signupOnly ? 1 : 0, signup_only: body.signupOnly ? 1 : 0,
      starts_on: startsOn, ends_on: endsOn,
      active: body.active === false ? 0 : 1, note: String(body.note || '').slice(0, 500),
    },
  };
}

couponsAdminRouter.get('/', (req, res) => {
  res.json(db.prepare('SELECT * FROM coupons ORDER BY created_at DESC, id DESC').all().map(shape));
});

/** the orders that used a coupon, newest first */
couponsAdminRouter.get('/:id/orders', (req, res) => {
  const c = db.prepare('SELECT code FROM coupons WHERE id = ?').get(Number(req.params.id));
  if (!c) return res.status(404).json({ error: 'No such coupon' });
  res.json(db.prepare(`SELECT reference, email, first_name, last_name, total, coupon_discount, status, created_at
                       FROM orders WHERE coupon_code = ? COLLATE NOCASE ORDER BY created_at DESC LIMIT 500`).all(c.code));
});

couponsAdminRouter.post('/', (req, res) => {
  const { cols, errors } = readForm(req.body);
  if (Object.keys(errors).length) return res.status(400).json({ error: 'Check the highlighted fields.', errors });
  if (db.prepare('SELECT 1 FROM coupons WHERE code = ?').get(cols.code)) {
    return res.status(409).json({ error: `There is already a coupon ${cols.code}.`, errors: { code: 'Already in use.' } });
  }
  const info = db.prepare(`INSERT INTO coupons (code, kind, value, min_order, max_uses, once_per_customer, signup_only,
                           starts_on, ends_on, active, note) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .run(cols.code, cols.kind, cols.value, cols.min_order, cols.max_uses, cols.once_per_customer, cols.signup_only,
         cols.starts_on, cols.ends_on, cols.active, cols.note);
  res.status(201).json(shape(db.prepare('SELECT * FROM coupons WHERE id = ?').get(Number(info.lastInsertRowid))));
});

couponsAdminRouter.put('/:id', (req, res) => {
  const id = Number(req.params.id);
  const old = db.prepare('SELECT * FROM coupons WHERE id = ?').get(id);
  if (!old) return res.status(404).json({ error: 'No such coupon' });
  const { cols, errors } = readForm(req.body);
  /* the code of a coupon already used stays as it is: the orders name it */
  if (cols.code !== old.code.toUpperCase() && usesOf(old.code)) {
    errors.code = 'This code is on orders already, so it cannot be renamed. Make a new coupon instead.';
  }
  if (Object.keys(errors).length) return res.status(400).json({ error: 'Check the highlighted fields.', errors });
  if (db.prepare('SELECT 1 FROM coupons WHERE code = ? AND id != ?').get(cols.code, id)) {
    return res.status(409).json({ error: `There is already a coupon ${cols.code}.`, errors: { code: 'Already in use.' } });
  }
  db.prepare(`UPDATE coupons SET code = ?, kind = ?, value = ?, min_order = ?, max_uses = ?, once_per_customer = ?,
              signup_only = ?, starts_on = ?, ends_on = ?, active = ?, note = ? WHERE id = ?`)
    .run(cols.code, cols.kind, cols.value, cols.min_order, cols.max_uses, cols.once_per_customer,
         cols.signup_only, cols.starts_on, cols.ends_on, cols.active, cols.note, id);
  res.json(shape(db.prepare('SELECT * FROM coupons WHERE id = ?').get(id)));
});

/* Deleting one that orders used keeps those orders as they are (they still
   show the code and what it took off); the code simply stops working. */
couponsAdminRouter.delete('/:id', (req, res) => {
  const info = db.prepare('DELETE FROM coupons WHERE id = ?').run(Number(req.params.id));
  if (!info.changes) return res.status(404).json({ error: 'No such coupon' });
  res.json({ ok: true });
});
