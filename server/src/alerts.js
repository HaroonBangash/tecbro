/**
 * Emails to the shop's owner when something happens on the site (Dec 2026),
 * so an order is seen within minutes even on a day nobody opens the admin:
 *
 *   order    a new order: once it is paid (Stripe), or as soon as it is placed
 *            when there is no online payment (the demo checkout). An order
 *            left unpaid at Stripe's page is not an order yet, so it sends
 *            nothing. Who bought, what (product, size, colour, quantity,
 *            price), the totals, the address, and a link to it in the admin.
 *   review   a new product review, waiting for approval: the stars, the
 *            words, the photos (attached, as they are not public until the
 *            review is approved) and a link to approve it.
 *
 * Who gets them, and which, is set in Admin › Notifications and kept in
 * data/alerts.json (never served to the shop): up to five addresses. They
 * go from the order mailbox (orders@, order-emails.js) with Reply-To set to
 * the customer, so a reply goes straight to them.
 *
 * Each order is told once (orders.owner_alert_at, claimed before sending).
 * A failure is kept in alerts.json (lastError) and shown on the admin page.
 * With ALERT_OUTBOX set (testing), the email is written there as an .eml
 * file instead of being sent.
 */
import MailComposer from 'nodemailer/lib/mail-composer/index.js';
import sharp from 'sharp';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { db, DATA_DIR } from './db.js';
import { settings } from './outreach/store.js';
import { transportFor } from './outreach/mail.js';
import { orderMailbox } from './order-emails.js';

const FILE = resolve(DATA_DIR, 'alerts.json');
const site = () => (process.env.PUBLIC_WEB_URL || 'http://127.0.0.1:3000').replace(/\/$/, '');
export const MAX_RECIPIENTS = 5;
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/* -------------------------------------------------------------- settings */
const DEFAULTS = { emails: [], orders: true, reviews: true, lastSent: '', lastError: '', lastErrorAt: '' };

export function alertSettings() {
  try { return { ...DEFAULTS, ...JSON.parse(readFileSync(FILE, 'utf8')) }; } catch { return { ...DEFAULTS }; }
}
const write = s => writeFileSync(FILE, JSON.stringify(s, null, 1), { mode: 0o600 });

/** the admin's save: { emails, orders, reviews }; returns { settings } or { error } */
export function saveAlertSettings(body = {}) {
  const raw = Array.isArray(body.emails) ? body.emails : String(body.emails || '').split(/[\s,;]+/);
  const emails = [...new Set(raw.map(e => String(e).trim().toLowerCase()).filter(Boolean))];
  const bad = emails.find(e => !EMAIL.test(e) || e.length > 160);
  if (bad) return { error: `"${bad}" does not look like an email address.` };
  if (emails.length > MAX_RECIPIENTS) return { error: `Up to ${MAX_RECIPIENTS} addresses.` };
  const s = { ...alertSettings(), emails, orders: body.orders !== false, reviews: body.reviews !== false };
  write(s);
  return { settings: s };
}

/** what the admin page shows: the settings and whether a mailbox can send them */
export function alertStatus() {
  const s = alertSettings();
  const m = orderMailbox();
  return { ...s, from: m?.address || '', canSend: !!m || !!process.env.ALERT_OUTBOX, testMode: !!process.env.ALERT_OUTBOX };
}

/* --------------------------------------------------------------- helpers */
const money = n => `$${(Math.round((Number(n) || 0) * 100) / 100).toFixed(2)}`;
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const when = iso => {
  const d = iso ? new Date(`${String(iso).replace(' ', 'T')}Z`) : new Date();
  return (Number.isNaN(+d) ? new Date() : d).toLocaleString('en-US', {
    month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York', timeZoneName: 'short',
  });
};

/** the frame every alert shares: an orange bar, a heading, rows, a button */
function frame({ heading, intro, body, button, buttonUrl }) {
  return `<!doctype html><html><body style="margin:0;background:#f4f4f4;font-family:Arial,Helvetica,sans-serif;color:#222">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f4;padding:20px 0"><tr><td align="center">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#fff;border-radius:10px;overflow:hidden">
  <tr><td style="background:#f07a2c;padding:14px 24px;color:#fff;font-size:13px;font-weight:bold;letter-spacing:.08em;text-transform:uppercase">Tecbro · shop alert</td></tr>
  <tr><td style="padding:22px 24px 6px"><h1 style="margin:0 0 8px;font-size:22px;line-height:1.3">${heading}</h1>
    <p style="margin:0;color:#555;font-size:14px;line-height:1.5">${intro}</p></td></tr>
  ${body}
  <tr><td align="center" style="padding:22px 24px 26px">
    <a href="${esc(buttonUrl)}" style="display:inline-block;background:#f07a2c;color:#fff;text-decoration:none;font-weight:bold;padding:13px 28px;border-radius:999px;font-size:15px">${esc(button)}</a>
  </td></tr>
  <tr><td style="padding:14px 24px;background:#fafafa;border-top:1px solid #eee;font-size:12px;line-height:1.5;color:#888">
    You get this because your address is under Admin › Notifications on tecbro.co. Change who gets these there.
  </td></tr>
</table></td></tr></table></body></html>`;
}
const pair = (k, v) => `<tr><td style="padding:3px 0;color:#666;width:130px;vertical-align:top">${k}</td><td style="padding:3px 0">${v}</td></tr>`;

/* ----------------------------------------------------------------- order */
export function orderAlert(row) {
  let items = [];
  try { items = JSON.parse(row.items) || []; } catch { /* none */ }
  const name = `${row.first_name} ${row.last_name}`.trim();
  const pieces = items.reduce((n, i) => n + (Number(i.quantity) || 0), 0);
  const paid = row.payment_state === 'paid';
  /* the payment in words, not the stored code */
  const payment = paid ? 'paid' : ({ unpaid: 'not paid yet', awaiting_payment: 'not paid yet', failed: 'failed', expired: 'never completed' }[row.payment_state] || String(row.payment_state || 'not paid yet').replace(/_/g, ' '));
  const address = [row.address1, row.address2, row.city, [row.region, row.postcode].filter(Boolean).join(' '), row.country].filter(Boolean).join(', ');
  const adminUrl = `${site()}/admin/orders?q=${encodeURIComponent(row.reference)}`;
  const what = i => [i.size && `Size ${i.size}`, i.color, i.custom && 'made to measure', i.urgent && 'URGENT delivery'].filter(Boolean).join(' · ');

  const subject = `New order ${row.reference}: ${money(row.total)} from ${name} (${pieces} ${pieces === 1 ? 'item' : 'items'})`;
  const text = [
    `New order on tecbro.co${paid ? ', paid' : ''}.`, '',
    `Order:    ${row.reference}`, `Placed:   ${when(row.created_at)}`, `Payment:  ${payment}`, '',
    `Customer: ${name}`, `Email:    ${row.email}`, row.phone ? `Phone:    ${row.phone}` : null, `Ship to:  ${address}`, '',
    'Items:',
    ...items.map(i => `  ${i.quantity} x ${i.title}${what(i) ? ` (${what(i)})` : ''}  ${money(i.price)} each = ${money(i.lineTotal)}${i.sku ? `  [SKU ${i.sku}]` : ''}`),
    '', `Subtotal: ${money(row.subtotal)}`,
    row.discount > 0 ? `Savings:  -${money(row.discount)}${row.coupon_code ? ` (coupon ${row.coupon_code})` : ''}` : null,
    `Shipping: ${row.shipping > 0 ? money(row.shipping) : 'free'}${row.urgent_fee > 0 ? ` + urgent ${money(row.urgent_fee)}` : ''}`,
    `TOTAL:    ${money(row.total)}`,
    row.notes ? `\nCustomer's note: ${row.notes}` : null,
    '', `Open it in the admin: ${adminUrl}`,
    'Reply to this email to write to the customer.',
  ].filter(x => x !== null).join('\n');

  const lines = items.map(i => `<tr>
    <td style="padding:10px 0;border-bottom:1px solid #eee;vertical-align:top"><b>${esc(i.title)}</b>
      ${what(i) ? `<br><span style="color:#666;font-size:13px">${esc(what(i))}</span>` : ''}
      ${i.sku ? `<br><span style="color:#999;font-size:12px">SKU ${esc(i.sku)}</span>` : ''}</td>
    <td style="padding:10px 8px;border-bottom:1px solid #eee;text-align:center;vertical-align:top;white-space:nowrap">× ${esc(i.quantity)}</td>
    <td style="padding:10px 0;border-bottom:1px solid #eee;text-align:right;vertical-align:top;white-space:nowrap">${money(i.price)} each<br><b>${money(i.lineTotal)}</b></td></tr>`).join('');
  const total = (k, v, strong) => `<tr><td style="padding:3px 0;color:${strong ? '#111' : '#666'}">${strong ? `<b>${k}</b>` : k}</td><td style="padding:3px 0;text-align:right">${strong ? `<b style="font-size:17px">${v}</b>` : v}</td></tr>`;

  const html = frame({
    heading: `New order: ${esc(money(row.total))}`,
    intro: `${esc(name)} placed order <b>${esc(row.reference)}</b> on ${esc(when(row.created_at))}. ${paid ? 'The payment has gone through.' : `Payment: ${esc(payment)}.`}`,
    body: `<tr><td style="padding:16px 24px 0"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:14px">
        <tr><th align="left" style="font-size:12px;color:#888;text-transform:uppercase;letter-spacing:.06em;padding-bottom:4px">Item</th><th style="font-size:12px;color:#888;text-transform:uppercase;letter-spacing:.06em">Qty</th><th align="right" style="font-size:12px;color:#888;text-transform:uppercase;letter-spacing:.06em">Price</th></tr>
        ${lines}</table></td></tr>
      <tr><td style="padding:10px 24px 0"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:14px">
        ${total('Subtotal', money(row.subtotal))}
        ${row.discount > 0 ? total(`Savings${row.coupon_code ? ` (coupon ${esc(row.coupon_code)})` : ''}`, `−${money(row.discount)}`) : ''}
        ${total('Shipping', row.shipping > 0 ? money(row.shipping) : 'Free')}
        ${row.urgent_fee > 0 ? total('Urgent delivery', money(row.urgent_fee)) : ''}
        ${total('Total', money(row.total), true)}</table></td></tr>
      <tr><td style="padding:18px 24px 0"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:14px;line-height:1.45;background:#fafafa;border-radius:8px;padding:12px 14px">
        ${pair('Customer', `<b>${esc(name)}</b>`)}
        ${pair('Email', `<a href="mailto:${esc(row.email)}" style="color:#f07a2c">${esc(row.email)}</a>`)}
        ${row.phone ? pair('Phone', `<a href="tel:${esc(row.phone)}" style="color:#f07a2c">${esc(row.phone)}</a>`) : ''}
        ${pair('Ship to', esc(address))}
        ${row.notes ? pair('Their note', esc(row.notes)) : ''}</table></td></tr>`,
    button: 'Open the order in the admin',
    buttonUrl: adminUrl,
  });
  return { subject, text, html, replyTo: row.email };
}

/* ---------------------------------------------------------------- review */
export function reviewAlert(review, product, photos = []) {
  const stars = '★★★★★'.slice(0, review.rating) + '☆☆☆☆☆'.slice(0, 5 - review.rating);
  const adminUrl = `${site()}/admin/reviews`;
  const subject = `New ${review.rating}-star review of ${product.title} from ${review.name}${photos.length ? ` (${photos.length} photo${photos.length > 1 ? 's' : ''})` : ''}`;
  const text = [
    'A new review is waiting for your approval on tecbro.co. It is not on the shop until you approve it.', '',
    `Product: ${product.title}`, `Rating:  ${stars} (${review.rating} of 5)`, `From:    ${review.name} <${review.email}>`,
    review.size ? `Size:    ${review.size}` : null, photos.length ? `Photos:  ${photos.length} (attached)` : null, '',
    review.body, '', `Approve or hide it: ${adminUrl}`,
  ].filter(x => x !== null).join('\n');
  const pics = photos.map((p, i) => `<img src="cid:photo${i}@tecbro" alt="Customer photo ${i + 1}" width="170" style="width:170px;height:auto;border-radius:8px;margin:0 8px 8px 0;border:1px solid #eee">`).join('');
  const html = frame({
    heading: `New review: <span style="color:#f5a623">${stars}</span>`,
    intro: `${esc(review.name)} reviewed <b>${esc(product.title)}</b>. It is waiting for you: it goes on the product page only when you approve it.`,
    body: `<tr><td style="padding:16px 24px 0"><div style="font-size:15px;line-height:1.55;background:#fafafa;border-left:3px solid #f07a2c;padding:12px 14px;border-radius:4px;white-space:pre-wrap">${esc(review.body)}</div></td></tr>
      ${pics ? `<tr><td style="padding:14px 24px 0">${pics}</td></tr>` : ''}
      <tr><td style="padding:12px 24px 0"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:14px;line-height:1.45">
        ${pair('Rating', `${review.rating} of 5`)}
        ${pair('From', `${esc(review.name)} · <a href="mailto:${esc(review.email)}" style="color:#f07a2c">${esc(review.email)}</a>`)}
        ${review.size ? pair('Size bought', esc(review.size)) : ''}</table></td></tr>`,
    button: 'Approve or hide it',
    buttonUrl: adminUrl,
  });
  return {
    subject, text, html, replyTo: review.email,
    attachments: photos.map((p, i) => ({ filename: `review-photo-${i + 1}.jpg`, content: p, contentType: 'image/jpeg', cid: `photo${i}@tecbro` })),
  };
}

/* --------------------------------------------------------------- sending */
const note = patch => write({ ...alertSettings(), ...patch });

/** send one alert to everyone on the list; never throws: { sent } | { error } | { skipped } */
export async function sendAlert({ subject, text, html, replyTo, attachments = [] }, { to } = {}) {
  const s = alertSettings();
  const list = to || s.emails;
  if (!list.length) return { skipped: 'nobody to tell' };
  try {
    const os = settings();
    const m = orderMailbox(os);
    const from = m?.address || 'orders@tecbro.co';
    const raw = await new MailComposer({
      from: { name: 'Tecbro shop', address: from }, to: list, subject, text, html, attachments, date: new Date(),
      ...(replyTo ? { replyTo } : {}),
      headers: { 'Auto-Submitted': 'auto-generated', 'X-Priority': '1' },
    }).compile().build();
    if (process.env.ALERT_OUTBOX) {
      mkdirSync(process.env.ALERT_OUTBOX, { recursive: true });
      writeFileSync(join(process.env.ALERT_OUTBOX, `alert-${Date.now()}-${subject.replace(/[^a-z0-9]+/gi, '-').slice(0, 60)}.eml`), raw);
    } else {
      if (!m) throw new Error('No mailbox is connected to send from (Outreach › Settings): connect orders@tecbro.co.');
      await transportFor(os, m).sendMail({ envelope: { from: m.address, to: list }, raw });
    }
    note({ lastSent: new Date().toISOString(), lastError: '', lastErrorAt: '' });
    return { sent: true, to: list };
  } catch (err) {
    const error = err.message || 'could not send';
    note({ lastError: error.slice(0, 300), lastErrorAt: new Date().toISOString() });
    console.warn('owner alert not sent:', error);
    return { error };
  }
}

/** a new order: tell the owner, once */
export async function alertOrder(orderId) {
  const s = alertSettings();
  if (!s.orders || !s.emails.length) return { skipped: true };
  const claim = db.prepare("UPDATE orders SET owner_alert_at = datetime('now') WHERE id = ? AND owner_alert_at = ''").run(orderId);
  if (!claim.changes) return { skipped: 'already told' };
  const row = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);
  const out = await sendAlert(orderAlert(row));
  if (out.error) db.prepare("UPDATE orders SET owner_alert_at = '' WHERE id = ?").run(orderId);   // free to try again
  return out;
}
export const queueOrderAlert = id => { alertOrder(id).catch(() => {}); };

/** a new review: tell the owner, with its photos (paths on disk) -- as
    JPEGs, which every mail app shows (Outlook does not show WebP) */
export function queueReviewAlert(review, product, photoPaths = []) {
  const s = alertSettings();
  if (!s.reviews || !s.emails.length) return;
  (async () => {
    const jpegs = [];
    for (const p of photoPaths.filter(x => existsSync(x))) {
      /* read into memory first: sharp holding the file open would stop the
         admin deleting the photo (Windows) */
      try { jpegs.push(await sharp(readFileSync(p)).resize({ width: 1000, height: 1000, fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 82 }).toBuffer()); }
      catch { /* that one is left out */ }
    }
    await sendAlert(reviewAlert(review, product, jpegs));
  })().catch(() => {});
}

/** the admin's "Send a test" button */
export function sendTestAlert(to) {
  return sendAlert({
    subject: 'Test: shop alerts from tecbro.co are working',
    text: 'This is a test from Admin › Notifications on tecbro.co. New orders and reviews will arrive like this.',
    html: frame({
      heading: 'Shop alerts are working',
      intro: 'This is a test from Admin › Notifications. When an order is placed or a customer writes a review, an email like this arrives within a minute or two.',
      body: '', button: 'Open the admin', buttonUrl: `${site()}/admin`,
    }),
  }, { to });
}
