/**
 * Cart pricing and order placement.
 *
 * Prices are always recomputed here from the database. The browser sends only
 * variant ids and quantities, so a tampered basket cannot change what is charged.
 */
import { Router } from 'express';
import { CUSTOMER_COOKIE, customerFor } from '../customers.js';
import { randomBytes } from 'node:crypto';
import { db } from '../db.js';
import { applyBundles } from '../bundles.js';
import { applySale } from '../sale.js';
import { provider } from '../payments/provider.js';
import { cleanCustom, stampConsent, publicCustom } from '../custom-size.js';
import { shippingRules, regularShipping } from '../shipping.js';
import { checkCoupon, normalCode, tooManyCouponTries, noteCouponMiss } from '../coupons.js';
import { autoWelcome } from '../welcome.js';
import { shipmentOf } from '../carriers.js';
import { queueOrderEmail } from '../order-emails.js';
import { stockProblems, takeStock, returnStock } from '../stock.js';
import { queueOrderAlert } from '../alerts.js';
import { checkPhone } from '../phone.js';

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
 *
 * A line may also carry { urgent: true }: urgent delivery, chosen on the
 * product page or in the basket, charged per item in quote(). Never on a
 * custom-size line, which takes weeks to make.
 */
function priceBasket(lines) {
  const items = [];
  const problems = [];

  for (const line of Array.isArray(lines) ? lines : []) {
    const quantity = Math.max(1, Math.min(MAX_QTY, Number(line.quantity) || 1));
    let row = db.prepare(`
      SELECT v.*, p.slug, p.sku AS product_sku, p.name, p.line AS product_line, p.images, p.published, p.custom_price, p.custom_extra, c.slug AS category_slug
      FROM variants v JOIN products p ON p.id = v.product_id LEFT JOIN categories c ON c.id = p.category_id
      WHERE v.id = ?
    `).get(Number(line.variantId));

    if (!row || !row.published) { problems.push('An item in your basket is no longer available.'); continue; }

    let custom = null, key = String(row.id), extra = 0;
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
      /* a custom size: the largest size's price plus the product's extra (admin,
         shown "+$90"); the sale comes off the garment only, never the extra
         (sale.js), so "+$90" is what it adds. An old fixed custom price, not
         yet turned into an extra, still charges as it did. */
      if (row.custom_extra > 0) {
        extra = row.custom_extra;
        row.price = Math.round((row.price + extra) * 100) / 100;
      } else if (row.custom_price > 0) row.price = row.custom_price;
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
      ...(extra ? { customExtra: extra } : {}),
      ...(!custom && line.urgent ? { urgent: true } : {}),
    });
  }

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

  /* the sizes the shop counts: no more than are on the shelf (stock.js) */
  problems.push(...stockProblems(items));

  return { items, subtotal, discount, discounts, problems };
}

const round = n => Math.round(n * 100) / 100;

/**
 * The whole bill, the same for the basket and the order:
 *
 *   subtotal - discount (sale, bundles) - coupon  = the products
 *   + regular delivery (free when the products come to the threshold or more)
 *   + urgent delivery, per item marked urgent
 *
 * `email`, when known, also checks a once-per-customer coupon. A coupon that
 * does not apply comes back as couponError and takes nothing off. With no
 * code typed, a signed-in shopper who has not used the sign-up offer gets it
 * (welcome.js), marked `auto`.
 */
function quote(body, req, email = '') {
  const customer = customerFor(req.cookies?.[CUSTOMER_COOKIE]);
  const { items, subtotal, discount, discounts, problems } = priceBasket(body?.items);
  const rules = shippingRules();
  const afterOffers = round(subtotal - discount);

  let coupon = null, couponDiscount = 0, couponError = '';
  const code = normalCode(body?.coupon);
  if (code && items.length) {
    if (tooManyCouponTries(req)) {
      couponError = 'Too many coupon codes tried. Please wait an hour and try again.';
    } else {
      const found = checkCoupon(code, afterOffers, email, customer);
      if (found.error) {
        couponError = found.error;
        if (found.error === 'That coupon code is not valid.') noteCouponMiss(req);   // a guess
      } else {
        coupon = { ...found.coupon, amount: found.amount };
        couponDiscount = found.amount;
      }
    }
  } else if (items.length) {
    const welcome = autoWelcome(customer, afterOffers, email);
    if (welcome) {
      coupon = { ...welcome.coupon, amount: welcome.amount, auto: true };
      couponDiscount = welcome.amount;
    }
  }

  const goods = round(afterOffers - couponDiscount);
  const shipping = regularShipping(goods, rules);
  const urgentCount = items.reduce((n, i) => n + (i.urgent ? i.quantity : 0), 0);
  const urgentFee = round(urgentCount * rules.urgentPerItem);
  return {
    items, subtotal, discount, discounts, problems,
    coupon, couponDiscount, couponError,
    shipping, urgentFee, urgentCount,
    total: round(goods + shipping + urgentFee),
    rules,
  };
}

/** POST /api/cart — the browser's basket, priced by the server. */
orderRouter.post('/cart', (req, res) => {
  const signedIn = customerFor(req.cookies?.[CUSTOMER_COOKIE]);
  const q = quote(req.body, req, signedIn?.email || '');
  res.json({
    items: q.items,
    subtotal: q.subtotal,
    discount: q.discount,
    discounts: q.discounts,
    coupon: q.coupon,
    couponError: q.couponError,
    shipping: q.shipping,
    urgentFee: q.urgentFee,
    urgentCount: q.urgentCount,
    rules: { standard: q.rules.standard, freeThreshold: q.rules.freeThreshold, urgentPerItem: q.rules.urgentPerItem },
    shippingNote: q.rules.note,
    total: q.total,
    count: q.items.reduce((n, i) => n + i.quantity, 0),
    paymentProvider: provider.name,   // 'stripe' or 'demo': what the checkout says and does
    problems: q.problems,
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
  /* the phone is required (Dec 2026: the shop calls customers who do not
     answer email) and must be a real number; a US one is kept tidied */
  const phone = checkPhone(body.phone, body.country);
  if (phone.ok) body.phone = phone.value;
  else errors.phone = phone.error;

  const q = quote(body, req, String(body.email || ''));
  const { items, subtotal, discounts, problems, shipping, urgentFee, total } = q;
  if (!items.length) errors.items = 'Your basket is empty.';
  if (problems.length) errors.items = problems.join(' ');
  if (q.couponError) errors.coupon = q.couponError;
  if (Object.keys(errors).length) return res.status(400).json({ errors });

  /* every saving in one figure, as before; the coupon's share in its own */
  const discount = round(q.discount + q.couponDiscount);
  const reference = `TB${Date.now().toString(36).toUpperCase()}${randomBytes(2).toString('hex').toUpperCase()}`;
  stampConsent(items, req, reference);   // a custom size's signed form: when, where from, which order

  const info = db.prepare(`
    INSERT INTO orders (reference, email, first_name, last_name, phone, address1, address2,
                        city, region, postcode, country, notes, items, subtotal, discount,
                        shipping, urgent_fee, coupon_code, coupon_discount, total, status, payment_state, customer_id, lang, stock_taken)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', 'unpaid', ?, ?, 0)
  `).run(
    reference, String(body.email).trim(), String(body.firstName).trim(), String(body.lastName).trim(),
    String(body.phone || '').trim(), String(body.address1).trim(), String(body.address2 || '').trim(),
    String(body.city).trim(), String(body.region || '').trim(), String(body.postcode).trim(),
    String(body.country || 'US').trim(), String(body.notes || '').slice(0, 2000),
    JSON.stringify(items), subtotal, discount, shipping, urgentFee, q.coupon?.code || '', q.couponDiscount, total,
    customerFor(req.cookies?.[CUSTOMER_COOKIE])?.id ?? null,   // the signed-in shopper, if any
    body.lang === 'es' ? 'es' : 'en',                          // the language of their emails
  );

  // the payment provider is handed the discounted total, not the gross one;
  // its "shipping" is all the delivery charged, regular and urgent
  const order = { id: Number(info.lastInsertRowid), reference, email: body.email,
                  items, subtotal, discount, discounts, couponCode: q.coupon?.code || '',
                  shipping: round(shipping + urgentFee), total,
                  lang: body.lang === 'es' ? 'es' : 'en' };   // the shopper's page language, for the return URL

  /* its sizes come off the shelf now, before anything is awaited, so the
     check above and this cannot be split by another order (stock.js) */
  takeStock(order.id);

  let payment;
  try {
    payment = await provider.createPayment(order);
  } catch (err) {
    returnStock(order.id);   // no payment page: the order goes no further
    return res.status(502).json({ errors: { payment: err.message } });
  }

  db.prepare('UPDATE orders SET payment_ref = ?, payment_state = ? WHERE id = ?')
    .run(payment.reference || '', payment.state || 'unpaid', order.id);
  // no payment page to come back from (the demo checkout): confirm by email now;
  // with Stripe the email waits for the payment (payments/stripe.js)
  if (!payment.redirectUrl) {
    queueOrderEmail(order.id, 'confirmation');
    queueOrderAlert(order.id);   // the owner hears of it now (alerts.js)
  }

  res.status(201).json({
    reference,
    total,
    redirectUrl: payment.redirectUrl || null,
    provider: provider.name,
  });
});

/** GET /api/orders/:reference — order lookup, used by the confirmation and tracking pages. */
orderRouter.get('/orders/:reference', async (req, res) => {
  let row = db.prepare('SELECT * FROM orders WHERE reference = ?').get(req.params.reference.toUpperCase());
  if (!row) return res.status(404).json({ error: 'No order with that reference.' });

  /* back from Stripe: ask it how the payment went, in case its notice to us
     (the webhook) has not arrived yet -- only while it is still awaited */
  if (row.payment_state === 'awaiting_payment' && String(row.payment_ref).startsWith('cs_')) {
    try {
      await provider.confirm(row);
      row = db.prepare('SELECT * FROM orders WHERE id = ?').get(row.id);
    } catch { /* Stripe unreachable: show what we know */ }
  }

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
    /* the sale and bundles; the coupon separately */
    discount: round((row.discount || 0) - (row.coupon_discount || 0)),
    couponCode: row.coupon_code || '',
    couponDiscount: row.coupon_discount || 0,
    shipping: row.shipping,
    urgentFee: row.urgent_fee || 0,
    total: row.total,
    /* the carrier, tracking number and the carrier's tracking page (carriers.js) */
    shipment: shipmentOf(row),
  });
});
