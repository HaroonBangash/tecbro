/**
 * The emails a shopper gets about an order, sent from orders@tecbro.co (the
 * mailbox connected under Outreach › Settings; info@ or another connected one
 * if orders@ is not):
 *
 *   confirmation  once the order is paid (Stripe), or placed (demo checkout)
 *   shipped       when the admin sets the order to Shipped
 *   delivered     when the admin sets it to Delivered
 *
 * Once the admin has entered the shipment (carriers.js), "on its way" names
 * the carrier, gives the tracking number and its button opens the carrier's
 * own tracking page; "delivered" names the carrier too. The confirmation
 * says which carrier it will ship with if that is already chosen, otherwise
 * that the carrier and tracking number come by email when it ships.
 *
 * The header is the full logo (tecbro-logo-email.png) on its own white
 * background, so it stays readable when Gmail's dark mode darkens the email.
 *
 * Each goes once: the order row records when (confirm_email_at,
 * ship_email_at), claimed before sending so a webhook and the return page
 * arriving together cannot send two. A failure is logged on the order
 * (email_error) and the claim released, so the admin can send it again.
 * In the shopper's language (orders.lang: en or es).
 */
import MailComposer from 'nodemailer/lib/mail-composer/index.js';
import { db, getContent } from './db.js';
import { settings, connected } from './outreach/store.js';
import { transportFor, fileInSent } from './outreach/mail.js';
import { shipmentOf } from './carriers.js';

const site = () => (process.env.PUBLIC_WEB_URL || 'http://127.0.0.1:3000').replace(/\/$/, '');
const PREFER = ['orders@', 'info@', 'support@', 'sales@'];

/** the mailbox order emails go from: orders@ first */
export function orderMailbox(s = settings()) {
  const boxes = connected(s);
  for (const p of PREFER) { const m = boxes.find(b => b.address.startsWith(p)); if (m) return m; }
  return boxes[0] || null;
}

/* ------------------------------------------------------------- words */
const WORDS = {
  en: {
    confirmSubject: r => `Your Tecbro order ${r} is confirmed`,
    shipSubject: r => `Your Tecbro order ${r} is on its way`,
    confirmHead: 'Thank you for your order',
    shipHead: 'Your order is on its way',
    deliverSubject: r => `Your Tecbro order ${r} has been delivered`,
    deliverHead: 'Your order has been delivered',
    deliverIntro: n => `Hi ${n}, your order has been delivered to your address. We hope everything fits and keeps you warm. If anything is not right, just reply to this email: returns are free within 30 days.`,
    confirmIntro: n => `Hi ${n}, we have your order and are getting it ready. We will email you again when it ships.`,
    confirmIntroUnpaid: n => `Hi ${n}, we have your order. We will be in touch about payment and email you again when it ships.`,
    shipIntro: n => `Hi ${n}, good news: your order has left our warehouse and is on its way to you.`,
    reference: 'Order reference', placed: 'Placed', paid: 'Payment received',
    items: 'What you ordered', qty: 'Qty', subtotal: 'Subtotal', savings: 'Savings', shipping: 'Shipping', free: 'Free', total: 'Total',
    shipTo: 'Shipping to', deliveredTo: 'Delivered to', view: 'View your order', track: 'Track your order', shop: 'Shop again',
    custom: 'Made to measure', urgent: 'Urgent delivery',
    help: e => `Questions about your order? Just reply to this email or write to ${e}.`,
    shipIntroWith: (n, c) => `Hi ${n}, good news: your order has left our warehouse and is on its way to you with ${c}.`,
    shipment: 'Your shipment', carrier: 'Carrier', trackingNo: 'Tracking number',
    trackWith: c => `Track with ${c}`, seeOrder: 'Your order on tecbro.co',
    trackNote: c => `Tracking can take up to 24 hours to appear on the ${c} website after we hand your parcel over.`,
    deliveredBy: c => `Delivered by ${c}`,
    confirmShipNote: 'When your order leaves our warehouse, we will email you the carrier and a tracking number.',
    confirmShipWith: c => `Your order will ship with ${c}. We will email you the tracking number when it leaves our warehouse.`,
  },
  es: {
    confirmSubject: r => `Su pedido de Tecbro ${r} está confirmado`,
    shipSubject: r => `Su pedido de Tecbro ${r} va en camino`,
    confirmHead: 'Gracias por su pedido',
    shipHead: 'Su pedido va en camino',
    deliverSubject: r => `Su pedido de Tecbro ${r} fue entregado`,
    deliverHead: 'Su pedido fue entregado',
    deliverIntro: n => `Hola ${n}, su pedido fue entregado en su dirección. Esperamos que todo le quede bien y le mantenga abrigado. Si algo no está bien, responda a este correo: las devoluciones son gratis durante 30 días.`,
    confirmIntro: n => `Hola ${n}, recibimos su pedido y lo estamos preparando. Le escribiremos de nuevo cuando salga.`,
    confirmIntroUnpaid: n => `Hola ${n}, recibimos su pedido. Nos pondremos en contacto sobre el pago y le escribiremos cuando salga.`,
    shipIntro: n => `Hola ${n}, buenas noticias: su pedido salió de nuestro almacén y va en camino.`,
    reference: 'Referencia del pedido', placed: 'Fecha', paid: 'Pago recibido',
    items: 'Su pedido', qty: 'Cant.', subtotal: 'Subtotal', savings: 'Ahorro', shipping: 'Envío', free: 'Gratis', total: 'Total',
    shipTo: 'Envío a', deliveredTo: 'Entregado en', view: 'Ver su pedido', track: 'Seguir su pedido', shop: 'Volver a la tienda',
    custom: 'A medida', urgent: 'Entrega urgente',
    help: e => `¿Preguntas sobre su pedido? Responda a este correo o escriba a ${e}.`,
    shipIntroWith: (n, c) => `Hola ${n}, buenas noticias: su pedido salió de nuestro almacén y va en camino con ${c}.`,
    shipment: 'Su envío', carrier: 'Transportista', trackingNo: 'Número de seguimiento',
    trackWith: c => `Rastrear con ${c}`, seeOrder: 'Su pedido en tecbro.co',
    trackNote: c => `El seguimiento puede tardar hasta 24 horas en aparecer en el sitio de ${c} después de que entreguemos su paquete.`,
    deliveredBy: c => `Entregado por ${c}`,
    confirmShipNote: 'Cuando su pedido salga de nuestro almacén, le enviaremos por correo el transportista y un número de seguimiento.',
    confirmShipWith: c => `Su pedido se enviará con ${c}. Le enviaremos el número de seguimiento cuando salga de nuestro almacén.`,
  },
};

const money = n => `$${(Math.round((Number(n) || 0) * 100) / 100).toFixed(2)}`;
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const picture = image => {
  if (!image) return '';
  if (/^https?:/.test(image)) return image;
  if (image.startsWith('uploads/')) return `${site()}/${image}`;
  if (image.includes('/')) return `${site()}/img/${image}`;
  return `${site()}/img/products/${image}${/\.\w{3,4}$/.test(image) ? '' : '.webp'}`;
};
const dateOf = (iso, lang) => {
  const d = new Date(`${String(iso).replace(' ', 'T')}Z`);
  return Number.isNaN(+d) ? '' : d.toLocaleDateString(lang === 'es' ? 'es-US' : 'en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'America/New_York' });
};

/** the email for one order: { subject, text, html } */
export function orderEmail(row, kind) {
  const lang = row.lang === 'es' ? 'es' : 'en';
  const w = WORDS[lang];
  const siteInfo = getContent('site') || {};
  const help = siteInfo.email || 'info@tecbro.co';
  let items = [];
  try { items = JSON.parse(row.items); } catch { /* none */ }
  const name = esc(row.first_name || '');
  const paid = row.payment_state === 'paid';
  const first = row.first_name || '';
  const head = { shipped: w.shipHead, delivered: w.deliverHead }[kind] || w.confirmHead;
  const ship = shipmentOf(row);
  const intro = kind === 'shipped' ? (ship ? w.shipIntroWith(first, ship.carrierName) : w.shipIntro(first)) : kind === 'delivered' ? w.deliverIntro(first) : (paid ? w.confirmIntro : w.confirmIntroUnpaid)(first);
  const subject = { shipped: w.shipSubject, delivered: w.deliverSubject }[kind]?.(row.reference) || w.confirmSubject(row.reference);
  const base = `${site()}${lang === 'es' ? '/es' : ''}`;
  const orderUrl = `${base}/order/${encodeURIComponent(row.reference)}`;
  const trackUrl = `${base}/order-tracking?ref=${encodeURIComponent(row.reference)}`;
  /* the button: see the order, follow it on its way, or shop again once it is there */
  /* shipped with a tracking link: the button opens the carrier's own tracking page */
  const [btnText, btnUrl] = kind === 'shipped' ? (ship?.url ? [w.trackWith(ship.carrierName), ship.url] : [w.track, trackUrl]) : kind === 'delivered' ? [w.shop, `${base}/shop`] : [w.view, orderUrl];
  const toLabel = kind === 'delivered' ? w.deliveredTo : w.shipTo;
  const savings = Number(row.discount) || 0;
  const delivery = (Number(row.shipping) || 0) + (Number(row.urgent_fee) || 0);
  const address = [row.address1, row.address2, row.city, [row.region, row.postcode].filter(Boolean).join(' '), row.country].filter(Boolean).join(', ');
  const detail = i => [i.size, i.color, i.custom && w.custom, i.urgent && w.urgent].filter(Boolean).join(' · ');

  /* plain text, for mail apps that show no HTML */
  const text = [
    head, '', intro, '',
    `${w.reference}: ${row.reference}`,
    `${w.placed}: ${dateOf(row.created_at, lang)}${paid ? ` · ${w.paid}` : ''}`, '',
    ...(kind === 'confirmation' ? [ship ? w.confirmShipWith(ship.carrierName) : w.confirmShipNote, ''] : []),
    ...(kind === 'shipped' && ship ? [`${w.carrier}: ${ship.carrierName}`, ...(ship.number ? [`${w.trackingNo}: ${ship.number}`] : []), ...(ship.url ? [w.trackNote(ship.carrierName)] : []), ''] : []),
    ...(kind === 'delivered' && ship ? [`${w.deliveredBy(ship.carrierName)}${ship.number ? ` · ${w.trackingNo} ${ship.number}` : ''}`, ''] : []),
    `${w.items}:`,
    ...items.map(i => `- ${i.title}${detail(i) ? ` (${detail(i)})` : ''} × ${i.quantity}: ${money(i.price * i.quantity)}`), '',
    `${w.subtotal}: ${money(row.subtotal)}`,
    ...(savings > 0 ? [`${w.savings}: -${money(savings)}`] : []),
    `${w.shipping}: ${delivery > 0 ? money(delivery) : w.free}`,
    `${w.total}: ${money(row.total)}`, '',
    `${toLabel}: ${address}`, '',
    `${btnText}: ${btnUrl}`, '',
    ...(kind === 'shipped' && ship?.url ? [`${w.seeOrder}: ${orderUrl}`, ''] : []),
    w.help(help), '',
    'Tecbro', siteInfo.address || '',
  ].join('\n');

  /* HTML: tables and inline styles, which every mail app understands */
  const row2 = (label, value, style = '') =>
    `<tr><td style="padding:4px 0;color:#555;${style}">${label}</td><td align="right" style="padding:4px 0;${style}">${value}</td></tr>`;
  const itemRows = items.map(i => `
    <tr>
      <td width="64" valign="top" style="padding:12px 12px 12px 0;border-bottom:1px solid #eee">
        ${picture(i.image) ? `<img src="${esc(picture(i.image))}" width="56" height="70" alt="" style="display:block;border-radius:8px;object-fit:contain;background:#f6f6f6">` : ''}
      </td>
      <td valign="top" style="padding:12px 0;border-bottom:1px solid #eee;font-size:14px;line-height:1.4">
        <b>${esc(i.title)}</b>${detail(i) ? `<br><span style="color:#666">${esc(detail(i))}</span>` : ''}<br>
        <span style="color:#666">${w.qty} ${Number(i.quantity) || 1}</span>
      </td>
      <td valign="top" align="right" style="padding:12px 0;border-bottom:1px solid #eee;font-size:14px;white-space:nowrap">${money(i.price * i.quantity)}</td>
    </tr>`).join('');

  const html = `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light only"><title>${esc(subject)}</title></head>
<body style="margin:0;padding:0;background:#f2f2f2;font-family:Arial,Helvetica,sans-serif;color:#111">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f2f2f2"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#fff;border-radius:14px;overflow:hidden">
  <tr><td align="center" bgcolor="#ffffff" style="background:#ffffff;padding:20px 28px 16px;border-bottom:4px solid #f07a2c">
    <img src="${site()}/img/brand/tecbro-logo-email.png" width="260" height="80" alt="Tecbro, Safety Supplies &amp; Tactical Gear"
         style="display:block;width:260px;max-width:100%;height:auto;border:0;border-radius:8px;color:#0443ad;font-size:24px;font-weight:bold">
  </td></tr>
  <tr><td style="padding:30px 28px 8px">
    <h1 style="margin:0 0 12px;font-size:24px;line-height:1.25">${esc(head)}</h1>
    <p style="margin:0 0 20px;font-size:15px;line-height:1.55;color:#333">${esc(intro).replace(name, `<b>${name}</b>`)}</p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#fff4ec;border-radius:10px"><tr>
      <td style="padding:14px 16px;font-size:13px;color:#555">${w.reference}<br><b style="font-size:17px;color:#111;letter-spacing:.5px">${esc(row.reference)}</b></td>
      <td align="right" style="padding:14px 16px;font-size:13px;color:#555">${w.placed}<br><b style="color:#111">${esc(dateOf(row.created_at, lang))}</b>${paid ? `<br><span style="color:#1e8a4c">✓ ${w.paid}</span>` : ''}</td>
    </tr></table>
    ${kind === 'confirmation' ? `<p style="margin:16px 0 0;font-size:14px;line-height:1.55;color:#444">${esc(ship ? w.confirmShipWith(ship.carrierName) : w.confirmShipNote)}</p>` : ''}
    ${(kind === 'shipped' || kind === 'delivered') && ship ? `
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:12px;border:1px solid #e6e6e6;border-radius:10px"><tr>
      <td style="padding:14px 16px;font-size:13px;color:#555">${kind === 'delivered' ? esc(w.deliveredBy(ship.carrierName)) : w.carrier}<br><b style="font-size:17px;color:#111">${esc(ship.carrierName)}</b></td>
      ${ship.number ? `<td align="right" style="padding:14px 16px;font-size:13px;color:#555">${w.trackingNo}<br>${ship.url ? `<a href="${esc(ship.url)}" style="font-size:16px;font-weight:bold;color:#111;letter-spacing:.5px">${esc(ship.number)}</a>` : `<b style="font-size:16px;color:#111;letter-spacing:.5px">${esc(ship.number)}</b>`}</td>` : ''}
    </tr></table>
    ${kind === 'shipped' && ship.url ? `<p style="margin:10px 0 0;font-size:12.5px;line-height:1.5;color:#777">${esc(w.trackNote(ship.carrierName))}</p>` : ''}` : ''}
  </td></tr>
  <tr><td style="padding:16px 28px 0">
    <h2 style="margin:8px 0 0;font-size:15px;text-transform:uppercase;letter-spacing:.06em">${w.items}</h2>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${itemRows}</table>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:12px;font-size:14px">
      ${row2(w.subtotal, money(row.subtotal))}
      ${savings > 0 ? row2(w.savings, `-${money(savings)}`, 'color:#1e8a4c') : ''}
      ${row2(w.shipping, delivery > 0 ? money(delivery) : w.free)}
      ${row2(`<b style="color:#111;font-size:16px">${w.total}</b>`, `<b style="font-size:16px">${money(row.total)}</b>`, 'border-top:1px solid #ddd;padding-top:10px')}
    </table>
  </td></tr>
  <tr><td style="padding:20px 28px 0;font-size:14px;line-height:1.5">
    <b>${toLabel}</b><br><span style="color:#444">${esc(`${row.first_name} ${row.last_name}`.trim())}<br>${esc(address)}</span>
  </td></tr>
  <tr><td align="center" style="padding:28px">
    <a href="${esc(btnUrl)}" style="display:inline-block;background:#f07a2c;color:#fff;text-decoration:none;font-weight:bold;padding:14px 30px;border-radius:999px;font-size:15px">${esc(btnText)}</a>
    ${kind === 'shipped' && ship?.url ? `<p style="margin:14px 0 0;font-size:13px"><a href="${esc(orderUrl)}" style="color:#f07a2c">${w.seeOrder}</a></p>` : ''}
  </td></tr>
  <tr><td style="padding:18px 28px 26px;background:#fafafa;border-top:1px solid #eee;font-size:13px;line-height:1.5;color:#666">
    ${esc(w.help(help))}<br><br>Tecbro${siteInfo.address ? ` · ${esc(siteInfo.address)}` : ''}${siteInfo.phone ? ` · ${esc(siteInfo.phone)}` : ''}<br><a href="${site()}" style="color:#f07a2c">tecbro.co</a>
  </td></tr>
</table></td></tr></table></body></html>`;

  return { subject, text, html };
}

/* ------------------------------------------------------------- sending */
const COLUMN = { confirmation: 'confirm_email_at', shipped: 'ship_email_at', delivered: 'deliver_email_at' };

/**
 * Send one of an order's emails, once. `force` sends it again (the admin's
 * "Send again"). Never throws: returns { sent } or { error }.
 */
export async function sendOrderEmail(orderId, kind, { force = false } = {}) {
  const col = COLUMN[kind];
  if (!col) return { error: 'Unknown email' };
  // claim it first, so two callers at once cannot both send
  const claim = db.prepare(`UPDATE orders SET ${col} = datetime('now') WHERE id = ? ${force ? '' : `AND ${col} = ''`}`).run(orderId);
  if (!claim.changes) return { error: force ? 'No such order' : 'already sent' };
  const row = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);
  const release = error => {
    db.prepare(`UPDATE orders SET ${col} = '', email_error = ? WHERE id = ?`).run(String(error).slice(0, 300), orderId);
    console.warn(`order email (${kind}) for ${row?.reference} not sent:`, error);
    return { error };
  };
  try {
    const s = settings();
    const m = orderMailbox(s);
    if (!m) return release('No mailbox is connected (Outreach › Settings): connect orders@tecbro.co.');
    const { subject, text, html } = orderEmail(row, kind);
    const raw = await new MailComposer({
      from: { name: 'Tecbro', address: m.address }, to: row.email, subject, text, html, date: new Date(),
      headers: { 'Auto-Submitted': 'auto-generated' },
    }).compile().build();
    await transportFor(s, m).sendMail({ envelope: { from: m.address, to: [row.email] }, raw });
    db.prepare("UPDATE orders SET email_error = '' WHERE id = ?").run(orderId);
    fileInSent(s, m, raw);   // a copy in the mailbox's Sent folder; best effort, not awaited
    return { sent: true, from: m.address };
  } catch (err) {
    return release(err.message || 'could not send');
  }
}

/** fire and forget, for the payment and status paths */
export const queueOrderEmail = (orderId, kind) => { sendOrderEmail(orderId, kind).catch(() => {}); };
