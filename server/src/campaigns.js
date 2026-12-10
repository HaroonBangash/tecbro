/**
 * Email campaigns (admin › Email campaigns, Dec 2026): the designed emails the
 * shop sends its customers and subscribers -- a sale, new arrivals, an
 * announcement -- as against the plain emails of admin › Mail.
 *
 * A campaign is a subject, a look (light or dark) and a list of blocks, drawn
 * top to bottom between the logo and the footer:
 *
 *   poster    a picture the full width of the email (the shop's own poster), linked
 *   deal      a poster made of words: "UP TO / 30% OFF / line / code / ends"
 *   heading   a small line over a headline
 *   text      paragraphs ("**bold**" is bold; {name} is the reader's first name)
 *   button    one button
 *   products  products from the shop, two to a row: photo, name, price, link.
 *             Name, price and photo are read when the email is made, so a
 *             price changed since the draft is right in the email
 *   divider   a thin line
 *
 * WHO GETS IT: any of the newsletter sign-ups, the customers with an account,
 * everyone who has ordered, and addresses typed in -- less anyone who has
 * unsubscribed (mail_optouts, and Outreach's own list). Every email carries
 * an unsubscribe link (and the header mail apps turn into their own
 * "Unsubscribe" button) and the shop's postal address, as the law asks.
 *
 * SENDING is paced: one email every few seconds from the chosen mailbox, up
 * to DAILY_CAP a day (the rest carry on the next day), so the mailbox is not
 * taken for a spammer's. The queue is in the database (campaign_sends), so a
 * restart carries on where it stopped. Five failures in a row pause the
 * campaign with the server's answer shown in the admin.
 *
 * PICTURES are sent as JPEG through /api/mail/img (routes/campaigns.js): the
 * shop's photos are WebP, which Outlook and older mail apps do not show.
 */
import MailComposer from 'nodemailer/lib/mail-composer/index.js';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { db, getContent, getProducts } from './db.js';
import { settings, connected, mailboxFor, suppressed } from './outreach/store.js';
import { transportFor, fileInSent } from './outreach/mail.js';

db.exec(`
CREATE TABLE IF NOT EXISTS campaigns (
  id          INTEGER PRIMARY KEY,
  name        TEXT NOT NULL DEFAULT '',
  subject     TEXT NOT NULL DEFAULT '',
  preheader   TEXT NOT NULL DEFAULT '',
  mailbox     TEXT NOT NULL DEFAULT '',
  theme       TEXT NOT NULL DEFAULT 'light',
  blocks      TEXT NOT NULL DEFAULT '[]',
  audience    TEXT NOT NULL DEFAULT '{}',
  status      TEXT NOT NULL DEFAULT 'draft',   -- draft | sending | paused | sent
  error       TEXT NOT NULL DEFAULT '',
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at  TEXT NOT NULL DEFAULT (datetime('now')),
  sent_at     TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS campaign_sends (
  id          INTEGER PRIMARY KEY,
  campaign_id INTEGER NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  email       TEXT NOT NULL,
  name        TEXT NOT NULL DEFAULT '',
  status      TEXT NOT NULL DEFAULT 'queued',  -- queued | sent | failed
  error       TEXT NOT NULL DEFAULT '',
  sent_at     TEXT NOT NULL DEFAULT '',
  UNIQUE (campaign_id, email)
);
CREATE INDEX IF NOT EXISTS campaign_sends_queue ON campaign_sends (status, campaign_id);
CREATE TABLE IF NOT EXISTS mail_optouts (
  email      TEXT PRIMARY KEY,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
`);

export const DAILY_CAP = 400;        // emails a day, all campaigns together
const EVERY_MS = 4000;               // one email every four seconds
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const site = () => (process.env.PUBLIC_WEB_URL || 'http://127.0.0.1:3000').replace(/\/$/, '');
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = n => `$${(Math.round((Number(n) || 0) * 100) / 100).toFixed(2)}`;
const str = (v, max = 400) => String(v ?? '').replace(/\r/g, '').slice(0, max);
const J = (v, fallback) => { try { return JSON.parse(v); } catch { return fallback; } };

/* ------------------------------------------------------------- the blocks */

export const BLOCK_TYPES = ['poster', 'deal', 'heading', 'text', 'button', 'products', 'divider'];

/** a block as it is stored: only the fields its type has, trimmed */
function cleanBlock(b) {
  if (!b || !BLOCK_TYPES.includes(b.type)) return null;
  const id = str(b.id, 24) || Math.random().toString(36).slice(2, 10);
  switch (b.type) {
    case 'poster': return { id, type: 'poster', image: str(b.image, 300), link: str(b.link, 500), alt: str(b.alt, 200) };
    case 'deal': return {
      id, type: 'deal', eyebrow: str(b.eyebrow, 60), big: str(b.big, 40), line: str(b.line, 160),
      code: str(b.code, 40), ends: str(b.ends, 80), buttonText: str(b.buttonText, 40), link: str(b.link, 500),
    };
    case 'heading': return { id, type: 'heading', eyebrow: str(b.eyebrow, 60), text: str(b.text, 140), align: b.align === 'left' ? 'left' : 'center' };
    case 'text': return { id, type: 'text', text: str(b.text, 6000), align: ['left', 'center', 'justify'].includes(b.align) ? b.align : 'justify' };
    case 'button': return { id, type: 'button', text: str(b.text, 40), link: str(b.link, 500) };
    case 'products': return {
      id, type: 'products', heading: str(b.heading, 100),
      slugs: (Array.isArray(b.slugs) ? b.slugs : []).map(s => str(s, 120)).filter(Boolean).slice(0, 12),
      images: Object.fromEntries(Object.entries(b.images && typeof b.images === 'object' ? b.images : {}).slice(0, 12).map(([k, v]) => [str(k, 120), str(v, 300)])),
      buttonText: str(b.buttonText, 30) || 'Shop now',
    };
    default: return { id, type: 'divider' };
  }
}

/* starting points: the admin's "New campaign" choices */
export function template(kind) {
  const newest = getProducts().filter(p => p.images?.[0]).slice(0, 4).map(p => p.slug);
  const onSale = getProducts().filter(p => p.salePercent > 0 && p.images?.[0]).slice(0, 4).map(p => p.slug);
  const T = {
    sale: {
      name: 'Sale', subject: 'Our biggest sale of the season is on', preheader: 'Insulated workwear at its lowest prices. Ends soon.', theme: 'dark',
      blocks: [
        { type: 'deal', eyebrow: 'For a few days only', big: 'UP TO 30% OFF', line: 'Coveralls, bib overalls, parkas and gloves', code: '', ends: 'Ends Sunday at midnight ET', buttonText: 'Shop the sale', link: '/shop?sale=1' },
        { type: 'text', text: 'Hi {name},\n\nThe cold is here and so is our sale. For a few days, the gear our customers rely on through freezer shifts and winter sites is at its lowest prices of the season.\n\nSizes go fast in a sale. If you have had your eye on something, now is the time.' },
        { type: 'products', heading: 'In the sale', slugs: onSale.length >= 2 ? onSale : newest, buttonText: 'Shop now' },
        { type: 'button', text: 'See everything in the sale', link: '/shop?sale=1' },
      ],
    },
    arrivals: {
      name: 'New arrivals', subject: 'Just in: new cold-weather gear', preheader: 'New pieces have landed. See them first.', theme: 'light',
      blocks: [
        { type: 'heading', eyebrow: 'Just landed', text: 'New in the range' },
        { type: 'text', text: 'Hi {name},\n\nNew stock has arrived. These are the latest pieces in the CHILL-BLOC® line, built for full shifts in the cold and ready to ship from New York.' },
        { type: 'products', heading: '', slugs: newest, buttonText: 'View' },
        { type: 'button', text: 'See all new arrivals', link: '/shop' },
      ],
    },
    announcement: {
      name: 'Announcement', subject: 'News from Tecbro', preheader: '', theme: 'light',
      blocks: [
        { type: 'poster', image: '', link: '/', alt: '' },
        { type: 'heading', eyebrow: 'News', text: 'Write your headline here' },
        { type: 'text', text: 'Hi {name},\n\nWrite your message here.' },
        { type: 'button', text: 'Visit the shop', link: '/shop' },
      ],
    },
    blank: { name: 'New campaign', subject: '', preheader: '', theme: 'light', blocks: [{ type: 'text', text: 'Hi {name},\n\n' }] },
  };
  return T[kind] || T.blank;
}

/* ------------------------------------------------------------- the store */

const shape = row => row && ({
  id: row.id, name: row.name, subject: row.subject, preheader: row.preheader, mailbox: row.mailbox, theme: row.theme,
  blocks: J(row.blocks, []), audience: J(row.audience, {}), status: row.status, error: row.error,
  createdAt: row.created_at, updatedAt: row.updated_at, sentAt: row.sent_at, progress: progressOf(row.id),
});

export function progressOf(id) {
  const out = { total: 0, sent: 0, failed: 0, queued: 0 };
  for (const r of db.prepare('SELECT status, COUNT(*) n FROM campaign_sends WHERE campaign_id = ? GROUP BY status').all(id)) {
    out[r.status] = r.n; out.total += r.n;
  }
  return out;
}

export const listCampaigns = () => db.prepare('SELECT * FROM campaigns ORDER BY id DESC').all().map(shape);
export const getCampaign = id => shape(db.prepare('SELECT * FROM campaigns WHERE id = ?').get(Number(id)));

function cleanAudience(a = {}) {
  const extra = [...new Set(String(a.extra || '').toLowerCase().split(/[\s,;]+/).filter(e => EMAIL.test(e)))].slice(0, 2000);
  return { subscribers: !!a.subscribers, customers: !!a.customers, buyers: !!a.buyers, extra: extra.join('\n') };
}

export function cleanCampaign(c = {}) {
  return {
    name: str(c.name, 120).trim() || 'Untitled campaign',
    subject: str(c.subject, 200).trim(),
    preheader: str(c.preheader, 200).trim(),
    mailbox: str(c.mailbox, 120).trim().toLowerCase(),
    theme: c.theme === 'dark' ? 'dark' : 'light',
    blocks: (Array.isArray(c.blocks) ? c.blocks : []).map(cleanBlock).filter(Boolean).slice(0, 30),
    audience: cleanAudience(c.audience),
  };
}

export function createCampaign(kind) {
  const c = cleanCampaign({ ...template(kind), audience: { subscribers: true, customers: true, buyers: true } });
  const r = db.prepare('INSERT INTO campaigns (name, subject, preheader, mailbox, theme, blocks, audience) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(c.name, c.subject, c.preheader, defaultMailbox(), c.theme, JSON.stringify(c.blocks), JSON.stringify(c.audience));
  return getCampaign(r.lastInsertRowid);
}

export function saveCampaign(id, body) {
  const old = getCampaign(id);
  if (!old) return null;
  if (old.status !== 'draft') throw new Error('This campaign has been sent: make a copy to change it.');
  const c = cleanCampaign(body);
  db.prepare(`UPDATE campaigns SET name = ?, subject = ?, preheader = ?, mailbox = ?, theme = ?, blocks = ?, audience = ?, updated_at = datetime('now') WHERE id = ?`)
    .run(c.name, c.subject, c.preheader, c.mailbox, c.theme, JSON.stringify(c.blocks), JSON.stringify(c.audience), old.id);
  return getCampaign(old.id);
}

export function copyCampaign(id) {
  const old = getCampaign(id);
  if (!old) return null;
  const r = db.prepare('INSERT INTO campaigns (name, subject, preheader, mailbox, theme, blocks, audience) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(`${old.name} (copy)`.slice(0, 120), old.subject, old.preheader, old.mailbox, old.theme, JSON.stringify(old.blocks), JSON.stringify(old.audience));
  return getCampaign(r.lastInsertRowid);
}

export function deleteCampaign(id) {
  const c = getCampaign(id);
  if (!c) return false;
  if (c.status === 'sending') throw new Error('Pause it first: it is sending.');
  db.prepare('DELETE FROM campaign_sends WHERE campaign_id = ?').run(c.id);
  db.prepare('DELETE FROM campaigns WHERE id = ?').run(c.id);
  return true;
}

/* ----------------------------------------------------------- who gets it */

const PREFER = ['info@', 'sales@', 'support@', 'orders@'];
export function defaultMailbox(s = settings()) {
  const boxes = connected(s);
  for (const p of PREFER) { const m = boxes.find(b => b.address.startsWith(p)); if (m) return m.address; }
  return boxes[0]?.address || '';
}

const optedOut = email => !!db.prepare('SELECT 1 FROM mail_optouts WHERE email = ?').get(email) || suppressed(email);
const first = name => String(name || '').trim().split(/\s+/)[0] || '';

const GROUPS = {
  subscribers: () => db.prepare('SELECT email, \'\' name FROM subscribers').all(),
  customers: () => db.prepare('SELECT email, name FROM customers').all(),
  buyers: () => db.prepare("SELECT email, MAX(first_name) name FROM orders WHERE status != 'cancelled' GROUP BY email").all(),
};

/** how many each group holds, for the admin's tick boxes */
export function audienceCounts() {
  const out = {};
  for (const [k, rows] of Object.entries(GROUPS)) out[k] = new Set(rows().map(r => r.email.toLowerCase())).size;
  out.optedOut = db.prepare('SELECT COUNT(*) n FROM mail_optouts').get().n;
  return out;
}

/** the people a campaign goes to: one row an address, a name where one is known, nobody who has unsubscribed */
export function recipients(audience = {}) {
  const a = cleanAudience(audience);
  const people = new Map();
  const add = (email, name) => {
    email = String(email || '').trim().toLowerCase();
    if (!EMAIL.test(email)) return;
    const had = people.get(email);
    if (!had) people.set(email, first(name));   // new, or known so far without a name
  };
  for (const k of Object.keys(GROUPS)) if (a[k]) for (const r of GROUPS[k]()) add(r.email, r.name);
  for (const e of a.extra.split('\n')) add(e, '');
  /* a name from an account or an order, for an address that came without one */
  for (const [email, name] of people) {
    if (name) continue;
    const known = db.prepare('SELECT name FROM customers WHERE email = ?').get(email)?.name
      || db.prepare('SELECT first_name FROM orders WHERE email = ? ORDER BY id DESC').get(email)?.first_name;
    if (known) people.set(email, first(known));
  }
  const all = [...people].map(([email, name]) => ({ email, name }));
  const skipped = all.filter(p => optedOut(p.email)).length;
  return { list: all.filter(p => !optedOut(p.email)), skipped };
}

/* ----------------------------------------------------------- unsubscribe */

export function optoutToken(email, s = settings()) {
  const who = Buffer.from(String(email).toLowerCase()).toString('base64url');
  return `${who}.${createHmac('sha256', s.secret).update(`m:${String(email).toLowerCase()}`).digest('base64url').slice(0, 22)}`;
}
export function emailForToken(token) {
  const [who, mac] = String(token || '').split('.');
  if (!who || !mac) return null;
  let email = '';
  try { email = Buffer.from(who, 'base64url').toString('utf8'); } catch { return null; }
  if (!EMAIL.test(email)) return null;
  const want = Buffer.from(optoutToken(email).split('.')[1]);
  const got = Buffer.from(mac);
  return want.length === got.length && timingSafeEqual(want, got) ? email : null;
}
export const optoutUrl = email => `${site()}/api/mail/unsubscribe/${optoutToken(email)}`;
export function optOut(email) {
  db.prepare('INSERT INTO mail_optouts (email) VALUES (?) ON CONFLICT(email) DO NOTHING').run(String(email).toLowerCase());
  db.prepare("UPDATE campaign_sends SET status = 'failed', error = 'unsubscribed' WHERE email = ? AND status = 'queued'").run(String(email).toLowerCase());
}

/* ------------------------------------------------------------- the email */

const THEMES = {
  light: {
    page: '#f2f2f2', card: '#ffffff', ink: '#111111', soft: '#3a3a3a', mute: '#777777', line: '#e9e9e9',
    accent: '#f07a2c', onAccent: '#ffffff', band: '#12161b', bandInk: '#ffffff', bandAccent: '#ff9a3d', bandSoft: '#c9ced6',
    tile: '#f6f6f6', foot: '#fafafa',
  },
  dark: {
    page: '#0b0e12', card: '#14181d', ink: '#ffffff', soft: '#d3d8df', mute: '#8d95a1', line: '#2a3038',
    accent: '#ff8a2b', onAccent: '#14181d', band: '#1d1408', bandInk: '#ffffff', bandAccent: '#ffb629', bandSoft: '#e8d9b8',
    tile: '#ffffff', foot: '#101317',
  },
};
const FONT = "Arial,Helvetica,sans-serif";

/** an address in the email: the shop's own pages get the site in front */
const href = (link, base) => {
  const l = String(link || '').trim();
  if (!l) return base;
  if (/^(https?:|mailto:|tel:)/i.test(l)) return l;
  return `${base}${l.startsWith('/') ? '' : '/'}${l}`;
};
/** a picture as JPEG at the width the email shows it (twice, for sharp screens) */
const img = (src, w, base) => `${base}/api/mail/img?w=${w}&src=${encodeURIComponent(src)}`;
/** "**bold**", and the reader's name */
const rich = (text, name) => esc(String(text || '').replace(/\{name\}/gi, name || 'there'))
  .replace(/\*\*([^*\n]+)\*\*/g, '<b>$1</b>');
const plain = (text, name) => String(text || '').replace(/\{name\}/gi, name || 'there').replace(/\*\*([^*\n]+)\*\*/g, '$1');

/**
 * The email for one reader: { subject, text, html }.
 * `to` = { email, name }; `base` = where its links and pictures point (the
 * live site; the admin's preview passes the address it is open on).
 */
export function renderCampaign(c, to = {}, { base = site() } = {}) {
  const t = THEMES[c.theme] || THEMES.light;
  const info = getContent('site') || {};
  const name = first(to.name);
  const bySlug = new Map(getProducts().map(p => [p.slug, p]));
  const subject = plain(c.subject, name) || 'News from Tecbro';
  const pad = '0 28px';
  const lines = [];        // the plain-text copy
  const btn = (text, link, { bg = t.accent, fg = t.onAccent } = {}) => `
    <table role="presentation" cellpadding="0" cellspacing="0" align="center" style="margin:0 auto"><tr>
      <td align="center" bgcolor="${bg}" style="background:${bg};border-radius:999px">
        <a href="${esc(href(link, base))}" style="display:inline-block;padding:15px 34px;font-family:${FONT};font-size:15px;font-weight:bold;letter-spacing:.04em;text-transform:uppercase;color:${fg};text-decoration:none;border-radius:999px">${esc(text)} &rarr;</a>
      </td></tr></table>`;

  const parts = (c.blocks || []).map(b => {
    switch (b.type) {
      case 'poster': {
        if (!b.image) return '';
        lines.push(b.alt || '', href(b.link, base), '');
        return `<tr><td style="padding:0"><a href="${esc(href(b.link, base))}" style="display:block"><img src="${esc(img(b.image, 1200, base))}" width="600" alt="${esc(b.alt || '')}" style="display:block;width:100%;max-width:600px;height:auto;border:0;font-family:${FONT};font-size:16px;color:${t.ink}"></a></td></tr>`;
      }
      case 'deal': {
        lines.push([b.eyebrow, b.big, b.line].filter(Boolean).join(' | '), b.code ? `Code: ${b.code}` : '', b.ends || '', b.buttonText ? `${b.buttonText}: ${href(b.link, base)}` : '', '');
        return `<tr><td align="center" bgcolor="${t.band}" style="background:${t.band};padding:44px 24px 40px">
          ${b.eyebrow ? `<p style="margin:0 0 16px;font-family:${FONT}"><span style="display:inline-block;padding:6px 14px;border:1px solid ${t.bandAccent};border-radius:999px;font-size:12px;font-weight:bold;letter-spacing:.16em;text-transform:uppercase;color:${t.bandAccent}">${esc(b.eyebrow)}</span></p>` : ''}
          ${b.big ? `<h1 class="tb-h1" style="margin:0;font-family:'Arial Black',${FONT};font-size:46px;line-height:1.02;font-weight:900;letter-spacing:-.01em;text-transform:uppercase;color:${t.bandAccent}">${esc(b.big)}</h1>` : ''}
          ${b.line ? `<p style="margin:14px 0 0;font-family:${FONT};font-size:17px;line-height:1.45;color:${t.bandInk}">${rich(b.line, name)}</p>` : ''}
          ${b.code ? `<table role="presentation" cellpadding="0" cellspacing="0" align="center" style="margin:22px auto 0"><tr><td style="padding:11px 20px;border:2px dashed ${t.bandAccent};border-radius:10px;font-family:${FONT};font-size:14px;color:${t.bandSoft}">Use code&nbsp; <b style="font-size:19px;letter-spacing:.08em;color:${t.bandInk}">${esc(b.code)}</b></td></tr></table>` : ''}
          ${b.buttonText ? `<div style="margin-top:26px">${btn(b.buttonText, b.link, { bg: t.bandAccent, fg: '#14181d' })}</div>` : ''}
          ${b.ends ? `<p style="margin:18px 0 0;font-family:'Courier New',monospace;font-size:12px;letter-spacing:.14em;text-transform:uppercase;color:${t.bandSoft}">${esc(b.ends)}</p>` : ''}
        </td></tr>`;
      }
      case 'heading': {
        if (!b.text && !b.eyebrow) return '';
        lines.push(b.eyebrow ? b.eyebrow.toUpperCase() : '', (b.text || '').toUpperCase(), '');
        return `<tr><td align="${b.align}" style="padding:34px 28px 0">
          ${b.eyebrow ? `<p style="margin:0 0 8px;font-family:${FONT};font-size:12px;font-weight:bold;letter-spacing:.18em;text-transform:uppercase;color:${t.accent}">${esc(b.eyebrow)}</p>` : ''}
          ${b.text ? `<h2 style="margin:0;font-family:'Arial Black',${FONT};font-size:30px;line-height:1.1;font-weight:900;text-transform:uppercase;color:${t.ink}">${rich(b.text, name)}</h2>` : ''}
        </td></tr>`;
      }
      case 'text': {
        const paras = String(b.text || '').split(/\n\s*\n/).map(p => p.trim()).filter(Boolean);
        if (!paras.length) return '';
        lines.push(...paras.flatMap(p => [plain(p, name), '']));
        return `<tr><td style="padding:22px 28px 0">${paras.map(p =>
          `<p style="margin:0 0 14px;font-family:${FONT};font-size:16px;line-height:1.6;color:${t.soft};text-align:${b.align}">${rich(p, name).replace(/\n/g, '<br>')}</p>`).join('')}</td></tr>`;
      }
      case 'button': {
        if (!b.text) return '';
        lines.push(`${b.text}: ${href(b.link, base)}`, '');
        return `<tr><td align="center" style="padding:24px 28px 4px">${btn(b.text, b.link)}</td></tr>`;
      }
      case 'products': {
        const items = b.slugs.map(s => bySlug.get(s)).filter(p => p && (b.images?.[p.slug] || p.images?.[0]));
        if (!items.length) return '';
        if (b.heading) lines.push(b.heading.toUpperCase(), '');
        const cell = p => {
          const url = `${base}/product/${p.slug}`;
          const sale = p.salePercent > 0 && p.saleMinPrice > 0;
          lines.push(`${p.title} - ${sale ? `${money(p.saleMinPrice)} (was ${money(p.minPrice)})` : money(p.minPrice)}`, url, '');
          return `<td width="50%" valign="top" style="padding:8px">
            <a href="${esc(url)}" style="display:block;text-decoration:none">
              <img src="${esc(img(b.images?.[p.slug] || p.images[0], 560, base))}" width="256" alt="${esc(p.title)}" style="display:block;width:100%;height:auto;border:0;border-radius:12px;background:${t.tile}">
            </a>
            <p style="margin:12px 0 4px;font-family:${FONT};font-size:14px;line-height:1.3;font-weight:bold;text-transform:uppercase;color:${t.ink}"><a href="${esc(url)}" style="color:${t.ink};text-decoration:none">${esc(p.title)}</a></p>
            <p style="margin:0 0 10px;font-family:${FONT};font-size:15px;color:${t.ink}">${sale
              ? `<b style="color:${t.accent}">${money(p.saleMinPrice)}</b> <s style="color:${t.mute}">${money(p.minPrice)}</s> <span style="font-size:12px;font-weight:bold;color:${t.accent}">&minus;${p.salePercent}%</span>`
              : `<b>${money(p.minPrice)}</b>`}</p>
            <a href="${esc(url)}" style="font-family:${FONT};font-size:13px;font-weight:bold;letter-spacing:.06em;text-transform:uppercase;color:${t.accent};text-decoration:underline">${esc(b.buttonText)} &rarr;</a>
          </td>`;
        };
        const rows = [];
        for (let i = 0; i < items.length; i += 2) rows.push(`<tr>${cell(items[i])}${items[i + 1] ? cell(items[i + 1]) : '<td width="50%" style="padding:8px">&nbsp;</td>'}</tr>`);
        return `<tr><td style="padding:26px 20px 0">
          ${b.heading ? `<h2 style="margin:0 8px 8px;font-family:'Arial Black',${FONT};font-size:22px;line-height:1.15;font-weight:900;text-transform:uppercase;color:${t.ink}">${esc(b.heading)}</h2>` : ''}
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${rows.join('')}</table></td></tr>`;
      }
      default:
        return `<tr><td style="padding:30px 28px 0"><div style="height:1px;line-height:1px;font-size:1px;background:${t.line}">&nbsp;</div></td></tr>`;
    }
  }).join('\n');

  const stop = to.email ? optoutUrl(to.email).replace(site(), base) : `${base}/api/mail/unsubscribe/preview`;
  const where = ['Tecbro', info.address, info.phone].filter(Boolean).join(' · ');
  const text = [...lines, '--', where, 'You are getting this email because you shopped with us or signed up at tecbro.co.',
    `Unsubscribe: ${stop}`].join('\n').replace(/\n{3,}/g, '\n\n');

  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light only"><title>${esc(subject)}</title>
<style>@media (max-width:480px){.tb-h1{font-size:36px!important}h2{font-size:24px!important}}</style></head>
<body style="margin:0;padding:0;background:${t.page};font-family:${FONT};color:${t.ink}">
${c.preheader ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">${rich(c.preheader, name)}${'&nbsp;&zwnj;'.repeat(40)}</div>` : ''}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${t.page}" style="background:${t.page}"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${t.card}" style="max-width:600px;background:${t.card};border-radius:14px;overflow:hidden">
  <tr><td align="center" bgcolor="#ffffff" style="background:#ffffff;padding:18px 28px 14px;border-bottom:4px solid ${THEMES.light.accent}">
    <a href="${base}" style="display:inline-block"><img src="${base}/img/brand/tecbro-logo-email.png" width="230" height="71" alt="Tecbro, Safety Supplies &amp; Tactical Gear"
         style="display:block;width:230px;max-width:100%;height:auto;border:0;color:#0443ad;font-size:24px;font-weight:bold"></a>
  </td></tr>
${parts}
  <tr><td style="padding:0 0 34px">&nbsp;</td></tr>
  <tr><td align="center" bgcolor="${t.foot}" style="background:${t.foot};padding:22px 28px 26px;border-top:1px solid ${t.line};font-family:${FONT};font-size:12.5px;line-height:1.6;color:${t.mute}">
    <a href="${base}/shop" style="color:${t.soft};text-decoration:none;font-weight:bold;letter-spacing:.08em;text-transform:uppercase">Shop</a> &nbsp;·&nbsp;
    <a href="${base}/shop?sale=1" style="color:${t.soft};text-decoration:none;font-weight:bold;letter-spacing:.08em;text-transform:uppercase">Sale</a> &nbsp;·&nbsp;
    <a href="${base}/bulk" style="color:${t.soft};text-decoration:none;font-weight:bold;letter-spacing:.08em;text-transform:uppercase">Bulk orders</a> &nbsp;·&nbsp;
    <a href="${base}/contact" style="color:${t.soft};text-decoration:none;font-weight:bold;letter-spacing:.08em;text-transform:uppercase">Contact</a>
    <br><br>${esc(where)}
    <br>You are getting this email because you shopped with us or signed up at <a href="${base}" style="color:${t.mute}">tecbro.co</a>.
    <br><a href="${esc(stop)}" style="color:${t.mute};text-decoration:underline">Unsubscribe</a>
  </td></tr>
</table></td></tr></table></body></html>`;

  return { subject, text, html };
}

/* -------------------------------------------------------------- sending */

/** the checks before a campaign (or its test) may go */
function ready(c) {
  const s = settings();
  const m = mailboxFor(c.mailbox || defaultMailbox(s), s);
  if (!m?.pass) throw new Error('No mailbox is connected to send from: connect one in Outreach › Settings.');
  if (!c.subject) throw new Error('Write a subject line first.');
  if (!(c.blocks || []).length) throw new Error('The email is empty: add a block first.');
  return { s, m };
}

async function deliver(c, to, { s, m, file = false }) {
  const { subject, text, html } = renderCampaign(c, to);
  const stop = optoutUrl(to.email);
  const raw = await new MailComposer({
    from: { name: 'Tecbro', address: m.address }, to: to.name ? { name: to.name, address: to.email } : to.email,
    subject, text, html, date: new Date(),
    headers: { 'List-Unsubscribe': `<${stop}>, <mailto:${m.address}?subject=unsubscribe>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click', Precedence: 'bulk' },
  }).compile().build();
  /* tests: the email is written to a folder instead of being sent */
  if (process.env.CAMPAIGN_OUTBOX) {
    mkdirSync(process.env.CAMPAIGN_OUTBOX, { recursive: true });
    writeFileSync(join(process.env.CAMPAIGN_OUTBOX, `${c.id}-${to.email.replace(/[^a-z0-9.@_-]/gi, '_')}.eml`), raw);
    return;
  }
  await transportFor(s, m).sendMail({ envelope: { from: m.address, to: [to.email] }, raw });
  if (file) fileInSent(s, m, raw);   // one copy in the mailbox's Sent, not one a reader
}

/** one copy to one address, to look at before the real thing; the draft as saved */
export async function sendTest(id, to) {
  const c = getCampaign(id);
  if (!c) throw new Error('No such campaign');
  to = String(to || '').trim().toLowerCase();
  if (!EMAIL.test(to)) throw new Error('That email address does not look right.');
  const ctx = ready(c);
  await deliver({ ...c, subject: `[Test] ${c.subject}` }, { email: to, name: 'Test' }, ctx);
  return { ok: true, from: ctx.m.address };
}

/** queue it for everyone it goes to; the loop below does the sending */
export function startSending(id) {
  const c = getCampaign(id);
  if (!c) throw new Error('No such campaign');
  if (c.status !== 'draft') throw new Error('This campaign has already been sent.');
  ready(c);
  const { list } = recipients(c.audience);
  if (!list.length) throw new Error('Nobody to send to: tick a group, or add addresses.');
  const add = db.prepare('INSERT OR IGNORE INTO campaign_sends (campaign_id, email, name) VALUES (?, ?, ?)');
  for (const p of list) add.run(c.id, p.email, p.name);
  db.prepare("UPDATE campaigns SET status = 'sending', error = '', mailbox = ?, sent_at = datetime('now'), updated_at = datetime('now') WHERE id = ?")
    .run(c.mailbox || defaultMailbox(), c.id);
  return getCampaign(c.id);
}

export function pauseSending(id, why = '') {
  db.prepare("UPDATE campaigns SET status = 'paused', error = ? WHERE id = ? AND status = 'sending'").run(String(why).slice(0, 300), Number(id));
  return getCampaign(id);
}
export function resumeSending(id) {
  db.prepare("UPDATE campaigns SET status = 'sending', error = '' WHERE id = ? AND status = 'paused'").run(Number(id));
  return getCampaign(id);
}

export const sentToday = () => db.prepare("SELECT COUNT(*) n FROM campaign_sends WHERE status = 'sent' AND sent_at >= datetime('now', '-1 day')").get().n;

let busy = false;
let failsInARow = 0;
async function tick() {
  if (busy) return;
  busy = true;
  try {
    const next = db.prepare(`SELECT s.* FROM campaign_sends s JOIN campaigns c ON c.id = s.campaign_id
                             WHERE s.status = 'queued' AND c.status = 'sending' ORDER BY s.id LIMIT 1`).get();
    if (!next) {
      /* nothing left queued: the campaigns still marked sending are done */
      db.prepare(`UPDATE campaigns SET status = 'sent' WHERE status = 'sending'
                  AND NOT EXISTS (SELECT 1 FROM campaign_sends s WHERE s.campaign_id = campaigns.id AND s.status = 'queued')`).run();
      return;
    }
    if (sentToday() >= DAILY_CAP) return;      // the rest go tomorrow
    const c = getCampaign(next.campaign_id);
    const done = (status, error = '') => db.prepare("UPDATE campaign_sends SET status = ?, error = ?, sent_at = datetime('now') WHERE id = ?").run(status, String(error).slice(0, 300), next.id);
    if (optedOut(next.email)) { done('failed', 'unsubscribed'); return; }
    try {
      const ctx = ready(c);
      const firstOne = !db.prepare("SELECT 1 FROM campaign_sends WHERE campaign_id = ? AND status = 'sent'").get(c.id);
      await deliver(c, { email: next.email, name: next.name }, { ...ctx, file: firstOne });
      done('sent');
      failsInARow = 0;
    } catch (err) {
      const why = err.response || err.responseText || err.message || 'could not send';
      done('failed', why);
      if (++failsInARow >= 5) { failsInARow = 0; pauseSending(c.id, `Paused after five failures in a row. The mail server said: ${why}`); }
    }
  } catch (err) {
    console.warn('campaigns:', err.message);
  } finally {
    busy = false;
  }
}

export function startCampaigns() {
  const timer = setInterval(tick, Number(process.env.CAMPAIGN_EVERY_MS) || EVERY_MS);
  timer.unref?.();
}
