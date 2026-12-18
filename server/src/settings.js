/**
 * Settings (Dec 2026): the things a shop owner changes every few weeks or
 * every season -- the phone, the email, the address, opening hours, social
 * links, the announcement bar, delivery prices, the sale popup, the chat --
 * on one admin page (admin › Settings), in plain words.
 *
 * Each lives where it always did, in a content block (`site`, `shipping`,
 * `home.salePopup` ...), so the storefront reads it exactly as before. What
 * this adds is "everywhere at once": the phone number is also written into
 * the contact page's help boxes, the Spanish translations and the outreach
 * signature, and changing it by hand meant finding every copy. Saving one
 * here rewrites every copy (replaceEverywhere). A price is different: "$50"
 * can mean other things, so after a delivery price changes the places that
 * still say the old amount are listed, and the owner chooses (suggest).
 *
 * The admin helper (admin-helper.js) changes things through the same
 * saveSettings() and replaceText(), and only after the owner clicks Apply.
 */
import { getContent, getAllContent, setContent } from './db.js';
import { rewriteTranslations, dictionary, LANGS } from './i18n.js';
import { settings as outreachSettings, saveSettings as saveOutreachSettings } from './outreach/store.js';

/* ------------------------------------------------------------------ fields */

export const GROUPS = [
  { id: 'contact', title: 'Contact details', see: '/contact',
    blurb: 'How customers reach you. Change one here and it changes everywhere it shows: the top of every page, the footer, the contact page, the Spanish pages, order emails, the chat assistant and the outreach email signature.' },
  { id: 'social', title: 'Social media links', see: '/',
    blurb: 'The little icons in the footer. Paste the whole link to your page. Leave a box empty and that icon is hidden.' },
  { id: 'announcements', title: 'Announcement bar', see: '/',
    blurb: 'The thin strip of messages at the very top of every page. They take turns. Good for offers, holiday hours and delivery news.' },
  { id: 'delivery', title: 'Delivery prices', see: '/shipping-policy',
    blurb: 'What delivery costs. The basket and checkout charge exactly these, straight away.' },
  { id: 'sale', title: 'Sale popup and sale name', see: '/shop?sale=1',
    blurb: 'The window that opens a few seconds after someone arrives. It only shows while at least one product is on sale (which products, and how much off, is set on each product in Products).' },
  { id: 'chat', title: 'Chat assistant', see: '/',
    blurb: 'The chat button in the corner of the website that answers customers’ questions.' },
  { id: 'other', title: 'Other', see: '/',
    blurb: 'Smaller things that change once in a while.' },
];

const SOCIAL = ['Instagram', 'TikTok', 'Facebook', 'X', 'YouTube'];

/* id, group, where it is kept (block + key), kind, label, help */
export const FIELDS = [
  { id: 'phone', group: 'contact', block: 'site', key: 'phone', kind: 'phone', label: 'Phone number',
    help: 'Written the way customers should read it, e.g. +1 914 625 2266.' },
  { id: 'email', group: 'contact', block: 'site', key: 'email', kind: 'email', label: 'Email address',
    help: 'Where customers write to. The mailbox itself is set up at Hostinger.' },
  { id: 'hours', group: 'contact', block: 'site', key: 'hours', kind: 'text', label: 'Opening hours',
    help: 'e.g. Mon – Fri, 09:00 – 17:00 ET' },
  { id: 'address', group: 'contact', block: 'site', key: 'address', kind: 'text', label: 'Business address',
    help: 'Shown on the contact page (with the map) and the About page. US law also needs a postal address at the bottom of every outreach email, so it is used there too.' },
  { id: 'footerAddress', group: 'contact', block: 'site', key: 'footerAddress', kind: 'toggle', fallback: false,
    label: 'Also show the address in the footer of every page', help: 'Off: the footer shows only the email and phone.' },

  ...SOCIAL.map(name => ({ id: `social${name}`, group: 'social', block: 'site', social: name, kind: 'url', label: name,
    help: `e.g. https://www.${name === 'X' ? 'x' : name.toLowerCase()}.com/yourpage` })),

  { id: 'announcements', group: 'announcements', block: 'announcements', kind: 'messages', label: 'Messages',
    help: 'Each message can have a short link after it, e.g. "shop now" going to /shop.' },

  { id: 'deliveryFee', group: 'delivery', block: 'shipping', key: 'standard', kind: 'money', label: 'Delivery charge on smaller orders',
    help: 'Charged once per order. 0 = delivery is always free.' },
  { id: 'freeDeliveryFrom', group: 'delivery', block: 'shipping', key: 'freeThreshold', kind: 'money', label: 'Free delivery on orders from',
    help: 'Orders worth this much or more (after discounts) get free delivery. 0 = never free.' },
  { id: 'urgentPerItem', group: 'delivery', block: 'shipping', key: 'urgentPerItem', kind: 'money', label: 'Urgent delivery (2 business days), extra per item',
    help: 'Added for each item the customer marks urgent.' },

  { id: 'popupOn', group: 'sale', block: 'home.salePopup', key: 'enabled', kind: 'toggle', fallback: true, label: 'Show the sale popup' },
  { id: 'popupHeading', group: 'sale', block: 'home.salePopup', key: 'eyebrow', kind: 'text', label: 'Popup heading', help: 'e.g. Winter sale' },
  { id: 'popupWhat', group: 'sale', block: 'home.salePopup', key: 'what', kind: 'text', label: 'What is reduced',
    help: 'Finishes the sentence "Up to 20% off …", e.g. coveralls, parkas and gloves' },
  { id: 'popupNote', group: 'sale', block: 'home.salePopup', key: 'note', kind: 'text', label: 'Small print under the button' },
  { id: 'saleName', group: 'sale', block: 'shop.sale', key: 'title', kind: 'text', label: 'Sale name',
    help: 'Shown in the basket next to the discount, e.g. Winter sale.' },

  { id: 'chatOn', group: 'chat', block: 'chat', key: 'enabled', kind: 'toggle', fallback: true, label: 'Show the chat assistant on the website' },
  { id: 'chatGreeting', group: 'chat', block: 'chat', key: 'greeting', kind: 'longtext', label: 'First message customers see' },

  { id: 'copyright', group: 'other', block: 'footer.legal', key: 'copyright', kind: 'text', label: 'Copyright line at the bottom of every page',
    help: 'Change the year each January, e.g. Copyright © 2027 Tecbro. All rights reserved' },
  { id: 'darkMode', group: 'other', block: 'theme', key: 'customerDarkMode', kind: 'toggle', fallback: true,
    label: 'Let customers switch the website to dark mode' },
];

const byId = Object.fromEntries(FIELDS.map(f => [f.id, f]));

function read(f, all) {
  const blk = all[f.block];
  if (f.kind === 'messages') {
    return (Array.isArray(blk) ? blk : []).map(m => ({ text: m.text || '', linkText: m.linkText || '', href: m.href || '' }));
  }
  if (f.social) return (blk?.social || []).find(s => s.label === f.social)?.href || '';
  const v = blk?.[f.key];
  if (f.kind === 'toggle') return v === undefined ? f.fallback : v !== false;
  if (f.kind === 'money') return v === undefined || v === '' ? '' : Number(v);
  return v ?? '';
}

/** every setting's value now: { phone: '+1 914 ...', announcements: [...], ... } */
export function currentSettings(all = getAllContent()) {
  return Object.fromEntries(FIELDS.map(f => [f.id, read(f, all)]));
}

/* ---------------------------------------------------------------- checking */

const EMAIL = /^[^\s@<>(),;:"]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/i;

function clean(f, v) {
  const fail = msg => { throw Object.assign(new Error(`${f.label}: ${msg}`), { status: 400 }); };
  switch (f.kind) {
    case 'toggle': return v === true || v === 'true' || v === 1;
    case 'money': {
      const n = Number(String(v).replace(/[$,\s]/g, ''));
      if (String(v).trim() === '' || !Number.isFinite(n) || n < 0 || n > 10000) fail('type an amount in dollars, e.g. 50.');
      return Math.round(n * 100) / 100;
    }
    case 'email': {
      const s = String(v || '').trim();
      if (!EMAIL.test(s)) fail('that does not look like an email address.');
      return s;
    }
    case 'phone': {
      const s = String(v || '').trim().replace(/\s+/g, ' ');
      const digits = s.replace(/\D/g, '');
      if (digits.length < 7 || digits.length > 15 || /[^\d\s()+.-]/.test(s)) fail('type the number with digits, e.g. +1 914 625 2266.');
      return s;
    }
    case 'url': {
      const s = String(v || '').trim();
      if (!s) return '';
      const url = /^https?:\/\//i.test(s) ? s : `https://${s}`;
      try { new URL(url); } catch { fail('paste the whole link, e.g. https://www.instagram.com/yourpage'); }
      return url;
    }
    case 'messages': {
      if (!Array.isArray(v)) fail('expected a list of messages.');
      const list = v.map(m => ({
        text: String(m?.text || '').trim().slice(0, 160),
        linkText: String(m?.linkText || '').trim().slice(0, 40),
        href: String(m?.href || '').trim().slice(0, 300),
      })).filter(m => m.text);
      if (list.length > 8) fail('8 messages at most.');
      for (const m of list) {
        if (m.href && !/^(\/|https?:\/\/|mailto:|tel:)/i.test(m.href)) fail(`the link for "${m.text}" should start with / (a page on this website) or https://`);
      }
      return list;
    }
    case 'longtext': {
      const s = String(v ?? '').trim();
      if (!s) fail('it cannot be empty.');
      return s.slice(0, 600);
    }
    default: {
      const s = String(v ?? '').trim().replace(/\s+/g, ' ');
      if (!s && f.id !== 'popupNote') fail('it cannot be empty.');
      return s.slice(0, 240);
    }
  }
}

/* ------------------------------------------------ the same text everywhere */

const escape = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** a phone number written any usual way: +1 718 974 3615, (718) 974-3615, 7189743615, tel:+17189743615 */
function phonePattern(old) {
  const d = old.replace(/\D/g, '');
  if (d.length < 7) return null;
  const local = d.length === 11 && d.startsWith('1') ? d.slice(1) : d;
  const sep = '[\\s.\\-]*';
  const body = local.length === 10
    ? `\\(?${local.slice(0, 3)}\\)?${sep}${local.slice(3, 6)}${sep}${local.slice(6)}`
    : local.split('').join(sep);
  return new RegExp(`(?<![\\d])(?:\\+?1${sep})?${body}(?![\\d])`, 'g');
}

/** for a tel: link: +19146252266 */
export function telOf(phone) {
  const d = String(phone).replace(/\D/g, '');
  return `tel:+${d.length === 10 ? `1${d}` : d}`;
}

/** an amount in dollars as the website writes it: $50 or $49.99 */
const dollars = n => `$${Number(n) % 1 ? Number(n).toFixed(2) : Number(n)}`;
function moneyPattern(n) {
  const whole = Number(n) % 1 === 0;
  const core = whole ? `${Number(n)}(?:\\.00)?` : Number(n).toFixed(2);
  return new RegExp(`\\$\\s?${core}(?![\\d]|[.,]\\d)`, 'g');
}

/** a function that makes the change in one string (keeping tel: links as digits) */
function changer(pattern, next, { phone = false } = {}) {
  return s => {
    if (typeof s !== 'string') return s;
    pattern.lastIndex = 0;
    const out = s.replace(pattern, (m, offset, whole) =>
      (phone && /tel:\s*$/i.test(whole.slice(Math.max(0, offset - 5), offset)) ? telOf(next).slice(4) : next));
    pattern.lastIndex = 0;
    return out;
  };
}

/** every string in a value, changed by `fn` */
function walk(v, fn) {
  if (typeof v === 'string') return fn(v);
  if (Array.isArray(v)) return v.map(x => walk(x, fn));
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x, fn)]));
  return v;
}

/* where a content block shows, in the owner's words */
const NAMES = {
  site: 'Contact details (header, footer, contact page)',
  announcements: 'Announcement bar (top of every page)',
  nav: 'Menu',
  shipping: 'Delivery prices and their note',
  chat: 'Chat assistant',
  theme: 'Dark mode switch',
  'contact.support': 'Contact page – the three help boxes',
  'contact.header': 'Contact page – heading',
  'footer.legal': 'Footer – copyright and policy links',
  'footer.columns': 'Footer – link columns',
  'footer.newsletter': 'Footer – newsletter box',
  'home.salePopup': 'Sale popup',
  'home.sale': 'Homepage – sale band',
  'home.heroSlides': 'Homepage – big banners at the top',
  'home.reviews': 'Homepage – reviews',
  'shop.sale': 'The sale (name and products)',
  'shop.saleBanner': 'Shop page – sale banner',
  'faq.groups': 'FAQ page – questions and answers',
  'faq.header': 'FAQ page – heading',
  'size.guide': 'Size guide page',
  'product.sizeChart': 'Product pages – size chart',
  'auth.panel': 'Log in and sign up pages',
};
const words = s => s.replace(/([A-Z])/g, ' $1').replace(/[-.]/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
export function placeName(key) {
  if (NAMES[key]) return NAMES[key];
  const [head, ...rest] = key.split('.');
  const tail = rest.join(' ');
  if (head === 'page') return `${tail.replace(/-/g, ' ').replace(/^./, c => c.toUpperCase())} page`;
  if (head === 'home') return `Homepage – ${words(tail)}`;
  if (head === 'about') return `About page – ${words(tail)}`;
  if (head === 'shop' && rest[0] === 'category') return `Category page – ${words(rest.slice(1).join(' '))}`;
  if (head === 'shop') return `Shop page – ${words(tail)}`;
  if (head === 'journal') return `Journal – ${words(tail)}`;
  return words(key);
}
/** the admin page where that block is edited by hand */
export function placeLink(key) {
  if (['site', 'announcements', 'shipping', 'chat', 'theme', 'home.salePopup', 'footer.legal'].includes(key)) return '/admin/settings';
  if (key === 'home.heroSlides') return '/admin/banners';
  if (key === 'home.reviews') return '/admin/home-reviews';
  if (key === 'home.layout') return '/admin/homepage';
  if (key === 'shop.order') return '/admin/product-order';
  return `/admin/content?key=${encodeURIComponent(key)}`;
}

function snippet(s, pattern) {
  pattern.lastIndex = 0;
  const m = pattern.exec(s);
  pattern.lastIndex = 0;
  if (!m) return s.slice(0, 120);
  const from = Math.max(0, m.index - 50);
  const to = Math.min(s.length, m.index + m[0].length + 50);
  return `${from ? '…' : ''}${s.slice(from, to)}${to < s.length ? '…' : ''}`;
}

/** where a pattern shows on the website: [{ key, name, link, count, snippet }] */
function findPattern(pattern, { except = [] } = {}) {
  const out = [];
  for (const [key, value] of Object.entries(getAllContent())) {
    if (except.includes(key)) continue;
    let count = 0;
    let first = '';
    walk(value, s => {
      pattern.lastIndex = 0;
      const hits = s.match(pattern);
      if (hits) { count += hits.length; if (!first) first = snippet(s, pattern); }
      return s;
    });
    pattern.lastIndex = 0;
    if (count) out.push({ key, name: placeName(key), link: placeLink(key), count, snippet: first });
  }
  return out;
}

/**
 * Makes `fn` in every content block (or only `keys`), the Spanish
 * translations, and the outreach signature and postal address. Returns the
 * places changed.
 */
function applyEverywhere(fn, { keys = null, outreach = true } = {}) {
  const places = [];
  for (const [key, value] of Object.entries(getAllContent())) {
    if (keys && !keys.includes(key)) continue;
    const next = walk(value, fn);
    if (JSON.stringify(next) !== JSON.stringify(value)) {
      setContent(key, next);
      places.push({ key, name: placeName(key) });
    }
  }
  const spanish = rewriteTranslations(fn);
  if (spanish.carried) places.push({ key: 'translations', name: `Spanish website (${spanish.carried} ${spanish.carried === 1 ? 'translation' : 'translations'})` });
  /* the Spanish said it in its own words: the new English shows there until translated (admin › Spanish) */
  if (spanish.untranslated) places.push({ key: 'spanish-waiting', name: `Spanish website: ${spanish.untranslated} ${spanish.untranslated === 1 ? 'text now shows' : 'texts now show'} the new English words` });
  if (outreach) {
    try {
      const s = outreachSettings();
      const phone = fn(s.sender.phone || '');
      const address = fn(s.address || '');
      if (phone !== s.sender.phone || address !== s.address) {
        saveOutreachSettings({ sender: { ...s.sender, phone }, address });
        places.push({ key: 'outreach', name: 'Outreach emails – signature and postal address' });
      }
    } catch (err) {
      console.warn(`settings: outreach signature not updated: ${err.message}`);
    }
  }
  return places;
}

/* -------------------------------------------------------------- saving */

/* the delivery note, as the shop first wrote it, for given prices */
const deliveryNote = r => `Regular delivery is free on orders of ${dollars(r.freeThreshold)} or more to the continental US, and ${dollars(r.standard)} on smaller orders. Urgent delivery, within 2 business days, is ${dollars(r.urgentPerItem)} more per item.`;

/**
 * Saves some settings: `patch` is { fieldId: newValue }. Text that other
 * places repeat (phone, email, address, hours) is changed there too.
 * Returns { settings, changed: [labels], places: [where else it changed],
 * suggest: [{ find, replace, places }] -- old prices still written somewhere }.
 */
export function saveSettings(patch = {}) {
  const before = getAllContent();
  const now = currentSettings(before);
  const wanted = {};
  for (const [id, v] of Object.entries(patch || {})) {
    const f = byId[id];
    if (!f) throw Object.assign(new Error(`There is no setting called ${id}.`), { status: 400 });
    const value = clean(f, v);
    if (JSON.stringify(value) !== JSON.stringify(now[id])) wanted[id] = value;
  }
  if (!Object.keys(wanted).length) return { settings: now, changed: [], places: [], suggest: [] };

  /* 1. the repeated copies, first: walking `site` would otherwise see the new value next to the old */
  const places = [];
  const add = list => list.forEach(p => { if (!places.some(x => x.key === p.key)) places.push(p); });
  const swaps = [];
  if (wanted.phone && now.phone) {
    const p = phonePattern(now.phone);
    if (p) swaps.push(changer(p, wanted.phone, { phone: true }));
  }
  for (const id of ['email', 'address', 'hours']) {
    if (wanted[id] && now[id]) swaps.push(changer(new RegExp(escape(now[id]), id === 'email' ? 'gi' : 'g'), wanted[id]));
  }
  if (swaps.length) add(applyEverywhere(s => swaps.reduce((x, fn) => fn(x), s)));

  /* 2. the settings themselves */
  const blocks = {};
  const blockOf = name => (blocks[name] ??= structuredClone(getContent(name) ?? (name === 'announcements' ? [] : {})));
  for (const [id, value] of Object.entries(wanted)) {
    const f = byId[id];
    if (f.kind === 'messages') { blocks[f.block] = value; continue; }
    const blk = blockOf(f.block);
    if (f.social) {
      blk.social = Array.isArray(blk.social) ? blk.social : SOCIAL.map(label => ({ label, href: '' }));
      const s = blk.social.find(x => x.label === f.social);
      if (s) s.href = value; else blk.social.push({ label: f.social, href: value });
      continue;
    }
    blk[f.key] = value;
    if (id === 'phone') blk.phoneHref = telOf(value);
  }
  /* the delivery note follows the prices, unless someone has rewritten it in their own words */
  const suggest = [];
  if (['deliveryFee', 'freeDeliveryFrom', 'urgentPerItem'].some(id => id in wanted)) {
    const ship = blockOf('shipping');
    const old = { standard: now.deliveryFee, freeThreshold: now.freeDeliveryFrom, urgentPerItem: now.urgentPerItem };
    if (!ship.note || ship.note === deliveryNote(old)) ship.note = deliveryNote(ship);
    for (const [id, field] of [['freeDeliveryFrom', 'freeThreshold'], ['deliveryFee', 'standard'], ['urgentPerItem', 'urgentPerItem']]) {
      if (!(id in wanted) || now[id] === '' || !(Number(now[id]) > 0)) continue;
      const found = findPattern(moneyPattern(now[id]), { except: ['shipping'] });
      if (found.length) suggest.push({ find: dollars(now[id]), replace: dollars(ship[field]), what: byId[id].label, places: found });
    }
  }
  for (const [name, value] of Object.entries(blocks)) {
    setContent(name, value);
    if (!places.some(p => p.key === name)) places.push({ key: name, name: placeName(name) });
  }
  return {
    settings: currentSettings(),
    changed: Object.keys(wanted).map(id => byId[id].label),
    places,
    suggest,
  };
}

/**
 * What saving `patch` would change, without saving: [{ id, label, kind,
 * from, to }]. Throws, as saving would, on a value that will not do. The
 * admin helper shows this on its Apply card.
 */
export function previewSettings(patch = {}) {
  const now = currentSettings();
  const out = [];
  for (const [id, v] of Object.entries(patch || {})) {
    const f = byId[id];
    if (!f) throw Object.assign(new Error(`There is no setting called ${id}.`), { status: 400 });
    const to = clean(f, v);
    if (JSON.stringify(to) !== JSON.stringify(now[id])) out.push({ id, label: f.label, kind: f.kind, from: now[id], to });
  }
  return out;
}

/* --------------------------------------------------- find and replace */

/** where some text shows on the website (English pages), and in Spanish */
export function findText(text) {
  const q = String(text || '').trim();
  if (q.length < 2) return { places: [], spanish: 0 };
  const pattern = new RegExp(escape(q), 'gi');
  const has = s => { pattern.lastIndex = 0; const hit = pattern.test(s); pattern.lastIndex = 0; return hit; };
  let spanish = 0;
  for (const lang of LANGS) {
    for (const [source, target] of dictionary(lang)) if (has(source) || has(target)) spanish++;
  }
  return { places: findPattern(pattern), spanish };
}

/**
 * Changes `find` to `replace` on the website's pages (every content block,
 * or only `keys`) and in the Spanish translations. Exact text, any capitals.
 * A dollar amount ("$50") only matches that amount, not $500.
 */
export function replaceText(find, replace, keys = null) {
  const q = String(find || '').trim();
  const to = String(replace ?? '').trim();
  if (q.length < 2) throw Object.assign(new Error('Type at least two letters to look for.'), { status: 400 });
  if (q === to) throw Object.assign(new Error('The new text is the same as the old.'), { status: 400 });
  if (to.length > 500) throw Object.assign(new Error('The new text is too long.'), { status: 400 });
  const money = q.match(/^\$\s?(\d+(?:\.\d{1,2})?)$/);
  const pattern = money ? moneyPattern(money[1]) : new RegExp(escape(q), 'gi');
  const list = Array.isArray(keys) && keys.length ? keys.map(String) : null;
  const places = applyEverywhere(changer(pattern, to), { keys: list, outreach: false });
  return { places };
}
