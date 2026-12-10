/**
 * Returns (Dec 2026): a signed-in shopper asks to send items back from their
 * account (Returns), and the shop handles it in admin › Returns.
 *
 * The rules are the Returns Policy's (page.returns-policy):
 *   - within RETURN_DAYS of the order shipping (orders.shipped_at, stamped
 *     when the admin first sets it to Shipped or Delivered; the order date for
 *     orders older than that column)
 *   - shipped or delivered orders only (a pending one is cancelled instead)
 *   - never a made-to-measure item: those are final sale
 *   - a refund, not an exchange (the policy offers none); the shop emails a
 *     prepaid label once it approves the request
 * A line can be returned up to the quantity bought, less what is already in
 * a request that was not turned down.
 *
 *   GET  /api/account/returns        their requests, and what each order can still send back
 *   POST /api/account/returns        { order, items: [{ line, quantity }], reason, details, confirm }
 *   GET  /api/admin/returns          every request, newest first
 *   PUT  /api/admin/returns/:id      { status, note, refundAmount }
 *
 * Emails (best effort, from the orders mailbox): the shopper's receipt and a
 * note to the shop when one is asked for, and the shopper's update whenever
 * the admin moves it on.
 */
import { Router } from 'express';
import { randomBytes } from 'node:crypto';
import MailComposer from 'nodemailer/lib/mail-composer/index.js';
import { db } from './db.js';
import { requireAdmin } from './auth.js';
import { CUSTOMER_COOKIE, customerFor } from './customers.js';
import { orderMailbox } from './order-emails.js';
import { settings } from './outreach/store.js';
import { transportFor, fileInSent } from './outreach/mail.js';

export const RETURN_DAYS = 30;
export const REASONS = ['too-small', 'too-large', 'not-as-described', 'damaged', 'wrong-item', 'not-warm-enough', 'changed-mind', 'other'];
const STATUSES = ['requested', 'approved', 'rejected', 'received', 'refunded'];

db.exec(`
CREATE TABLE IF NOT EXISTS returns (
  id              INTEGER PRIMARY KEY,
  reference       TEXT NOT NULL UNIQUE,
  order_id        INTEGER NOT NULL,
  order_reference TEXT NOT NULL,
  customer_id     INTEGER,
  email           TEXT NOT NULL,
  name            TEXT NOT NULL DEFAULT '',
  items           TEXT NOT NULL,                  -- [{ line, title, sku, size, color, image, price, quantity }]
  reason          TEXT NOT NULL,
  details         TEXT NOT NULL DEFAULT '',
  status          TEXT NOT NULL DEFAULT 'requested',
  admin_note      TEXT NOT NULL DEFAULT '',
  refund_amount   REAL,
  lang            TEXT NOT NULL DEFAULT 'en',
  created_at      TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at      TEXT NOT NULL DEFAULT (datetime('now'))
)`);
/* when the order first went out: the start of its return window */
try { db.exec("ALTER TABLE orders ADD COLUMN shipped_at TEXT NOT NULL DEFAULT ''"); } catch { /* there already */ }

/** the admin set an order to Shipped or Delivered: the window starts (once) */
export function stampShipped(reference) {
  db.prepare("UPDATE orders SET shipped_at = datetime('now') WHERE reference = ? AND shipped_at = ''").run(reference);
}

const round = n => Math.round(n * 100) / 100;
const parse = (s, fallback) => { try { return JSON.parse(s); } catch { return fallback; } };
const sqlDate = s => new Date(`${String(s).replace(' ', 'T')}Z`);

/** the orders this shopper may see: the ordersFor() rule (customers.js) */
function ordersOf(customer) {
  return customer.verified
    ? db.prepare('SELECT * FROM orders WHERE customer_id = ? OR lower(email) = ? ORDER BY created_at DESC LIMIT 100').all(customer.id, customer.email)
    : db.prepare('SELECT * FROM orders WHERE customer_id = ? ORDER BY created_at DESC LIMIT 100').all(customer.id);
}

/** how many of each line are already in a request not turned down */
function claimed(orderId) {
  const out = new Map();
  for (const r of db.prepare("SELECT items FROM returns WHERE order_id = ? AND status != 'rejected'").all(orderId)) {
    for (const i of parse(r.items, [])) out.set(i.line, (out.get(i.line) || 0) + (Number(i.quantity) || 0));
  }
  return out;
}

/** an order as the Returns section shows it: open or not, and each line */
function returnable(o) {
  const items = parse(o.items, []);
  const shipped = ['shipped', 'delivered'].includes(o.status);
  const start = o.shipped_at || o.created_at;
  const until = new Date(sqlDate(start).getTime() + RETURN_DAYS * 864e5);
  const open = shipped && Date.now() <= until.getTime();
  const taken = claimed(o.id);
  return {
    reference: o.reference, createdAt: o.created_at, status: o.status,
    shipped, until: until.toISOString(), open,
    items: items.map((i, line) => {
      const left = Math.max(0, (Number(i.quantity) || 0) - (taken.get(line) || 0));
      return {
        line, title: i.title, sku: i.sku, size: i.size, color: i.color, image: i.image,
        price: i.price, quantity: i.quantity, left,
        why: i.custom ? 'custom' : left === 0 ? 'requested' : '',
      };
    }),
  };
}

function shape(r) {
  return {
    id: r.id, reference: r.reference, order: r.order_reference, email: r.email, name: r.name,
    items: parse(r.items, []), reason: r.reason, details: r.details, status: r.status,
    note: r.admin_note, refundAmount: r.refund_amount, createdAt: r.created_at, updatedAt: r.updated_at,
  };
}

/* ------------------------------------------------------------- emails */
const site = () => (process.env.PUBLIC_WEB_URL || 'http://127.0.0.1:3000').replace(/\/$/, '');
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const WORDS = {
  en: {
    reasons: { 'too-small': 'Too small', 'too-large': 'Too large', 'not-as-described': 'Not as described', damaged: 'Arrived damaged or faulty',
               'wrong-item': 'Wrong item sent', 'not-warm-enough': 'Not warm enough', 'changed-mind': 'Changed my mind', other: 'Other' },
    subject: { requested: r => `We have your return request ${r}`, approved: r => `Your return ${r} is approved`,
               rejected: r => `About your return request ${r}`, received: r => `We have received your return ${r}`,
               refunded: r => `Your refund for return ${r}` },
    intro: {
      requested: n => `Hi ${n}, thank you: we have your return request and will look at it within 1 to 2 business days. Once it is approved we will email you a prepaid return label.`,
      approved: n => `Hi ${n}, your return is approved. We will email you a prepaid return label shortly; pack the items unworn and unwashed, with their tags if you still have them.`,
      rejected: n => `Hi ${n}, we have looked at your return request and are not able to accept it.`,
      received: n => `Hi ${n}, your return has arrived at our warehouse. We will check the items and send your refund.`,
      refunded: n => `Hi ${n}, your refund has been sent to your original payment method. It can take 5 to 10 business days to appear.`,
    },
    order: 'Order', items: 'Items', reason: 'Reason', note: 'A note from us', refund: 'Refund',
    view: 'See your returns', help: 'Questions? Just reply to this email.',
  },
  es: {
    reasons: { 'too-small': 'Demasiado pequeño', 'too-large': 'Demasiado grande', 'not-as-described': 'No es como se describe', damaged: 'Llegó dañado o defectuoso',
               'wrong-item': 'Artículo equivocado', 'not-warm-enough': 'No abriga lo suficiente', 'changed-mind': 'Cambié de opinión', other: 'Otro' },
    subject: { requested: r => `Recibimos su solicitud de devolución ${r}`, approved: r => `Su devolución ${r} está aprobada`,
               rejected: r => `Sobre su solicitud de devolución ${r}`, received: r => `Recibimos su devolución ${r}`,
               refunded: r => `Su reembolso de la devolución ${r}` },
    intro: {
      requested: n => `Hola ${n}, gracias: recibimos su solicitud de devolución y la revisaremos en 1 a 2 días hábiles. Cuando esté aprobada le enviaremos por correo una etiqueta de envío prepagada.`,
      approved: n => `Hola ${n}, su devolución está aprobada. En breve le enviaremos una etiqueta de envío prepagada; empaque los artículos sin usar ni lavar, con sus etiquetas si aún las tiene.`,
      rejected: n => `Hola ${n}, revisamos su solicitud de devolución y no podemos aceptarla.`,
      received: n => `Hola ${n}, su devolución llegó a nuestro almacén. Revisaremos los artículos y le enviaremos el reembolso.`,
      refunded: n => `Hola ${n}, enviamos el reembolso a su método de pago original. Puede tardar de 5 a 10 días hábiles en aparecer.`,
    },
    order: 'Pedido', items: 'Artículos', reason: 'Motivo', note: 'Una nota de nuestra parte', refund: 'Reembolso',
    view: 'Ver sus devoluciones', help: '¿Preguntas? Responda a este correo.',
  },
};

function returnEmail(r, kind) {
  const w = WORDS[r.lang] || WORDS.en;
  const first = (r.name || '').split(/\s+/)[0] || (r.lang === 'es' ? 'cliente' : 'there');
  const items = parse(r.items, []);
  const list = items.map(i => `${i.quantity} × ${i.title}${i.size ? ` (${i.size}${i.color ? `, ${i.color}` : ''})` : ''}`);
  const link = `${site()}${r.lang === 'es' ? '/es' : ''}/account?tab=returns`;
  const rows = [
    [w.order, r.order_reference],
    [w.items, list.join('\n')],
    [w.reason, w.reasons[r.reason] || r.reason],
    ...(kind === 'refunded' && r.refund_amount ? [[w.refund, `$${Number(r.refund_amount).toFixed(2)}`]] : []),
    ...(r.admin_note && kind !== 'requested' ? [[w.note, r.admin_note]] : []),
  ];
  const text = [w.intro[kind](first), '', ...rows.map(([k, v]) => `${k}: ${v}`), '', `${w.view}: ${link}`, '', w.help].join('\n');
  const html = `<div style="font-family:Arial,Helvetica,sans-serif;color:#222;font-size:15px;line-height:1.55;max-width:560px">
<p>${esc(w.intro[kind](first))}</p>
<table style="border-collapse:collapse;margin:16px 0">${rows.map(([k, v]) => `<tr><td style="padding:6px 16px 6px 0;color:#666;vertical-align:top">${esc(k)}</td><td style="padding:6px 0">${esc(v).replace(/\n/g, '<br>')}</td></tr>`).join('')}</table>
<p><a href="${esc(link)}" style="display:inline-block;background:#7c9d4c;color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none">${esc(w.view)}</a></p>
<p style="color:#666">${esc(w.help)}</p></div>`;
  return { subject: w.subject[kind](r.reference), text, html };
}

async function send(to, { subject, text, html }) {
  const s = settings();
  const m = orderMailbox(s);
  if (!m) throw new Error('No mailbox is connected (Outreach › Settings).');
  const target = to || m.address;
  const raw = await new MailComposer({
    from: { name: 'Tecbro', address: m.address }, to: target, subject, text, html, date: new Date(),
    headers: { 'Auto-Submitted': 'auto-generated' },
  }).compile().build();
  await transportFor(s, m).sendMail({ envelope: { from: m.address, to: [target] }, raw });
  fileInSent(s, m, raw);
}

/** the shopper's email about a request; never throws */
function mailShopper(id, kind) {
  const r = db.prepare('SELECT * FROM returns WHERE id = ?').get(id);
  if (!r) return;
  send(r.email, returnEmail(r, kind)).catch(err => console.warn(`return email (${kind}) for ${r.reference} not sent:`, err.message));
}

/** a note to the shop's own mailbox about a new request */
function mailShop(id) {
  const r = db.prepare('SELECT * FROM returns WHERE id = ?').get(id);
  if (!r) return;
  const w = WORDS.en;
  const items = parse(r.items, []).map(i => `${i.quantity} × ${i.title}${i.size ? ` (${i.size}${i.color ? `, ${i.color}` : ''})` : ''} — ${i.sku}`);
  const text = [`New return request ${r.reference} for order ${r.order_reference}`, '', `From: ${r.name} <${r.email}>`,
    `Reason: ${w.reasons[r.reason] || r.reason}`, '', ...items, '', r.details ? `Their note:\n${r.details}` : '',
    '', `Handle it in the admin: ${site()}/admin/returns`].join('\n');
  send('', { subject: `Return request ${r.reference} (order ${r.order_reference})`, text, html: `<pre style="font:14px/1.5 Arial,sans-serif;white-space:pre-wrap">${esc(text)}</pre>` })
    .catch(err => console.warn(`return notice for ${r.reference} not sent:`, err.message));
}

/* ------------------------------------------------------------- shopper */
export const returnsRouter = Router();

returnsRouter.get('/account/returns', (req, res) => {
  res.set('Cache-Control', 'no-store');
  const customer = customerFor(req.cookies?.[CUSTOMER_COOKIE]);
  if (!customer) return res.status(401).json({ error: 'Not signed in' });
  const orders = ordersOf(customer);
  const ids = orders.map(o => o.id);
  const requests = ids.length
    ? db.prepare(`SELECT * FROM returns WHERE order_id IN (${ids.map(() => '?').join(',')}) ORDER BY created_at DESC, id DESC`).all(...ids)
    : [];
  res.json({
    days: RETURN_DAYS,
    returns: requests.map(shape),
    orders: orders.filter(o => o.status !== 'cancelled').map(returnable),
  });
});

returnsRouter.post('/account/returns', (req, res) => {
  const customer = customerFor(req.cookies?.[CUSTOMER_COOKIE]);
  if (!customer) return res.status(401).json({ errors: { form: 'Please log in again.' } });
  const body = req.body || {};
  const errors = {};
  const o = ordersOf(customer).find(x => x.reference === String(body.order || ''));
  if (!o) return res.status(404).json({ errors: { form: 'That order was not found in your account.' } });
  const view = returnable(o);
  if (!view.shipped) return res.status(400).json({ errors: { form: 'This order has not shipped yet. To change or cancel it, please contact us.' } });
  if (!view.open) return res.status(400).json({ errors: { form: `The ${RETURN_DAYS}-day return window for this order has closed.` } });

  const lines = new Map(view.items.map(i => [i.line, i]));
  const picked = [];
  for (const p of Array.isArray(body.items) ? body.items : []) {
    const it = lines.get(Number(p.line));
    const qty = Math.round(Number(p.quantity) || 0);
    if (!it || qty < 1) continue;
    if (it.why === 'custom') { errors.items = 'Made-to-measure items are final sale and cannot be returned.'; continue; }
    if (qty > it.left) { errors.items = 'You picked more of an item than can be returned.'; continue; }
    picked.push({ line: it.line, title: it.title, sku: it.sku, size: it.size, color: it.color, image: it.image, price: it.price, quantity: qty });
  }
  if (!picked.length && !errors.items) errors.items = 'Choose at least one item to return.';
  if (!REASONS.includes(body.reason)) errors.reason = 'Choose a reason.';
  const details = String(body.details || '').trim().slice(0, 2000);
  if (['damaged', 'wrong-item', 'not-as-described', 'other'].includes(body.reason) && details.length < 10) {
    errors.details = 'Please tell us a little more, so we can put it right.';
  }
  if (body.confirm !== true) errors.confirm = 'Please confirm the items meet the return conditions.';
  if (Object.keys(errors).length) return res.status(400).json({ errors });

  const reference = `RT${Date.now().toString(36).toUpperCase().slice(-6)}${randomBytes(2).toString('hex').toUpperCase()}`;
  const info = db.prepare(`INSERT INTO returns (reference, order_id, order_reference, customer_id, email, name, items, reason, details, lang)
                           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .run(reference, o.id, o.reference, customer.id, o.email || customer.email,
         `${o.first_name || ''} ${o.last_name || ''}`.trim() || customer.name || '',
         JSON.stringify(picked), body.reason, details, o.lang === 'es' || body.lang === 'es' ? 'es' : 'en');
  const id = Number(info.lastInsertRowid);
  mailShopper(id, 'requested');
  mailShop(id);
  res.status(201).json({ return: shape(db.prepare('SELECT * FROM returns WHERE id = ?').get(id)) });
});

/* --------------------------------------------------------------- admin */
export const returnsAdminRouter = Router();
returnsAdminRouter.use(requireAdmin);

returnsAdminRouter.get('/', (req, res) => {
  const rows = db.prepare(`SELECT r.*, o.total order_total, o.payment_ref, o.coupon_discount, o.discount order_discount, o.subtotal order_subtotal
                           FROM returns r LEFT JOIN orders o ON o.id = r.order_id
                           ORDER BY CASE r.status WHEN 'requested' THEN 0 WHEN 'approved' THEN 1 WHEN 'received' THEN 2 ELSE 3 END,
                                    r.created_at DESC, r.id DESC LIMIT 500`).all();
  res.json(rows.map(r => {
    const items = parse(r.items, []);
    /* what the items cost, less their share of the order's savings: a starting
       point for the refund, not a rule */
    const gross = items.reduce((n, i) => n + (Number(i.price) || 0) * (Number(i.quantity) || 0), 0);
    const share = r.order_subtotal > 0 ? Math.max(0, 1 - (r.order_discount || 0) / r.order_subtotal) : 1;
    return { ...shape(r), orderTotal: r.order_total, paymentRef: r.payment_ref || '', suggestedRefund: round(gross * share) };
  }));
});

returnsAdminRouter.put('/:id', (req, res) => {
  const id = Number(req.params.id);
  const old = db.prepare('SELECT * FROM returns WHERE id = ?').get(id);
  if (!old) return res.status(404).json({ error: 'No such return' });
  const status = String(req.body?.status || old.status);
  if (!STATUSES.includes(status)) return res.status(400).json({ error: `Status must be one of: ${STATUSES.join(', ')}` });
  const note = req.body?.note === undefined ? old.admin_note : String(req.body.note).slice(0, 2000);
  let refund = old.refund_amount;
  if (req.body?.refundAmount !== undefined) {
    refund = req.body.refundAmount === '' || req.body.refundAmount === null ? null : round(Number(req.body.refundAmount));
    if (refund !== null && !(refund >= 0)) return res.status(400).json({ error: 'Enter the refund as an amount.' });
  }
  db.prepare("UPDATE returns SET status = ?, admin_note = ?, refund_amount = ?, updated_at = datetime('now') WHERE id = ?")
    .run(status, note, refund, id);
  /* the shopper hears about each step, once per change of status */
  if (status !== old.status && status !== 'requested' && req.body?.email !== false) mailShopper(id, status);
  res.json(shape(db.prepare('SELECT * FROM returns WHERE id = ?').get(id)));
});
