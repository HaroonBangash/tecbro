/**
 * Stripe, taking real payments (Nov 2026).
 *
 * The shopper pays on Stripe Checkout, Stripe's own hosted page: cards, Apple
 * Pay, Google Pay, Link and whatever else is switched on in the Stripe
 * dashboard (Settings > Payment methods) -- nothing here names the methods,
 * so turning one on there is all it takes. The card never reaches this server.
 *
 *   1. checkout -> createPayment(): a Checkout Session for the order, priced
 *      exactly as the server priced it (each line at its price, the order's
 *      savings as a one-off Stripe coupon, delivery as the shipping rate), so
 *      Stripe's total is the order's total to the cent;
 *   2. the shopper pays and is sent back to /order/<reference>;
 *   3. Stripe tells us (the webhook, POST /api/payments/stripe/webhook,
 *      signature checked) and the order turns paid; the order page also asks
 *      Stripe directly on the way back, so it is right even if the webhook
 *      is late. A session left unpaid expires after a day and its order is
 *      cancelled (which also frees a coupon it used).
 *
 * Talks to Stripe's REST API with fetch -- no package to install. The keys
 * live in server/data/payments.json (never in git), entered in the admin
 * (Payments); STRIPE_SECRET_KEY in the environment works too.
 */
import { Router, raw } from 'express';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { db, DATA_DIR } from '../db.js';
import { customSummary } from '../custom-size.js';
import { queueOrderEmail } from '../order-emails.js';
import { takeStock, returnStock } from '../stock.js';
import { queueOrderAlert } from '../alerts.js';
import { requireAdmin } from '../auth.js';

const FILE = resolve(DATA_DIR, 'payments.json');
const API = process.env.STRIPE_API_BASE || 'https://api.stripe.com/v1';   // overridable only for local tests
const KEY_SHAPE = /^(sk|rk)_(test|live)_[A-Za-z0-9]{10,}$/;
export const WEBHOOK_PATH = '/api/payments/stripe/webhook';
const EVENTS = ['checkout.session.completed', 'checkout.session.async_payment_succeeded',
  'checkout.session.async_payment_failed', 'checkout.session.expired'];

const site = () => (process.env.PUBLIC_WEB_URL || 'http://127.0.0.1:3000').replace(/\/$/, '');

/* ------------------------------------------------------------- settings */
function read() {
  try { return existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf8')) : {}; } catch { return {}; }
}
function write(s) { writeFileSync(FILE, JSON.stringify(s, null, 2), { mode: 0o600 }); }

const secretKey = () => read().secretKey || process.env.STRIPE_SECRET_KEY || '';
const modeOf = key => (/_live_/.test(key) ? 'live' : /_test_/.test(key) ? 'test' : '');

/** is Stripe taking the payments? (a key, and switched on) */
export function stripeActive() {
  const s = read();
  return !!secretKey() && (s.enabled ?? !!process.env.STRIPE_SECRET_KEY);
}

/** what the admin sees: never the key itself, only its end */
export function stripeSettings() {
  const s = read(), key = secretKey();
  return {
    connected: !!key,
    enabled: stripeActive(),
    mode: modeOf(key),
    keyEnd: key ? key.slice(-4) : '',
    account: s.account || null,
    webhook: s.webhookId ? { id: s.webhookId, url: s.webhookUrl } : null,
  };
}

/* ------------------------------------------------------------ the API */
/** Stripe's form encoding: a[b][0][c]=v */
function form(obj, prefix = '', out = new URLSearchParams()) {
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined || v === null) continue;
    const key = prefix ? `${prefix}[${k}]` : k;
    if (typeof v === 'object') form(v, key, out);
    else out.append(key, String(v));
  }
  return out;
}

async function stripe(method, path, params, key = secretKey()) {
  if (!key) throw new Error('Stripe is not connected.');
  const res = await fetch(API + path + (method === 'GET' && params ? `?${form(params)}` : ''), {
    method,
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/x-www-form-urlencoded', 'Stripe-Version': '2024-06-20' },
    body: method === 'GET' ? undefined : form(params || {}),
    signal: AbortSignal.timeout(20000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error?.message || `Stripe answered ${res.status}`);
  return data;
}

/* ------------------------------------------------- connecting (the admin) */
/**
 * Checks a secret key with Stripe, keeps it, and points a webhook at this
 * site (made fresh, so its signing secret is known).
 */
export async function connectStripe({ secretKey: key, enabled }) {
  const s = read();
  if (key !== undefined) {
    key = String(key).trim();
    if (!KEY_SHAPE.test(key)) throw new Error('That does not look like a Stripe secret key (sk_test_... or sk_live_...).');
    const account = await stripe('GET', '/account', null, key);
    s.account = { id: account.id, name: account.business_profile?.name || account.settings?.dashboard?.display_name || account.email || account.id,
                  country: account.country, chargesEnabled: !!account.charges_enabled };
    /* the webhook: any older one of ours (this URL) out, a new one in */
    const url = site() + WEBHOOK_PATH;
    const list = await stripe('GET', '/webhook_endpoints', { limit: 100 }, key);
    for (const w of list.data || []) if (w.url === url) await stripe('DELETE', `/webhook_endpoints/${w.id}`, null, key);
    const hook = await stripe('POST', '/webhook_endpoints', {
      url, enabled_events: EVENTS, description: 'Tecbro website: orders paid / expired',
    }, key);
    s.secretKey = key; s.webhookId = hook.id; s.webhookUrl = url; s.webhookSecret = hook.secret;
    if (enabled === undefined) s.enabled = s.enabled ?? false;
  }
  if (enabled !== undefined) {
    if (enabled && !s.secretKey && !process.env.STRIPE_SECRET_KEY) throw new Error('Connect a Stripe key first.');
    s.enabled = !!enabled;
  }
  write(s);
  return stripeSettings();
}

export function disconnectStripe() {
  write({});
  return stripeSettings();
}

/* --------------------------------------------------------------- paying */
const cents = n => Math.round(Number(n) * 100);
const pictureUrl = image => {
  if (!image) return undefined;
  if (/^https?:/.test(image)) return image;
  if (image.startsWith('uploads/')) return `${site()}/${image}`;
  if (image.includes('/')) return `${site()}/img/${image}`;
  return `${site()}/img/products/${image}${/\.\w{3,4}$/.test(image) ? '' : '.webp'}`;
};

export const stripeProvider = {
  name: 'stripe',

  /** a Checkout Session priced as the server priced the order */
  async createPayment(order) {
    const lang = order.lang === 'es' ? '/es' : '';
    const discounts = [];
    if (order.discount > 0) {
      const coupon = await stripe('POST', '/coupons', {
        amount_off: cents(order.discount), currency: 'usd', duration: 'once', max_redemptions: 1,
        name: order.couponCode ? `Savings incl. ${order.couponCode}`.slice(0, 40) : 'Savings',
        metadata: { order_reference: order.reference },
      });
      discounts.push({ coupon: coupon.id });
    }
    const urgent = (order.items || []).some(i => i.urgent);
    const session = await stripe('POST', '/checkout/sessions', {
      mode: 'payment',
      customer_email: order.email,
      client_reference_id: order.reference,
      locale: lang ? 'es' : 'auto',
      line_items: order.items.map(item => ({
        quantity: item.quantity,
        price_data: {
          currency: 'usd',
          unit_amount: cents(item.price),
          product_data: {
            name: item.title.slice(0, 250),
            description: [item.size, item.color, item.custom && `Made to measure: ${customSummary(item.custom)}`,
                          item.urgent && 'Urgent delivery'].filter(Boolean).join(' / ').slice(0, 500) || undefined,
            images: pictureUrl(item.image) ? [pictureUrl(item.image)] : undefined,
          },
        },
      })),
      discounts: discounts.length ? discounts : undefined,
      shipping_options: [{
        shipping_rate_data: {
          type: 'fixed_amount',
          fixed_amount: { amount: cents(order.shipping), currency: 'usd' },
          display_name: urgent ? 'Delivery, with urgent items' : order.shipping > 0 ? 'Regular delivery' : 'Free delivery',
        },
      }],
      metadata: { order_reference: order.reference },
      payment_intent_data: { metadata: { order_reference: order.reference }, description: `Tecbro order ${order.reference}` },
      success_url: `${site()}${lang}/order/${order.reference}?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${site()}${lang}/checkout?cancelled=1`,
    });
    return { reference: session.id, state: 'awaiting_payment', redirectUrl: session.url };
  },

  /** asks Stripe how the order's session stands, and records it */
  async confirm(order) {
    if (!order.payment_ref?.startsWith('cs_')) return { state: order.payment_state };
    const session = await stripe('GET', `/checkout/sessions/${order.payment_ref}`);
    return { state: recordSession(session) || order.payment_state };
  },

  async savedMethods() { return []; },
};

/** a session's outcome onto its order; returns the order's payment state */
function recordSession(session, failed = false) {
  const ref = session.client_reference_id || session.metadata?.order_reference;
  if (!ref) return null;
  const order = db.prepare('SELECT id, status, payment_state FROM orders WHERE reference = ?').get(ref);
  if (!order) return null;
  if (session.payment_status === 'paid' || session.payment_status === 'no_payment_required') {
    if (order.payment_state !== 'paid') {
      db.prepare(`UPDATE orders SET payment_state = 'paid', payment_ref = ?,
                  status = CASE WHEN status IN ('pending', 'cancelled') THEN 'processing' ELSE status END WHERE id = ?`)
        .run(session.id, order.id);
      takeStock(order.id);   // paid after all, even if it had been cancelled: off the shelf again
    }
    queueOrderEmail(order.id, 'confirmation');   // once only: order-emails.js keeps track
    queueOrderAlert(order.id);                   // the owner hears of it, once (alerts.js)
    return 'paid';
  }
  if (failed && order.payment_state !== 'paid') {   /* a bank debit that bounced */
    db.prepare("UPDATE orders SET payment_state = 'failed' WHERE id = ?").run(order.id);
    return 'failed';
  }
  if (session.status === 'expired' && order.payment_state !== 'paid') {
    db.prepare(`UPDATE orders SET payment_state = 'expired', status = CASE WHEN status = 'pending' THEN 'cancelled' ELSE status END WHERE id = ?`)
      .run(order.id);
    if (order.status === 'pending') returnStock(order.id);   // never paid: its sizes go back
    return 'expired';
  }
  return order.payment_state;
}

/* -------------------------------------------------------------- webhook */
/** Stripe-Signature: t=..., v1=... -- HMAC-SHA256 of "t.body", within 5 minutes */
function verify(body, header, secret) {
  if (!header || !secret) return false;
  const parts = Object.fromEntries(header.split(',').map(p => p.split('=')).filter(p => p.length === 2)
    .map(([k, v]) => [k, v]));
  const sigs = header.split(',').filter(p => p.startsWith('v1=')).map(p => p.slice(3));
  const t = Number(parts.t);
  if (!t || !sigs.length || Math.abs(Date.now() / 1000 - t) > 300) return false;
  const want = createHmac('sha256', secret).update(`${t}.${body}`).digest('hex');
  return sigs.some(s => s.length === want.length && timingSafeEqual(Buffer.from(s), Buffer.from(want)));
}

/** mounted before express.json: the signature is over the raw body */
export const stripeWebhookRouter = Router();
stripeWebhookRouter.post(WEBHOOK_PATH, raw({ type: '*/*', limit: '1mb' }), (req, res) => {
  const body = req.body?.toString('utf8') || '';
  if (!verify(body, req.get('stripe-signature'), read().webhookSecret)) {
    return res.status(400).json({ error: 'Bad signature' });
  }
  let event;
  try { event = JSON.parse(body); } catch { return res.status(400).json({ error: 'Bad JSON' }); }
  if (EVENTS.includes(event.type) && event.data?.object?.object === 'checkout.session') {
    try { recordSession(event.data.object, event.type === 'checkout.session.async_payment_failed'); }
    catch (err) { console.error('stripe webhook:', err.message); }
  }
  res.json({ received: true });
});

/* ---------------------------------------------------------------- admin */
export const paymentsAdminRouter = Router();
paymentsAdminRouter.use(requireAdmin);
paymentsAdminRouter.get('/', (req, res) => res.json({ ...stripeSettings(), webhookUrl: site() + WEBHOOK_PATH }));
/* { secretKey } to connect (checked with Stripe, webhook made); { enabled } to switch on or off */
paymentsAdminRouter.put('/', async (req, res) => {
  try { res.json({ ...(await connectStripe(req.body || {})), webhookUrl: site() + WEBHOOK_PATH }); }
  catch (err) { res.status(400).json({ error: err.message }); }
});
paymentsAdminRouter.delete('/', (req, res) => res.json({ ...disconnectStripe(), webhookUrl: site() + WEBHOOK_PATH }));
