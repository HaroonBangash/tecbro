/**
 * Cart pricing and order placement.
 *
 * Prices are always recomputed here from the database. The browser sends only
 * variant ids and quantities, so a tampered basket cannot change what is charged.
 */
import { Router } from 'express';
import { CUSTOMER_COOKIE, customerFor } from '../customers.js';
import { randomBytes } from 'node:crypto';
import { db, getContent } from '../db.js';
import { applyBundles } from '../bundles.js';
import { applySale } from '../sale.js';
import { provider } from '../payments/provider.js';
import { cleanCustom, stampConsent, publicCustom } from '../custom-size.js';

export const orderRouter = Router();

const MAX_QTY = 99;

/**
 * Resolves [{variantId, quantity}] into priced lines straight from the database.
 *
 * A custom-size line also carries { id, custom }: made to the measurements in
 * `custom`, priced as the product's dearest variant in the same colour (the
 * largest size), whatever variant the browser sent, and not held to stock --
 * it is made to order. Each line comes back with a `key`: the variant id, or
 * "c:<id>" for a custom line, so two custom lines of one product stay apart.
 */
function priceBasket(lines) {
  const items = [];
  const problems = [];

  for (const line of Array.isArray(lines) ? lines : []) {
    const quantity = Math.max(1, Math.min(MAX_QTY, Number(line.quantity) || 1));
    let row = db.prepare(`
      SELECT v.*, p.slug, p.sku AS product_sku, p.name, p.line AS product_line, p.images, p.published, c.slug AS category_slug
      FROM variants v JOIN products p ON p.id = v.product_id LEFT JOIN categories c ON c.id = p.category_id
      WHERE v.id = ?
    `).get(Number(line.variantId));

    if (!row || !row.published) { problems.push('An item in your basket is no longer available.'); continue; }

    let custom = null, key = String(row.id);
    if (line.custom) {
      const id = String(line.id || '');
      const sizes = db.prepare('SELECT COUNT(DISTINCT size) AS n FROM variants WHERE product_id = ?').get(row.product_id).n;
      const checked = sizes > 1 ? cleanCustom(line.custom, row.category_slug) : { error: 'This product is not made to custom sizes.' };
      if (!/^[a-z0-9]{1,16}$/.test(id) || checked.error) {
        problems.push(`${row.product_line} ${row.name} (custom size): ${checked.error || 'not readable.'}`);
        continue;
      }
      row = { ...row, ...db.prepare(`
        SELECT * FROM variants WHERE product_id = ? AND color IS ? ORDER BY price DESC, id DESC LIMIT 1
      `).get(row.product_id, row.color) };
      custom = checked.custom;
      key = `c:${id}`;
      /* its own code, not the largest size's: what is packed is made to measure */
      row.sku = [row.product_sku, 'CUSTOM', row.color].filter(Boolean).join('-').toUpperCase();
    } else if (!row.in_stock) {
      problems.push(`${row.product_line} ${row.name} (${row.size}) is out of stock.`); continue;
    }

    let image = '';
    try { image = JSON.parse(row.images)[0] || ''; } catch { /* no image */ }

    items.push({
      key,
      variantId: row.id,
      productSlug: row.slug,
      sku: row.sku,
      title: [row.product_line, row.name].filter(Boolean).join(' '),
      /* the parts, so a Spanish basket's title is rebuilt from the translated name (i18n.js) */
      line: row.product_line || '',
      name: row.name,
      size: custom ? 'Custom' : row.size,
      color: row.color,
      price: row.price,
      quantity,
      lineTotal: Math.round(row.price * quantity * 100) / 100,
      image,
      ...(custom ? { custom } : {}),
    });
  }

  const shippingRules = getContent('shipping') || { standard: 0, expedited: 24, freeThreshold: 0 };
  const subtotal = Math.round(items.reduce((sum, i) => sum + i.lineTotal, 0) * 100) / 100;

  /* Discounts are worked out here, from the lines themselves, so every caller
     of priceBasket gets the same answer: the cart, the checkout and the order
     written to the database cannot disagree about the total.

     The sale comes off first, and the bundle ladder then runs on the reduced
     prices -- so a product that is both in the sale and in a bundle is
     discounted once at the sale price rather than twice. That is the
     conservative order: it can only discount less than the other way round,
     never more.

     The whole thing is clamped to the subtotal, so a misconfigured sale or
     bundle can never produce a negative order. */
  const sale = applySale(items);
  const { discount: bundleOff, applied: bundlesApplied } = applyBundles(sale.adjusted);

  const raw = Math.round((sale.discount + bundleOff) * 100) / 100;
  const discount = Math.min(raw, subtotal);
  const discounts = [...(sale.applied ? [sale.applied] : []), ...bundlesApplied];

  return { items, subtotal, discount, discounts, problems, shippingRules };
}

function shippingFor(method, subtotal, rules) {
  if (method === 'expedited') return Number(rules.expedited) || 0;
  if (rules.freeThreshold && subtotal < rules.freeThreshold) return Number(rules.standard) || 0;
  return Number(rules.standard) || 0;
}

/** POST /api/cart — the browser's basket, priced by the server. */
orderRouter.post('/cart', (req, res) => {
  const { items, subtotal, discount, discounts, problems, shippingRules } = priceBasket(req.body?.items);
  const method = req.body?.shippingMethod === 'expedited' ? 'expedited' : 'standard';
  // shipping is still quoted on the gross subtotal, which is what it did before
  const shipping = shippingFor(method, subtotal, shippingRules);
  res.json({
    items,
    subtotal,
    discount,
    discounts,
    shipping,
    shippingMethod: method,
    shippingNote: shippingRules.note || '',
    total: Math.round((subtotal - discount + shipping) * 100) / 100,
    count: items.reduce((n, i) => n + i.quantity, 0),
    problems,
  });
});

const REQUIRED = [
  ['email', 'Email address'],
  ['firstName', 'First name'],
  ['lastName', 'Last name'],
  ['address1', 'Address'],
  ['city', 'City'],
  ['postcode', 'Postcode'],
];

/** POST /api/orders — validate, price, store, hand to the payment provider. */
orderRouter.post('/orders', async (req, res) => {
  const body = req.body || {};
  const errors = {};

  for (const [field, label] of REQUIRED) {
    if (!String(body[field] || '').trim()) errors[field] = `${label} is required.`;
  }
  if (body.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(body.email)) {
    errors.email = 'That email address does not look right.';
  }

  const { items, subtotal, discount, discounts, problems, shippingRules } = priceBasket(body.items);
  if (!items.length) errors.items = 'Your basket is empty.';
  if (problems.length) errors.items = problems.join(' ');
  if (Object.keys(errors).length) return res.status(400).json({ errors });

  const method = body.shippingMethod === 'expedited' ? 'expedited' : 'standard';
  const shipping = shippingFor(method, subtotal, shippingRules);
  const total = Math.round((subtotal - discount + shipping) * 100) / 100;
  const reference = `TB${Date.now().toString(36).toUpperCase()}${randomBytes(2).toString('hex').toUpperCase()}`;
  stampConsent(items, req, reference);   // a custom size's signed form: when, where from, which order

  const info = db.prepare(`
    INSERT INTO orders (reference, email, first_name, last_name, phone, address1, address2,
                        city, region, postcode, country, notes, items, subtotal, discount,
                        shipping, total, status, payment_state, customer_id)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', 'unpaid', ?)
  `).run(
    reference, String(body.email).trim(), String(body.firstName).trim(), String(body.lastName).trim(),
    String(body.phone || '').trim(), String(body.address1).trim(), String(body.address2 || '').trim(),
    String(body.city).trim(), String(body.region || '').trim(), String(body.postcode).trim(),
    String(body.country || 'US').trim(), String(body.notes || '').slice(0, 2000),
    JSON.stringify(items), subtotal, discount, shipping, total,
    customerFor(req.cookies?.[CUSTOMER_COOKIE])?.id ?? null,   // the signed-in shopper, if any
  );

  // the payment provider is handed the discounted total, not the gross one
  const order = { id: Number(info.lastInsertRowid), reference, email: body.email,
                  items, subtotal, discount, discounts, shipping, total,
                  lang: body.lang === 'es' ? 'es' : 'en' };   // the shopper's page language, for the return URL

  let payment;
  try {
    payment = await provider.createPayment(order);
  } catch (err) {
    return res.status(502).json({ errors: { payment: err.message } });
  }

  db.prepare('UPDATE orders SET payment_ref = ?, payment_state = ? WHERE id = ?')
    .run(payment.reference || '', payment.state || 'unpaid', order.id);

  res.status(201).json({
    reference,
    total,
    redirectUrl: payment.redirectUrl || null,
    provider: provider.name,
  });
});

/** GET /api/orders/:reference — order lookup, used by the confirmation and tracking pages. */
orderRouter.get('/orders/:reference', (req, res) => {
  const row = db.prepare('SELECT * FROM orders WHERE reference = ?').get(req.params.reference.toUpperCase());
  if (!row) return res.status(404).json({ error: 'No order with that reference.' });

  // the tracking page asks for the email too, so a reference alone leaks nothing
  const email = String(req.query.email || '').toLowerCase().trim();
  if (email && email !== row.email.toLowerCase()) {
    return res.status(404).json({ error: 'No order with that reference and email.' });
  }

  let items = [];
  try { items = JSON.parse(row.items); } catch { /* corrupt snapshot */ }

  res.json({
    reference: row.reference,
    status: row.status,
    paymentState: row.payment_state,
    provider: provider.name,
    placedAt: row.created_at,
    email: email ? row.email : row.email.replace(/^(.).*(@.*)$/, '$1•••$2'),
    name: `${row.first_name} ${row.last_name}`.trim(),
    address: [row.address1, row.address2, row.city, row.region, row.postcode, row.country]
      .filter(Boolean).join(', '),
    items: items.map(publicCustom),
    subtotal: row.subtotal,
    discount: row.discount || 0,
    shipping: row.shipping,
    total: row.total,
  });
});
