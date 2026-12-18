/**
 * Designs for the outreach emails (Dec 2026): the same words as the plain
 * email, laid out as a designed HTML email. Chosen per email of the sequence
 * (Admin › Outreach › Sales kit › The emails › Design); "plain" sends the
 * text alone, as before.
 *
 * The words stay the email's own text (written in the kit, by the AI, or
 * edited on a draft). The design reads it: the "• product" lines become
 * product cards with photos, the "• 10–24 units: 5% off" lines a pricing
 * table, and the signature at the end a signature card. Every designed email
 * still carries the plain text as its other half, which spam filters and
 * plain-text mail apps read.
 *
 * Built like the customer emails (campaigns.js): tables and inline styles
 * that Gmail, Outlook and Apple Mail all show the same, photos as JPEG
 * through /api/mail/img, one column on a phone. Nothing is claimed here that
 * the sales kit does not already say.
 */
import { getProducts } from '../db.js';
import { signature, unsubscribeUrl } from './store.js';
import { DESIGN_KEYS } from './kit.js';

export const DESIGNS = [
  { key: 'plain', label: 'Plain text',
    about: 'Text only, like an email typed by a person. Nothing to block or flag.',
    best: 'First emails to people who do not know us yet: the best delivery and reply rates.' },
  { key: 'letter', label: 'Personal letter',
    about: 'Reads like a personal email, finished with a branded signature card: logo, name, phone, website.',
    best: 'First emails, when you want to look established while still writing as a person.' },
  { key: 'showcase', label: 'Product showcase',
    about: 'The Tecbro header, the products as photo cards with their ratings, a quote button and why crews choose Tecbro.',
    best: 'A follow-up, or a business that has shown interest: shows the gear at a glance.' },
  { key: 'pricing', label: 'Volume pricing sheet',
    about: 'A dark "crew pricing" band, the volume discounts as a clear table, the gear in a row of photos.',
    best: 'The follow-up that talks about price, or the email after someone asks for prices.' },
  { key: 'spotlight', label: 'Industry spotlight',
    about: 'A large photo of the trade, "Built for … crews", then the email and the gear chosen for that trade.',
    best: 'Introducing Tecbro to one trade at a time: cold storage, logistics, construction.' },
];
export { DESIGN_KEYS };

const FONT = 'Arial,Helvetica,sans-serif';
const C = {
  page: '#f2f2f2', card: '#ffffff', ink: '#111111', text: '#2b2b2b', soft: '#555555', mute: '#7a7a7a', line: '#e6e6e6',
  accent: '#f07a2c', band: '#12161b', bandInk: '#ffffff', bandAccent: '#ff9a3d', bandSoft: '#c9ced6', tile: '#f6f6f6', blue: '#0443ad',
};

/* a photo of each trade for the spotlight (web/public/img) */
const TRADE_PHOTO = {
  'cold-storage': 'jobs/job-cold-storage-5022ebf0.webp',
  'food-processing': 'jobs/job-cold-storage-cae05e67.webp',
  logistics: 'jobs/job-logistics-4586295d.webp',
  'ports-airports': 'jobs/job-logistics-b14e19c7.webp',
  construction: 'jobs/job-construction-552861ac.webp',
  'road-utilities': 'jobs/job-construction-abb15735.webp',
  'oil-gas': 'jobs/job-outdoor-289e2df8.webp',
  'snow-landscaping': 'art/coldkit-snow-8edf2610.webp',
  agriculture: 'jobs/job-outdoor-e925a642.webp',
  general: 'art/coldkit-site-6ea400d8.webp',
};

const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const img = (src, w, base, wide = false) => `${base}/api/mail/img?w=${w}&src=${encodeURIComponent(src)}${wide ? '&fit=wide' : ''}`;
/** a line of the email as HTML: web addresses become links, **bold** bold */
const inline = (text, base) => esc(text)
  .replace(/\*\*([^*\n]+)\*\*/g, '<b>$1</b>')
  .replace(/\bhttps?:\/\/[^\s<]+[^\s<.,;:!?)]/g, u => `<a href="${u}" style="color:${C.accent};text-decoration:underline">${u.replace(/^https?:\/\//, '').replace(/\/$/, '')}</a>`);

/* ------------------------------------------------------- reading the text */

const BULLET = /^\s*[•\-*]\s+/;
const TIER = /^(\d+)(?:\s*[–-]\s*(\d+))?\+?\s*units?\s*:\s*(\d+(?:\.\d+)?)%\s*off/i;

/**
 * The email's text as blocks: paragraphs, and lists (products, pricing tiers,
 * or plain), with the signature taken off the end.
 */
export function readBody(body, { sig = '' } = {}) {
  let text = String(body || '').replace(/\r/g, '').trim();
  let signed = false;
  if (sig && text.endsWith(sig)) { text = text.slice(0, -sig.length).trimEnd(); signed = true; }
  const titles = getProducts({}).map(p => [String(p.title || p.name), p]).sort((a, b) => b[0].length - a[0].length);
  const productFor = line => titles.find(([t]) => line.startsWith(t))?.[1] || null;

  const blocks = [];
  for (const para of text.split(/\n\s*\n/)) {
    let lines = [];
    const flush = () => { if (lines.length) blocks.push({ type: 'p', text: lines.join('\n') }); lines = []; };
    let list = [];
    const flushList = () => {
      if (!list.length) return;
      const items = list.map(l => l.replace(BULLET, '').trim());
      const products = items.map(productFor);
      const tiers = items.map(i => i.match(TIER));
      if (products.every(Boolean)) blocks.push({ type: 'products', items: products.map((p, n) => ({ p, line: items[n] })) });
      else if (tiers.every(Boolean)) blocks.push({ type: 'pricing', tiers: tiers.map((m, n) => ({ range: items[n].split(':')[0].trim(), off: Number(m[3]) })) });
      else blocks.push({ type: 'list', items });
      list = [];
    };
    for (const line of para.split('\n')) {
      if (BULLET.test(line)) { flush(); list.push(line); }
      else { flushList(); lines.push(line); }
    }
    flush(); flushList();
  }
  return { blocks, signed };
}

/* ----------------------------------------------------------------- pieces */

/* paragraphs justified: the owner's rule for all paragraph text (2026-12-10) */
const p = (html, { size = 15, color = C.text, margin = '0 0 16px' } = {}) =>
  `<p style="margin:${margin};font-family:${FONT};font-size:${size}px;line-height:1.6;color:${color};text-align:justify">${html}</p>`;

function textBlock(b, base, opts) {
  return p(inline(b.text, base).replace(/\n/g, '<br>'), opts);
}

function plainList(b, base) {
  return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 16px">${b.items.map(i =>
    `<tr><td valign="top" style="padding:3px 10px 3px 0;font-family:${FONT};font-size:15px;color:${C.accent}">&#9632;</td>
     <td style="padding:3px 0;font-family:${FONT};font-size:15px;line-height:1.5;color:${C.text}">${inline(i, base)}</td></tr>`).join('')}</table>`;
}

/** the products as a simple list: the letter's, and a fallback */
function productList(b, base) {
  return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 18px">${b.items.map(({ p: pr }) =>
    `<tr><td valign="top" style="padding:4px 10px 4px 0;font-family:${FONT};font-size:15px;color:${C.accent}">&#9632;</td>
     <td style="padding:4px 0;font-family:${FONT};font-size:15px;line-height:1.5;color:${C.text}">
       <a href="${base}/product/${esc(pr.slug)}" style="color:${C.ink};font-weight:bold;text-decoration:none">${esc(pr.title)}</a>${pr.rating
         ? ` &nbsp;<span style="display:inline-block;padding:1px 8px;border-radius:999px;background:#fff1e6;color:#b4520f;font-size:12px;font-weight:bold;white-space:nowrap">Rated to ${esc(pr.rating)}</span>` : ''}
     </td></tr>`).join('')}</table>`;
}

const note = pr => pr.rating ? `Rated to ${pr.rating}` : (pr.features?.[0] || pr.tagline || '');

/** the products as photo cards, two to a row */
function productCards(b, base) {
  const cell = ({ p: pr }) => `<td width="50%" valign="top" style="padding:8px">
    <a href="${base}/product/${esc(pr.slug)}" style="display:block;text-decoration:none">
      <img src="${esc(img(pr.images?.[0], 560, base))}" width="256" alt="${esc(pr.title)}" style="display:block;width:100%;height:auto;border:0;border-radius:12px;background:${C.tile}">
    </a>
    <p style="margin:10px 0 3px;font-family:${FONT};font-size:13px;line-height:1.3;font-weight:bold;text-transform:uppercase;color:${C.ink}">
      <a href="${base}/product/${esc(pr.slug)}" style="color:${C.ink};text-decoration:none">${esc(pr.title)}</a></p>
    ${note(pr) ? `<p style="margin:0;font-family:${FONT};font-size:13px;line-height:1.4;color:${pr.rating ? '#b4520f' : C.soft};font-weight:${pr.rating ? 'bold' : 'normal'}">${esc(note(pr))}</p>` : ''}
  </td>`;
  const items = b.items.filter(i => i.p.images?.[0]);
  if (!items.length) return productList(b, base);
  const rows = [];
  for (let i = 0; i < items.length; i += 2) rows.push(`<tr>${cell(items[i])}${items[i + 1] ? cell(items[i + 1]) : '<td width="50%" style="padding:8px">&nbsp;</td>'}</tr>`);
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 14px">${rows.join('')}</table>`;
}

/** the products as photo rows: photo left, name and rating right */
function productRows(b, base) {
  const items = b.items.filter(i => i.p.images?.[0]);
  if (!items.length) return productList(b, base);
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 18px">${items.map(({ p: pr }) => `
    <tr><td width="96" valign="middle" style="padding:8px 14px 8px 0;border-bottom:1px solid ${C.line}">
      <a href="${base}/product/${esc(pr.slug)}"><img src="${esc(img(pr.images[0], 560, base))}" width="84" alt="${esc(pr.title)}" style="display:block;width:84px;height:auto;border:0;border-radius:10px;background:${C.tile}"></a></td>
    <td valign="middle" style="padding:8px 0;border-bottom:1px solid ${C.line};font-family:${FONT}">
      <a href="${base}/product/${esc(pr.slug)}" style="font-size:14px;font-weight:bold;text-transform:uppercase;color:${C.ink};text-decoration:none">${esc(pr.title)}</a>
      ${note(pr) ? `<div style="margin-top:4px;font-size:13px;color:${pr.rating ? '#b4520f' : C.soft};font-weight:${pr.rating ? 'bold' : 'normal'}">${esc(note(pr))}</div>` : ''}
    </td></tr>`).join('')}</table>`;
}

/** a row of small product photos (the pricing sheet's) */
function productStrip(b, base) {
  const items = b.items.filter(i => i.p.images?.[0]).slice(0, 4);
  if (!items.length) return productList(b, base);
  const w = Math.floor(100 / items.length);
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:4px 0 18px"><tr>${items.map(({ p: pr }) => `
    <td width="${w}%" valign="top" align="center" style="padding:0 5px">
      <a href="${base}/product/${esc(pr.slug)}" style="text-decoration:none"><img src="${esc(img(pr.images[0], 560, base))}" width="120" alt="${esc(pr.title)}" style="display:block;width:100%;max-width:120px;height:auto;border:0;border-radius:10px;background:${C.tile};margin:0 auto"></a>
      <p style="margin:8px 0 0;font-family:${FONT};font-size:11px;line-height:1.3;font-weight:bold;text-transform:uppercase;color:${C.ink}">${esc(pr.title)}</p>
    </td>`).join('')}</tr></table>`;
}

function pricingTable(b, { big = false } = {}) {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 18px;border:1px solid ${C.line};border-radius:12px;border-collapse:separate;overflow:hidden">
    <tr><td style="padding:10px 16px;background:${C.tile};font-family:${FONT};font-size:11px;font-weight:bold;letter-spacing:.14em;text-transform:uppercase;color:${C.mute}">Crew size</td>
        <td align="right" style="padding:10px 16px;background:${C.tile};font-family:${FONT};font-size:11px;font-weight:bold;letter-spacing:.14em;text-transform:uppercase;color:${C.mute}">Off every unit</td></tr>
    ${b.tiers.map((t, i) => `<tr>
      <td style="padding:${big ? 14 : 10}px 16px;border-top:1px solid ${C.line};font-family:${FONT};font-size:${big ? 17 : 15}px;font-weight:bold;color:${C.ink}">${esc(t.range)}</td>
      <td align="right" style="padding:${big ? 14 : 10}px 16px;border-top:1px solid ${C.line};font-family:'Arial Black',${FONT};font-size:${big ? 24 : 17}px;font-weight:900;color:${i === b.tiers.length - 1 ? C.accent : C.ink}">${t.off}%</td></tr>`).join('')}
  </table>`;
}

function button(text, link, { bg = C.accent, fg = '#ffffff' } = {}) {
  return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:6px 0 18px"><tr>
    <td bgcolor="${bg}" style="background:${bg};border-radius:999px">
      <a href="${esc(link)}" style="display:inline-block;padding:14px 30px;font-family:${FONT};font-size:14px;font-weight:bold;letter-spacing:.05em;text-transform:uppercase;color:${fg};text-decoration:none;border-radius:999px">${esc(text)} &rarr;</a>
    </td></tr></table>`;
}

/** "Rated to −50°F · Purchase orders welcome · Same-day quotes": the kit's own claims */
function trustRow() {
  const cells = [['−50°F', 'Coveralls rated to −50°F'], ['PO', 'Purchase orders welcome'], ['1 day', 'Quotes, usually the same business day']];
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:6px 0 4px;background:${C.tile};border-radius:12px"><tr>${cells.map(([big, small]) => `
    <td width="33%" align="center" valign="top" style="padding:16px 8px">
      <div style="font-family:'Arial Black',${FONT};font-size:20px;font-weight:900;color:${C.accent}">${esc(big)}</div>
      <div style="margin-top:4px;font-family:${FONT};font-size:12px;line-height:1.35;color:${C.soft}">${esc(small)}</div>
    </td>`).join('')}</tr></table>`;
}

/** the sender's card: name, title, phone, website and the logo */
function signatureCard(s, base, { sep = true } = {}) {
  const name = s.sender?.name || 'The Tecbro team';
  const title = [s.sender?.title, 'Tecbro'].filter(Boolean).join(', ');
  const phone = s.sender?.phone || '';
  const site = base.replace(/^https?:\/\//, '');
  return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:${sep ? '22px' : '8px'} 0 0;${sep ? `border-top:3px solid ${C.accent};` : ''}width:100%"><tr>
    <td valign="top" style="padding:16px 16px 0 0;font-family:${FONT}">
      <div style="font-size:16px;font-weight:bold;color:${C.ink}">${esc(name)}</div>
      <div style="margin-top:2px;font-size:13px;color:${C.soft}">${esc(title)}</div>
      <div style="margin-top:8px;font-size:13px;line-height:1.6;color:${C.soft}">
        ${phone ? `<a href="tel:${esc(phone.replace(/[^\d+]/g, ''))}" style="color:${C.ink};text-decoration:none;font-weight:bold">${esc(phone)}</a> &nbsp;·&nbsp; ` : ''}<a href="${base}" style="color:${C.blue};text-decoration:none;font-weight:bold">${esc(site)}</a>
      </div>
    </td>
    <td valign="top" align="right" width="150" style="padding:16px 0 0">
      <a href="${base}"><img src="${base}/img/brand/tecbro-logo-email.png" width="140" alt="Tecbro" style="display:block;width:140px;height:auto;border:0;color:${C.blue};font-size:20px;font-weight:bold"></a>
    </td></tr></table>`;
}

/** the legal lines under every email: who we are, and how to stop */
function footerHtml(lead, s, base) {
  const stop = lead?.id ? unsubscribeUrl(lead.id) : `${base}/api/outreach/unsubscribe/preview`;
  return `<tr><td style="padding:18px 28px 24px;font-family:${FONT};font-size:12px;line-height:1.6;color:${C.mute}">
    Tecbro${s.address ? ` · ${esc(s.address)}` : ''}<br>
    Not the right person, or rather not hear from us? Reply &ldquo;stop&rdquo;, or <a href="${esc(stop)}" style="color:${C.mute};text-decoration:underline">unsubscribe</a>.
  </td></tr>`;
}

const preheaderOf = blocks => {
  const first = blocks.find((b, i) => b.type === 'p' && i > 0 && b.text.length > 30);
  return first ? first.text.replace(/\s+/g, ' ').slice(0, 140) : '';
};

function shell({ subject, preheader, inner, page = C.page, framed = true }) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light only"><title>${esc(subject)}</title>
<style>@media (max-width:480px){.tb-big{font-size:30px!important}.tb-pad{padding-left:18px!important;padding-right:18px!important}}</style></head>
<body style="margin:0;padding:0;background:${page};font-family:${FONT};color:${C.ink}">
${preheader ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">${esc(preheader)}${'&nbsp;&zwnj;'.repeat(40)}</div>` : ''}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${page}" style="background:${page}"><tr><td align="center" style="padding:${framed ? '24px 12px' : '0'}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${C.card}" style="max-width:600px;background:${C.card};${framed ? 'border-radius:14px;overflow:hidden' : ''}">
${inner}
</table></td></tr></table></body></html>`;
}

const logoHeader = base => `<tr><td align="center" bgcolor="#ffffff" style="background:#ffffff;padding:18px 28px 14px;border-bottom:4px solid ${C.accent}">
  <a href="${base}" style="display:inline-block"><img src="${base}/img/brand/tecbro-logo-email.png" width="200" alt="Tecbro, Safety Supplies &amp; Tactical Gear" style="display:block;width:200px;max-width:100%;height:auto;border:0;color:${C.blue};font-size:24px;font-weight:bold"></a>
</td></tr>`;

/* ---------------------------------------------------------------- designs */

/**
 * The designed email, or null for "plain".
 * ctx: { lead, s (settings), kit, subject, headline, industry (the trade), base }
 */
export function renderDesign(design, body, ctx) {
  if (!design || design === 'plain' || !DESIGN_KEYS.includes(design)) return null;
  const { lead, s, subject, base } = ctx;
  const { blocks } = readBody(body, { sig: signature(s) });
  const preheader = preheaderOf(blocks);
  const trade = ctx.industry || {};
  /* the designs built around photos show the trade's gear even when this
     email's text does not list it (a follow-up), after the text */
  if (design !== 'letter' && !blocks.some(b => b.type === 'products') && trade.products?.length) {
    const bySlug = new Map(getProducts({}).map(x => [x.slug, x]));
    const items = trade.products.map(sl => bySlug.get(sl)).filter(Boolean).map(x => ({ p: x, line: x.title }));
    if (items.length) {
      const at = blocks.length > 1 ? blocks.length - 1 : blocks.length;   // before the last line (a question, a sign-off)
      blocks.splice(at, 0, { type: 'label', text: `The gear ${trade.short || 'our'} crews order most` }, { type: 'products', items });
    }
  }
  const quoteLink = `${base}/bulk-orders`;

  const bodyHtml = (opts = {}) => blocks.map(b => {
    if (b.type === 'p') return textBlock(b, base);
    if (b.type === 'label') return `<p style="margin:8px 0 6px;font-family:${FONT};font-size:12px;font-weight:bold;letter-spacing:.16em;text-transform:uppercase;color:${C.mute}">${esc(b.text)}</p>`;
    if (b.type === 'list') return plainList(b, base);
    if (b.type === 'pricing') return pricingTable(b, { big: opts.bigPricing });
    return (opts.products || productList)(b, base);
  }).join('\n');

  if (design === 'letter') {
    const inner = `<tr><td class="tb-pad" style="padding:30px 32px 6px">
      ${bodyHtml()}
      ${signatureCard(s, base)}
      <p style="margin:14px 0 0;font-family:${FONT};font-size:12px;line-height:1.5;color:${C.mute}">CHILL-BLOC&reg; insulated workwear &nbsp;·&nbsp; Rated to &minus;50&deg;F &nbsp;·&nbsp; Purchase orders welcome &nbsp;·&nbsp; Shipped from New York</p>
    </td></tr>${footerHtml(lead, s, base)}`;
    return shell({ subject, preheader, inner, page: '#ffffff', framed: false });
  }

  if (design === 'showcase') {
    const inner = `${logoHeader(base)}
    <tr><td class="tb-pad" style="padding:30px 28px 0">
      <p style="margin:0 0 8px;font-family:${FONT};font-size:12px;font-weight:bold;letter-spacing:.18em;text-transform:uppercase;color:${C.accent}">For ${esc(trade.short || 'your')} crews</p>
      <h1 class="tb-big" style="margin:0 0 22px;font-family:'Arial Black',${FONT};font-size:34px;line-height:1.08;font-weight:900;text-transform:uppercase;color:${C.ink}">${esc(ctx.headline || subject)}</h1>
      ${bodyHtml({ products: productCards })}
      ${button('Request a crew quote', quoteLink)}
      <p style="margin:0 0 8px;font-family:${FONT};font-size:12px;font-weight:bold;letter-spacing:.16em;text-transform:uppercase;color:${C.mute}">Why crews choose Tecbro</p>
      ${trustRow()}
      ${signatureCard(s, base)}
    </td></tr>
    <tr><td style="padding:0 0 10px">&nbsp;</td></tr>${footerHtml(lead, s, base)}`;
    return shell({ subject, preheader, inner });
  }

  if (design === 'pricing') {
    const hasTiers = blocks.some(b => b.type === 'pricing');
    const inner = `${logoHeader(base)}
    <tr><td align="center" bgcolor="${C.band}" style="background:${C.band};padding:34px 24px 30px">
      <p style="margin:0 0 12px;font-family:${FONT}"><span style="display:inline-block;padding:5px 13px;border:1px solid ${C.bandAccent};border-radius:999px;font-size:11px;font-weight:bold;letter-spacing:.16em;text-transform:uppercase;color:${C.bandAccent}">Volume pricing</span></p>
      <h1 class="tb-big" style="margin:0;font-family:'Arial Black',${FONT};font-size:38px;line-height:1.04;font-weight:900;text-transform:uppercase;color:${C.bandInk}">Crew pricing<br><span style="color:${C.bandAccent}">for ${esc(lead?.company || 'your team')}</span></h1>
      <p style="margin:12px 0 0;font-family:${FONT};font-size:14px;line-height:1.5;color:${C.bandSoft}">${hasTiers ? 'The bigger the crew, the lower the price per unit. Mixed products count together.' : 'Tell us the headcount and we quote the whole order, usually the same business day.'}</p>
    </td></tr>
    <tr><td class="tb-pad" style="padding:28px 28px 0">
      ${bodyHtml({ products: productStrip, bigPricing: true })}
      ${button('Get a quote for the crew', quoteLink)}
      ${signatureCard(s, base)}
    </td></tr>
    <tr><td style="padding:0 0 10px">&nbsp;</td></tr>${footerHtml(lead, s, base)}`;
    return shell({ subject, preheader, inner });
  }

  /* spotlight */
  const photo = TRADE_PHOTO[trade.key] || TRADE_PHOTO.general;
  const inner = `${logoHeader(base)}
  <tr><td style="padding:0"><img src="${esc(img(photo, 1200, base, true))}" width="600" alt="${esc(trade.label || 'Crews at work')}" style="display:block;width:100%;max-width:600px;height:auto;border:0"></td></tr>
  <tr><td bgcolor="${C.band}" style="background:${C.band};padding:26px 28px 24px" class="tb-pad">
    <p style="margin:0 0 6px;font-family:${FONT};font-size:12px;font-weight:bold;letter-spacing:.18em;text-transform:uppercase;color:${C.bandAccent}">${esc(trade.label || 'Cold-weather workwear')}</p>
    <h1 class="tb-big" style="margin:0;font-family:'Arial Black',${FONT};font-size:32px;line-height:1.08;font-weight:900;text-transform:uppercase;color:${C.bandInk}">Built for ${esc(trade.short || 'outdoor')} crews</h1>
    ${ctx.kit?.oneLiner ? `<p style="margin:10px 0 0;font-family:${FONT};font-size:14px;line-height:1.5;color:${C.bandSoft}">${esc(ctx.kit.oneLiner)}</p>` : ''}
  </td></tr>
  <tr><td class="tb-pad" style="padding:28px 28px 0">
    ${bodyHtml({ products: productRows })}
    ${button('See the bulk-order options', quoteLink)}
    ${signatureCard(s, base)}
  </td></tr>
  <tr><td style="padding:0 0 10px">&nbsp;</td></tr>${footerHtml(lead, s, base)}`;
  return shell({ subject, preheader, inner });
}
