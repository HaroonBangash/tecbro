/**
 * How many of each size the shop has (admin › Products › a product, the
 * Quantity column; Dec 2026).
 *
 * variants.quantity is the count on the shelf, or NULL for "not counted" --
 * every product started that way, and one stays that way until the shop types
 * a number, so nothing changes for products nobody has counted. A counted
 * size at 0 is sold out on the shop by itself; the In stock tick box still
 * switches a size off by hand.
 *
 * An order takes its sizes off the moment it is placed (takeStock), so two
 * people cannot buy the last one: placing an order runs start to finish
 * without waiting on anything, the check in priceBasket and the taking
 * together. It gives them back (returnStock) if it is cancelled or its card
 * payment never completes (Stripe's session expires), and takes them again
 * if a cancelled order comes back. orders.stock_taken records which, so
 * nothing is taken or given back twice; orders placed before the shop counted
 * (stock_taken -1) are never touched.
 *
 * Made-to-measure lines are made to order: they take nothing. A return does
 * not go back on the shelf by itself -- the shop checks the garment first and
 * adds it back in the product.
 */
import { db } from './db.js';

/* the columns, variants.quantity and orders.stock_taken, are added in db.js */

/** a count as stored: a whole number from 0, or null for not counted */
export const cleanQuantity = q => (q === null || q === undefined || q === '' ? null
  : Number.isFinite(Number(q)) ? Math.max(0, Math.min(1e6, Math.floor(Number(q)))) : null);

/**
 * The basket's sizes against the shelf: a sentence for each that asks for
 * more than there is. `items` are priceBasket's lines.
 */
export function stockProblems(items) {
  const want = new Map();
  for (const i of items) if (!i.custom) want.set(i.variantId, (want.get(i.variantId) || 0) + i.quantity);
  const out = [];
  for (const [id, n] of want) {
    const v = db.prepare('SELECT quantity FROM variants WHERE id = ?').get(id);
    if (!v || v.quantity === null || v.quantity >= n) continue;
    const item = items.find(i => i.variantId === id);
    const what = `${item.title} (${[item.size, item.color].filter(Boolean).join(', ')})`;
    out.push(v.quantity > 0 ? `Only ${v.quantity} left of ${what}: lower the quantity to ${v.quantity}.` : `${what} has just sold out.`);
  }
  return out;
}

function lines(orderId) {
  const row = db.prepare('SELECT items, stock_taken FROM orders WHERE id = ?').get(orderId);
  if (!row) return null;
  let items = [];
  try { items = JSON.parse(row.items); } catch { /* none */ }
  return { taken: row.stock_taken === 1, old: row.stock_taken < 0, items: items.filter(i => !i.custom && i.variantId) };
}

/** take an order's sizes off the shelf (once) */
export function takeStock(orderId) {
  const o = lines(orderId);
  if (!o || o.old || o.taken) return;
  const take = db.prepare('UPDATE variants SET quantity = MAX(quantity - ?, 0) WHERE id = ? AND quantity IS NOT NULL');
  db.exec('BEGIN');
  try {
    for (const i of o.items) take.run(Number(i.quantity) || 0, i.variantId);
    db.prepare('UPDATE orders SET stock_taken = 1 WHERE id = ?').run(orderId);
    db.exec('COMMIT');
  } catch (err) { db.exec('ROLLBACK'); console.warn('stock: could not take', err.message); }
}

/** put an order's sizes back (once), when it is cancelled or never paid */
export function returnStock(orderId) {
  const o = lines(orderId);
  if (!o || o.old || !o.taken) return;
  const give = db.prepare('UPDATE variants SET quantity = quantity + ? WHERE id = ? AND quantity IS NOT NULL');
  db.exec('BEGIN');
  try {
    for (const i of o.items) give.run(Number(i.quantity) || 0, i.variantId);
    db.prepare('UPDATE orders SET stock_taken = 0 WHERE id = ?').run(orderId);
    db.exec('COMMIT');
  } catch (err) { db.exec('ROLLBACK'); console.warn('stock: could not return', err.message); }
}

/** an order's status changed (admin, or a payment): keep the shelf in step */
export function stockForStatus(orderId, status) {
  if (status === 'cancelled') returnStock(orderId);
  else takeStock(orderId);
}

