/**
 * Outreach (admin): the businesses Tecbro pitches to, what has been said to
 * each, and the emails waiting to go.
 *
 *   outreach_leads    one row a business: who, what trade, where it stands
 *   outreach_events   its history: emails, replies, calls, notes, changes
 *   outreach_emails   every email, from draft to sent
 *   outreach_suppress addresses that must never be emailed again
 *                     (unsubscribed, bounced), kept even when the business
 *                     is deleted, so a re-import cannot bring them back
 *   outreach_kv       the sales kit
 *
 * A business "in sequence" gets the kit's emails one after another, each a
 * set number of days after the last, until it replies, its status is moved
 * on, it unsubscribes or bounces, or the emails run out. mail.js sends them.
 *
 * Settings (the mailbox and its password, the sending limits) live in
 * server/data/outreach.json, readable by the site's user only; the password
 * never goes back to the browser.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { randomBytes, createHmac, timingSafeEqual } from 'node:crypto';
import { db, DATA_DIR, getContent, getProducts } from '../db.js';
import { DEFAULT_KIT, withDefaults, DESIGN_KEYS } from './kit.js';

db.exec(`
CREATE TABLE IF NOT EXISTS outreach_leads (
  -- AUTOINCREMENT: a deleted business's number is never given to a new one,
  -- so an old email's unsubscribe link cannot unsubscribe someone else
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  company      TEXT NOT NULL,
  contact      TEXT NOT NULL DEFAULT '',
  title        TEXT NOT NULL DEFAULT '',          -- job title
  email        TEXT NOT NULL DEFAULT '' COLLATE NOCASE,
  phone        TEXT NOT NULL DEFAULT '',
  website      TEXT NOT NULL DEFAULT '',
  industry     TEXT NOT NULL DEFAULT 'general',   -- a sales-kit trade key
  city         TEXT NOT NULL DEFAULT '',
  state        TEXT NOT NULL DEFAULT '',
  crew_size    INTEGER,
  source       TEXT NOT NULL DEFAULT '',
  tags         TEXT NOT NULL DEFAULT '',          -- comma separated
  notes        TEXT NOT NULL DEFAULT '',
  status       TEXT NOT NULL DEFAULT 'new',
  mail_ok      TEXT NOT NULL DEFAULT '',          -- '' not checked, ok, none (no mail server), bad
  in_sequence  INTEGER NOT NULL DEFAULT 0,
  step         INTEGER NOT NULL DEFAULT 0,        -- sequence emails sent
  next_at      TEXT,                              -- ISO time the next one is due
  follow_up_on TEXT NOT NULL DEFAULT '',          -- YYYY-MM-DD, a reminder for you (a call ...)
  won_value    REAL,
  last_contact_at TEXT,
  replied_at   TEXT,
  created_at   TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at   TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE UNIQUE INDEX IF NOT EXISTS outreach_leads_email ON outreach_leads(email) WHERE email != '';
CREATE INDEX IF NOT EXISTS outreach_leads_status ON outreach_leads(status);

CREATE TABLE IF NOT EXISTS outreach_events (
  id       INTEGER PRIMARY KEY,
  lead_id  INTEGER NOT NULL REFERENCES outreach_leads(id) ON DELETE CASCADE,
  kind     TEXT NOT NULL,      -- sent reply autoreply bounce unsubscribe call note status import
  summary  TEXT NOT NULL DEFAULT '',
  body     TEXT NOT NULL DEFAULT '',
  at       TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS outreach_events_lead ON outreach_events(lead_id, at);

CREATE TABLE IF NOT EXISTS outreach_emails (
  id          INTEGER PRIMARY KEY,
  lead_id     INTEGER NOT NULL REFERENCES outreach_leads(id) ON DELETE CASCADE,
  step        INTEGER NOT NULL DEFAULT 1,     -- 1 = the first email; 0 = a one-off
  subject     TEXT NOT NULL,
  body        TEXT NOT NULL,
  status      TEXT NOT NULL DEFAULT 'draft',  -- draft (waits for you) queued sent failed cancelled
  ai          TEXT NOT NULL DEFAULT '',       -- '' template, pending, done, failed
  ai_note     TEXT NOT NULL DEFAULT '',
  message_id  TEXT NOT NULL DEFAULT '',
  in_reply_to TEXT NOT NULL DEFAULT '',
  error       TEXT NOT NULL DEFAULT '',
  tries       INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  approved_at TEXT,
  sent_at     TEXT
);
CREATE INDEX IF NOT EXISTS outreach_emails_status ON outreach_emails(status, id);
CREATE INDEX IF NOT EXISTS outreach_emails_lead ON outreach_emails(lead_id);
CREATE INDEX IF NOT EXISTS outreach_emails_msg ON outreach_emails(message_id);

CREATE TABLE IF NOT EXISTS outreach_suppress (
  email  TEXT PRIMARY KEY COLLATE NOCASE,
  reason TEXT NOT NULL,
  at     TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS outreach_kv (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
`);

/* ------------------------------------------------------------- vocabulary */

export const STATUSES = [
  ['new', 'Not contacted'],
  ['contacted', 'Contacted'],
  ['replied', 'Replied'],
  ['interested', 'Interested'],
  ['quoted', 'Quote sent'],
  ['won', 'Customer'],
  ['lost', 'Not interested'],
  ['unsubscribed', 'Unsubscribed'],
  ['bounced', 'Bad address'],
];
const STATUS_KEYS = new Set(STATUSES.map(s => s[0]));
/** statuses the automatic emails keep going for */
const SEQUENCE_OK = new Set(['new', 'contacted']);
/** statuses that mean "never email again" */
const STOPPED = new Set(['unsubscribed', 'bounced']);

export const now = () => new Date().toISOString();
const NY = 'America/New_York';
export const nyDay = (d = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: NY }).format(d);

/* --------------------------------------------------------------- settings */

const SETTINGS_FILE = resolve(DATA_DIR, 'outreach.json');
const readJson = (file, fallback) => { try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return fallback; } };
const writeJson = (file, value) => writeFileSync(file, JSON.stringify(value, null, 1), { mode: 0o600 });

/* Columns added after the first release: the mailbox each email went from,
   and the one a business is written to from (its follow-ups stay in one thread);
   an event's ref is a reply's Message-ID, so answering it threads; the design
   a one-off email from a business's page went out in ('' = plain text). */
for (const [table, col] of [['outreach_emails', 'mailbox'], ['outreach_leads', 'mailbox'], ['outreach_events', 'ref'], ['outreach_emails', 'design']]) {
  if (!db.prepare(`PRAGMA table_info(${table})`).all().some(c => c.name === col)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${col} TEXT NOT NULL DEFAULT ''`);
  }
}

const HOSTINGER = { smtpHost: 'smtp.hostinger.com', smtpPort: 465, imapHost: 'imap.hostinger.com', imapPort: 993 };
/* the shop's mailboxes (Hostinger, Dec 2026); sales@ sends the outreach to begin with */
const DEFAULT_MAILBOXES = ['sales@tecbro.co', 'info@tecbro.co', 'support@tecbro.co', 'orders@tecbro.co']
  .map(address => ({ address, pass: '', outreach: address.startsWith('sales@') }));

const SETTING_DEFAULTS = {
  sending: {
    on: false,                 // the master switch
    days: [1, 2, 3, 4, 5],     // Mon-Fri (0 = Sunday), New York
    startHour: 8, endHour: 17, // New York time
    // each mailbox starts slowly and builds up, so it is not taken for a spammer
    startPerDay: 15, stepPerDay: 5, maxPerDay: 40,   // per mailbox
    gapSeconds: 120,           // at least this long between two emails (plus up to half again at random)
    autoFollowups: true,       // follow-ups go without asking; off: they wait in Emails like the first
    useAi: true,
    aiPerDay: 150,             // AI drafts a day at most: the chat assistant shares the allowance
  },
  sender: { name: '', title: '', phone: '' },
  address: '',
};

function rawSettings() {
  const s = readJson(SETTINGS_FILE, {});
  // the first release had one mailbox (s.mailbox); it becomes the first of the list
  if (!Array.isArray(s.mailboxes)) {
    const old = s.mailbox || {};
    s.mailboxes = DEFAULT_MAILBOXES.map(m => ({ ...m }));
    if (old.user) {
      const user = old.user.toLowerCase();
      s.mailboxes = s.mailboxes.filter(m => m.address !== user);
      s.mailboxes.unshift({ address: user, pass: old.pass || '', outreach: true, inbox: s.inbox, firstSendDay: s.firstSendDay });
      s.mailboxes.forEach((m, i) => { if (i) m.outreach = false; });
    }
    if (old.smtpHost) s.servers = { smtpHost: old.smtpHost, smtpPort: old.smtpPort, imapHost: old.imapHost, imapPort: old.imapPort };
    if (old.fromName && !s.sender?.name) s.sender = { ...(s.sender || {}), name: old.fromName };
    delete s.mailbox; delete s.inbox;
  }
  return {
    ...s,
    servers: { ...HOSTINGER, ...(s.servers || {}) },
    sending: { ...SETTING_DEFAULTS.sending, ...(s.sending || {}) },
    sender: { ...SETTING_DEFAULTS.sender, ...(s.sender || {}) },
    address: s.address ?? '',
  };
}

/** the settings as the code uses them, passwords included: never send this to a browser */
export function settings() {
  const s = rawSettings();
  if (!s.secret) {   // signs the unsubscribe links
    s.secret = randomBytes(32).toString('hex');
    writeJson(SETTINGS_FILE, s);
  }
  const site = getContent('site') || {};
  if (!s.address) s.address = site.address || '';
  if (!s.sender.phone) s.sender.phone = site.phone || '';
  return s;
}

/** connected mailboxes (a password saved) */
export const connected = (s = settings()) => s.mailboxes.filter(m => m.pass);
/** the ones that send the outreach */
export const senders = (s = settings()) => s.mailboxes.filter(m => m.pass && m.outreach);
export const mailboxReady = (s = settings()) => senders(s).length > 0;
export const mailboxFor = (address, s = settings()) => s.mailboxes.find(m => m.address === String(address || '').toLowerCase());

/** for the admin page; `extra(m, s)` adds figures per mailbox */
export function publicSettings(extra = () => ({})) {
  const s = settings();
  return {
    mailboxes: s.mailboxes.map(m => ({
      address: m.address, connected: Boolean(m.pass), outreach: Boolean(m.outreach),
      inbox: m.inbox || null, error: m.error || '', ...extra(m, s),
    })),
    servers: s.servers, sending: s.sending, sender: s.sender, address: s.address,
  };
}

const int = (v, lo, hi, d) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
const host = v => String(v || '').trim().toLowerCase().replace(/^[a-z]+:\/\//, '').replace(/\/.*$/, '');

/** adds a mailbox or changes one: { pass, outreach, disconnect, remove } */
export function saveMailbox(address, patch = {}) {
  const a = String(address || '').trim().toLowerCase();
  if (!EMAIL.test(a)) throw new Error('Type the whole email address, e.g. sales@tecbro.co.');
  const s = rawSettings();
  let m = s.mailboxes.find(x => x.address === a);
  if (!m) {
    if (s.mailboxes.length >= 20) throw new Error('That is enough mailboxes.');
    m = { address: a, pass: '', outreach: false };
    s.mailboxes.push(m);
  }
  if (patch.pass) { m.pass = String(patch.pass); delete m.error; }
  if (patch.disconnect) { m.pass = ''; m.outreach = false; }
  if (patch.outreach !== undefined) m.outreach = Boolean(patch.outreach);
  if (patch.remove) s.mailboxes = s.mailboxes.filter(x => x.address !== a);
  if (s.sending.on && !s.mailboxes.some(x => x.pass && x.outreach)) s.sending.on = false;   // nothing left to send from
  writeJson(SETTINGS_FILE, s);
}

/** what mail.js keeps per mailbox (where its inbox was read to, its first send day, a login error) */
export function saveMailboxState(address, patch) {
  const s = rawSettings();
  const m = s.mailboxes.find(x => x.address === address);
  if (!m) return;
  Object.assign(m, patch);
  if (s.sending.on && !s.mailboxes.some(x => x.pass && x.outreach)) s.sending.on = false;
  writeJson(SETTINGS_FILE, s);
}

export function saveSettings(body = {}) {
  const s = rawSettings();
  if (body.servers) {
    const v = { ...s.servers, ...body.servers };
    s.servers = {
      smtpHost: host(v.smtpHost) || HOSTINGER.smtpHost, smtpPort: int(v.smtpPort, 1, 65535, 465),
      imapHost: host(v.imapHost) || HOSTINGER.imapHost, imapPort: int(v.imapPort, 1, 65535, 993),
    };
  }
  if (body.sending) {
    const g = { ...s.sending, ...body.sending };
    const days = Array.isArray(g.days) ? [...new Set(g.days.map(Number).filter(d => d >= 0 && d <= 6))].sort() : s.sending.days;
    if (!days.length) throw new Error('Pick at least one day to send on.');
    const startHour = int(g.startHour, 0, 23, 8);
    const endHour = int(g.endHour, 1, 24, 17);
    if (endHour <= startHour) throw new Error('The sending hours end before they start.');
    const maxPerDay = int(g.maxPerDay, 1, 500, 40);
    s.sending = {
      on: Boolean(g.on), days, startHour, endHour,
      startPerDay: Math.min(maxPerDay, int(g.startPerDay, 1, 500, 15)), stepPerDay: int(g.stepPerDay, 0, 100, 5), maxPerDay,
      gapSeconds: int(g.gapSeconds, 30, 3600, 120),
      autoFollowups: Boolean(g.autoFollowups), useAi: Boolean(g.useAi), aiPerDay: int(g.aiPerDay, 0, 2000, 150),
    };
    if (s.sending.on && !s.mailboxes.some(x => x.pass && x.outreach)) {
      throw new Error('Connect a mailbox and tick "Sends outreach" before turning sending on.');
    }
  }
  if (body.sender) {
    s.sender = {
      name: String(body.sender.name ?? s.sender.name).trim().slice(0, 80),
      title: String(body.sender.title ?? s.sender.title).trim().slice(0, 80),
      phone: String(body.sender.phone ?? s.sender.phone).trim().slice(0, 40),
    };
  }
  if (body.address !== undefined) s.address = String(body.address).trim().slice(0, 200);
  writeJson(SETTINGS_FILE, s);
}

/** small bits of state kept between runs (the AI's daily count) */
export function saveState(patch) {
  const s = rawSettings();
  writeJson(SETTINGS_FILE, { ...s, ...patch });
}

/* ------------------------------------------------------------------- kit */

export function getKit() {
  const row = db.prepare("SELECT value FROM outreach_kv WHERE key = 'kit'").get();
  let saved = null;
  try { saved = row ? JSON.parse(row.value) : null; } catch { /* a broken row falls back to the defaults */ }
  return withDefaults(saved);
}

const str = (v, n) => String(v ?? '').slice(0, n);
export function saveKit(kit = {}) {
  const k = withDefaults(kit);
  const clean = {
    oneLiner: str(k.oneLiner, 400), elevator: str(k.elevator, 2000),
    valueProps: k.valueProps.map(v => str(v, 300)).filter(Boolean).slice(0, 15),
    pricing: k.pricing.slice(0, 8).map(t => ({
      min: int(t.min, 1, 100000, 10),
      discount: t.discount === '' || t.discount == null || !Number.isFinite(Number(t.discount)) ? null : Math.min(90, Math.max(0, Number(t.discount))),
    })).sort((a, b) => a.min - b.min),
    pricingNote: str(k.pricingNote, 400),
    industries: k.industries.slice(0, 40).map(i => ({
      key: String(i.key || i.label || '').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'general',
      label: str(i.label, 80) || 'Other', short: str(i.short, 60) || str(i.label, 60).toLowerCase(),
      opener: str(i.opener, 500), pain: str(i.pain, 600),
      products: (Array.isArray(i.products) ? i.products : []).map(p => str(p, 120)).filter(Boolean).slice(0, 6),
    })),
    sequence: k.sequence.slice(0, 8).map((e, n) => ({
      delayDays: n === 0 ? 0 : int(e.delayDays, 1, 90, 3),
      subject: str(e.subject, 200), body: str(e.body, 5000),
      design: DESIGN_KEYS.includes(e.design) ? e.design : 'plain',
    })),
    callScript: str(k.callScript, 8000), voicemail: str(k.voicemail, 2000), linkedin: str(k.linkedin, 2000),
    objections: k.objections.slice(0, 30).map(o => ({ q: str(o.q, 300), a: str(o.a, 1500) })).filter(o => o.q),
  };
  const keys = clean.industries.map(i => i.key);
  if (new Set(keys).size !== keys.length) throw new Error('Two trades have the same name. Give each its own.');
  if (!clean.sequence[0].subject.trim()) throw new Error('The first email needs a subject.');
  if (clean.sequence.some(e => !e.body.trim())) throw new Error('Every email in the sequence needs some text.');
  db.prepare("INSERT INTO outreach_kv (key, value) VALUES ('kit', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
    .run(JSON.stringify(clean));
  return getKit();
}

export function resetKit() {
  db.prepare("DELETE FROM outreach_kv WHERE key = 'kit'").run();
  return getKit();
}

export const defaultKit = () => withDefaults(DEFAULT_KIT);

/* ---------------------------------------------------------------- merging */

const site = () => (process.env.PUBLIC_WEB_URL || 'https://tecbro.co').replace(/\/$/, '');
/** the shop's address, where the emails' links and pictures point */
export const shopSite = site;
const firstName = contact => {
  const w = String(contact || '').trim().split(/\s+/)[0] || '';
  // "Mr", "Dr" and initials make a stiff greeting; "there" reads better
  if (!w || /^(mr|mrs|ms|miss|dr|sir|madam)\.?$/i.test(w) || w.length < 2) return 'there';
  return w[0].toUpperCase() + w.slice(1);
};

export function industryOf(kit, key) {
  return kit.industries.find(i => i.key === key) || kit.industries.find(i => i.key === 'general') || kit.industries[0];
}

function productLines(slugs) {
  const all = new Map(getProducts({}).map(p => [p.slug, p]));
  return slugs.map(s => all.get(s)).filter(Boolean).map(p => {
    const name = p.title || p.name;
    // names only: links in a first email from an unknown sender look like spam to mail filters
    return `• ${name}${p.rating ? ` (rated to ${p.rating})` : ''}`;
  }).join('\n');
}

export function pricingLines(kit) {
  const tiers = kit.pricing.filter(t => t.discount > 0);
  if (!tiers.length) return 'Volume pricing on request: tell us the quantity and we will quote it.';
  return tiers.map((t, i) => {
    const next = tiers[i + 1];
    const range = next ? `${t.min}–${next.min - 1} units` : `${t.min}+ units`;
    return `• ${range}: ${t.discount}% off`;
  }).join('\n');
}

function pricingShort(kit) {
  const tiers = kit.pricing.filter(t => t.discount > 0);
  if (!tiers.length) return '';
  const top = tiers.at(-1);
  return ` (up to ${top.discount}% off at ${top.min}+ units)`;
}

export function signature(s = settings()) {
  const lines = [s.sender.name, [s.sender.title, 'Tecbro'].filter(Boolean).join(', '), s.sender.phone, site().replace(/^https?:\/\//, '')];
  return lines.filter(Boolean).join('\n');
}

/** the values for a business's placeholders; `opener` may be given (the AI's) */
export function fieldsFor(lead, { kit = getKit(), s = settings(), opener } = {}) {
  const ind = industryOf(kit, lead.industry);
  return {
    first_name: firstName(lead.contact),
    company: lead.company,
    city: lead.city || 'your area',
    industry: ind.short || ind.label.toLowerCase(),
    opener: opener || ind.opener,
    pain: ind.pain,
    products: productLines(ind.products),
    crew: lead.crew_size ? `your crew of ${lead.crew_size}` : 'your crew',
    pricing: pricingLines(kit),
    pricing_short: pricingShort(kit),
    bulk_link: `${site()}/bulk-orders`,
    phone: s.sender.phone || (getContent('site') || {}).phone || '',
    signature: signature(s),
  };
}

/** fills {{placeholders}}; unknown ones are dropped rather than sent as braces */
export const fill = (text, fields) =>
  String(text || '').replace(/\{\{\s*([a-z_]+)\s*\}\}/gi, (_, k) => fields[k.toLowerCase()] ?? '')
    .replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();

/** what a sequence step says to a business, ready to read and edit */
export function draftFor(lead, step, opts = {}) {
  const kit = opts.kit || getKit();
  const t = kit.sequence[step - 1];
  if (!t) return null;
  const f = fieldsFor(lead, { kit, ...opts });
  return { subject: fill(t.subject, f), body: fill(t.body, f) };
}

/* ----------------------------------------------------------- unsubscribe */

export function unsubscribeToken(leadId, s = settings()) {
  const mac = createHmac('sha256', s.secret).update(`u:${leadId}`).digest('base64url').slice(0, 22);
  return `${leadId}.${mac}`;
}

export function leadForToken(token) {
  const [id, mac] = String(token || '').split('.');
  if (!/^\d+$/.test(id || '') || !mac) return null;
  const want = Buffer.from(unsubscribeToken(Number(id)).split('.')[1]);
  const got = Buffer.from(mac);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  return db.prepare('SELECT * FROM outreach_leads WHERE id = ?').get(Number(id)) || null;
}

export const unsubscribeUrl = leadId => `${site()}/api/outreach/unsubscribe/${unsubscribeToken(leadId)}`;

export function footer(lead, s = settings()) {
  return `--\nTecbro${s.address ? ` · ${s.address}` : ''}\nNot the right person, or rather not hear from us? Reply "stop", or unsubscribe: ${unsubscribeUrl(lead.id)}`;
}

/* ----------------------------------------------------------------- leads */

export const EMAIL = /^[^\s@<>(),;:"]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/i;

export function addEvent(leadId, kind, summary, body = '', ref = '') {
  db.prepare('INSERT INTO outreach_events (lead_id, kind, summary, body, ref) VALUES (?, ?, ?, ?, ?)')
    .run(leadId, kind, String(summary).slice(0, 300), String(body || '').slice(0, 20000), String(ref || '').slice(0, 300));
}

export const suppressed = email => !!email && !!db.prepare('SELECT 1 FROM outreach_suppress WHERE email = ?').get(email);
export function suppress(email, reason) {
  if (!email) return;
  db.prepare('INSERT INTO outreach_suppress (email, reason) VALUES (?, ?) ON CONFLICT(email) DO NOTHING').run(email, reason);
}

/** a business's fields from the admin's form or an imported row; { cols } or { errors } */
export function readLead(body = {}, kit = getKit()) {
  const errors = {};
  const company = str(body.company, 160).trim();
  if (!company) errors.company = 'The business needs a name.';
  const email = str(body.email, 200).trim().toLowerCase().replace(/^mailto:/, '');
  if (email && !EMAIL.test(email)) errors.email = 'That is not an email address.';
  let crew = body.crewSize ?? body.crew_size;
  crew = crew === '' || crew == null ? null : Math.round(Number(String(crew).replace(/[^\d.]/g, '')));
  if (crew !== null && !(crew > 0 && crew < 1e6)) crew = null;
  let website = str(body.website, 300).trim();
  if (website && !/^https?:\/\//i.test(website)) website = `https://${website}`;
  return {
    errors,
    cols: {
      company, email, website,
      contact: str(body.contact, 120).trim(), title: str(body.title, 120).trim(),
      phone: str(body.phone, 40).trim(),
      industry: matchIndustry(body.industry, kit),
      city: str(body.city, 80).trim(), state: str(body.state, 40).trim(),
      crew_size: crew, source: str(body.source, 80).trim(),
      tags: tagList(body.tags).join(', '), notes: str(body.notes, 5000),
    },
  };
}

export const tagList = v => [...new Set((Array.isArray(v) ? v : String(v || '').split(','))
  .map(t => String(t).trim().toLowerCase()).filter(Boolean))].slice(0, 20);

/** "Cold storage", "cold-storage", "Freezer warehouse" ... to a kit trade, else general */
export function matchIndustry(v, kit = getKit()) {
  const t = String(v || '').toLowerCase().trim();
  if (!t) return 'general';
  const exact = kit.industries.find(i => i.key === t || i.label.toLowerCase() === t || i.short.toLowerCase() === t);
  if (exact) return exact.key;
  /* the words businesses use for the default trades, most telling first: a
     "paving contractor" is a road crew before it is a contractor, a "cold
     storage warehouse" cold storage before it is a warehouse */
  const guess = [
    [/freez|cold.?stor|cold room|\bice\b|refrigerated (warehous|stor)/, 'cold-storage'],
    [/meat|food|poultry|seafood|fish|dairy proc|bakery|slaughter|packing/, 'food-processing'],
    [/\broads?\b|paving|asphalt|utilit|municipal|public works|lineman|linemen|telecom|\bdot\b|highway|traffic/, 'road-utilities'],
    [/\boil\b|\bgas\b|energy|pipeline|drilling|mining|\bsolar\b|\bwind\b|refiner/, 'oil-gas'],
    [/\bports?\b|marine|maritime|\brail|airport|aviation|airline|ground (crew|handling)|stevedor|dock work/, 'ports-airports'],
    [/snow|landscap|\blawn|\btree|plow|grounds ?keep/, 'snow-landscaping'],
    [/farm|dairy|agri|ranch|nursery|orchard|livestock/, 'agriculture'],
    [/truck|freight|transport|logist|warehous|distribut|3pl|shipping|courier|moving|delivery|fulfil/, 'logistics'],
    [/construct|contract|builder|roof|concrete|steel|excavat|plumb|electric|hvac|demolition|masonry|carpent|framing/, 'construction'],
  ].find(([re, key]) => re.test(t) && kit.industries.some(i => i.key === key));
  if (guess) return guess[1];
  // trades added in the kit: the one sharing the most words
  const words = t.split(/[^a-z0-9]+/).filter(w => w.length > 3 && !['and', 'services', 'service', 'company', 'other'].includes(w));
  let best = null, score = 0;
  for (const i of kit.industries) {
    const hay = `${i.key} ${i.label} ${i.short}`.toLowerCase();
    const n = words.filter(w => hay.includes(w) || hay.includes(w.replace(/s$/, ''))).length;
    if (n > score) { best = i.key; score = n; }
  }
  return best || 'general';
}

export function shapeLead(l) {
  return {
    id: l.id, company: l.company, contact: l.contact, title: l.title, email: l.email, phone: l.phone,
    website: l.website, industry: l.industry, city: l.city, state: l.state, crewSize: l.crew_size,
    source: l.source, tags: tagList(l.tags), notes: l.notes, status: l.status, mailOk: l.mail_ok,
    inSequence: !!l.in_sequence, step: l.step, nextAt: l.next_at, followUpOn: l.follow_up_on,
    wonValue: l.won_value, lastContactAt: l.last_contact_at, repliedAt: l.replied_at, mailbox: l.mailbox || '',
    createdAt: l.created_at, updatedAt: l.updated_at,
  };
}

export const getLead = id => db.prepare('SELECT * FROM outreach_leads WHERE id = ?').get(Number(id));

export function createLead(body) {
  const { errors, cols } = readLead(body);
  if (Object.keys(errors).length) return { errors };
  if (cols.email && db.prepare('SELECT 1 FROM outreach_leads WHERE email = ?').get(cols.email)) {
    return { errors: { email: 'A business with this email address is already in the list.' } };
  }
  const status = suppressed(cols.email) ? 'unsubscribed' : 'new';
  const r = db.prepare(`INSERT INTO outreach_leads (company, contact, title, email, phone, website, industry, city, state,
      crew_size, source, tags, notes, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .run(cols.company, cols.contact, cols.title, cols.email, cols.phone, cols.website, cols.industry, cols.city, cols.state,
      cols.crew_size, cols.source || 'added by hand', cols.tags, cols.notes, status);
  const id = Number(r.lastInsertRowid);
  addEvent(id, 'import', 'Added to the list');
  return { lead: getLead(id) };
}

const EDITABLE = ['company', 'contact', 'title', 'email', 'phone', 'website', 'industry', 'city', 'state', 'crew_size', 'source', 'tags', 'notes'];

export function updateLead(id, body = {}) {
  const lead = getLead(id);
  if (!lead) return { missing: true };
  const sets = {};
  if (EDITABLE.some(k => body[k] !== undefined || (k === 'crew_size' && body.crewSize !== undefined))) {
    const { errors, cols } = readLead({ ...shapeLead(lead), ...body });
    if (Object.keys(errors).length) return { errors };
    if (cols.email && cols.email !== lead.email &&
        db.prepare('SELECT 1 FROM outreach_leads WHERE email = ? AND id != ?').get(cols.email, lead.id)) {
      return { errors: { email: 'Another business in the list has this email address.' } };
    }
    Object.assign(sets, cols);
    if (cols.email !== lead.email) sets.mail_ok = '';
  }
  if (body.followUpOn !== undefined) {
    const d = String(body.followUpOn || '');
    if (d && !/^\d{4}-\d{2}-\d{2}$/.test(d)) return { errors: { followUpOn: 'Pick a date.' } };
    sets.follow_up_on = d;
  }
  if (body.wonValue !== undefined) sets.won_value = body.wonValue === '' || body.wonValue == null ? null : Math.max(0, Number(body.wonValue) || 0);
  if (Object.keys(sets).length) {
    sets.updated_at = now();
    const keys = Object.keys(sets);
    db.prepare(`UPDATE outreach_leads SET ${keys.map(k => `${k} = ?`).join(', ')} WHERE id = ?`).run(...keys.map(k => sets[k]), lead.id);
  }
  if (body.status !== undefined && body.status !== lead.status) {
    const r = setStatus(lead.id, body.status, 'by you');
    if (r.error) return { errors: { status: r.error } };
  }
  return { lead: getLead(lead.id) };
}

/** moves a business on; anything past "contacted" stops its automatic emails */
export function setStatus(id, status, why = '') {
  const lead = getLead(id);
  if (!lead) return { error: 'No such business' };
  if (!STATUS_KEYS.has(status)) return { error: 'Unknown status' };
  if (lead.status === status) return { lead };
  db.prepare('UPDATE outreach_leads SET status = ?, updated_at = ? WHERE id = ?').run(status, now(), id);
  const label = Object.fromEntries(STATUSES)[status];
  addEvent(id, 'status', `Status: ${label}${why ? ` (${why})` : ''}`);
  if (!SEQUENCE_OK.has(status)) stopSequence(id, `status is now ${label.toLowerCase()}`);
  if (STOPPED.has(status)) suppress(lead.email, status);
  if (status === 'unsubscribed' || status === 'bounced') db.prepare('UPDATE outreach_leads SET in_sequence = 0, next_at = NULL WHERE id = ?').run(id);
  return { lead: getLead(id) };
}

export function stopSequence(id, why) {
  const lead = getLead(id);
  if (!lead) return;
  const n = db.prepare("UPDATE outreach_emails SET status = 'cancelled', error = ? WHERE lead_id = ? AND status IN ('draft', 'queued')")
    .run(`Stopped: ${why}`, id).changes;
  if (lead.in_sequence || n) {
    db.prepare('UPDATE outreach_leads SET in_sequence = 0, next_at = NULL, updated_at = ? WHERE id = ?').run(now(), id);
    addEvent(id, 'status', `Automatic emails stopped: ${why}`);
  }
}

export function deleteLeads(ids) {
  const del = db.prepare('DELETE FROM outreach_leads WHERE id = ?');
  let n = 0;
  db.exec('BEGIN');
  try { for (const id of ids) n += del.run(Number(id)).changes; db.exec('COMMIT'); }
  catch (err) { db.exec('ROLLBACK'); throw err; }
  return n;
}

/**
 * Many rows at once, from a spreadsheet. A row whose email address (or, with
 * none, whose name and city) is already in the list is a duplicate: skipped,
 * or with `update`, its empty fields filled from the row.
 */
export function importLeads(rows, { update = false, source = '' } = {}) {
  const kit = getKit();
  const out = { added: 0, updated: 0, duplicates: 0, invalid: [], suppressed: 0 };
  const byEmail = db.prepare('SELECT * FROM outreach_leads WHERE email = ?');
  const byName = db.prepare("SELECT * FROM outreach_leads WHERE lower(company) = lower(?) AND lower(city) = lower(?) AND email = ''");
  const insert = db.prepare(`INSERT INTO outreach_leads (company, contact, title, email, phone, website, industry, city, state,
      crew_size, source, tags, notes, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  const seen = new Set();
  db.exec('BEGIN');
  try {
    rows.slice(0, 5000).forEach((row, i) => {
      const { errors, cols } = readLead({ ...row, source: row.source || source }, kit);
      if (Object.keys(errors).length) { out.invalid.push({ row: i + 1, company: cols.company, error: Object.values(errors)[0] }); return; }
      const key = cols.email || `${cols.company.toLowerCase()}|${cols.city.toLowerCase()}`;
      if (seen.has(key)) { out.duplicates++; return; }
      seen.add(key);
      const old = cols.email ? byEmail.get(cols.email) : byName.get(cols.company, cols.city);
      if (old) {
        if (!update) { out.duplicates++; return; }
        const fill = {};
        for (const k of EDITABLE) {
          if (k === 'tags') { const t = tagList([...tagList(old.tags), ...tagList(cols.tags)]).join(', '); if (t !== old.tags) fill.tags = t; continue; }
          if (k === 'industry') { if (old.industry === 'general' && cols.industry !== 'general') fill.industry = cols.industry; continue; }
          if ((old[k] === '' || old[k] == null) && cols[k] !== '' && cols[k] != null) fill[k] = cols[k];
        }
        if (Object.keys(fill).length) {
          const keys = Object.keys(fill);
          db.prepare(`UPDATE outreach_leads SET ${keys.map(k => `${k} = ?`).join(', ')}, updated_at = ? WHERE id = ?`)
            .run(...keys.map(k => fill[k]), now(), old.id);
          out.updated++;
        } else out.duplicates++;
        return;
      }
      const sup = suppressed(cols.email);
      if (sup) out.suppressed++;
      const r = insert.run(cols.company, cols.contact, cols.title, cols.email, cols.phone, cols.website, cols.industry,
        cols.city, cols.state, cols.crew_size, cols.source || 'import', cols.tags, cols.notes, sup ? 'unsubscribed' : 'new');
      addEvent(Number(r.lastInsertRowid), 'import', `Imported${cols.source ? ` (${cols.source})` : ''}`);
      out.added++;
    });
    db.exec('COMMIT');
  } catch (err) { db.exec('ROLLBACK'); throw err; }
  return out;
}

/* ------------------------------------------------------------- listing */

const SORTS = {
  recent: 'l.updated_at DESC, l.id DESC', company: 'l.company COLLATE NOCASE ASC',
  next: "CASE WHEN l.follow_up_on = '' THEN 1 ELSE 0 END, l.follow_up_on ASC", added: 'l.id DESC',
};

function whereFor(q = {}) {
  const where = [], args = [];
  if (q.status === 'followup') { where.push("l.follow_up_on != '' AND l.follow_up_on <= ?"); args.push(nyDay()); }
  else if (q.status === 'sequence') where.push('l.in_sequence = 1');
  else if (q.status && STATUS_KEYS.has(q.status)) { where.push('l.status = ?'); args.push(q.status); }
  if (q.industry) { where.push('l.industry = ?'); args.push(q.industry); }
  if (q.tag) { where.push("(',' || replace(l.tags, ' ', '') || ',') LIKE ?"); args.push(`%,${String(q.tag).toLowerCase().replace(/\s/g, '')},%`); }
  if (q.search) {
    const s = `%${String(q.search).trim()}%`;
    where.push('(l.company LIKE ? OR l.contact LIKE ? OR l.email LIKE ? OR l.city LIKE ? OR l.phone LIKE ?)');
    args.push(s, s, s, s, s);
  }
  return { w: where.length ? `WHERE ${where.join(' AND ')}` : '', args };
}

export function listLeads(q = {}) {
  const { w, args } = whereFor(q);
  const limit = int(q.limit, 1, 500, 100);
  const page = int(q.page, 1, 100000, 1);
  const total = db.prepare(`SELECT COUNT(*) n FROM outreach_leads l ${w}`).get(...args).n;
  const rows = db.prepare(`SELECT l.* FROM outreach_leads l ${w} ORDER BY ${SORTS[q.sort] || SORTS.recent} LIMIT ? OFFSET ?`)
    .all(...args, limit, (page - 1) * limit);
  return { items: rows.map(shapeLead), total, page, pages: Math.max(1, Math.ceil(total / limit)) };
}

/** every matching id, for "select all N" */
export function leadIds(q = {}) {
  const { w, args } = whereFor(q);
  return db.prepare(`SELECT l.id FROM outreach_leads l ${w}`).all(...args).map(r => r.id);
}

export function statusCounts() {
  const counts = Object.fromEntries(STATUSES.map(([k]) => [k, 0]));
  for (const r of db.prepare('SELECT status, COUNT(*) n FROM outreach_leads GROUP BY status').all()) counts[r.status] = r.n;
  counts.all = Object.values(counts).reduce((a, b) => a + b, 0);
  counts.sequence = db.prepare('SELECT COUNT(*) n FROM outreach_leads WHERE in_sequence = 1').get().n;
  counts.followup = db.prepare("SELECT COUNT(*) n FROM outreach_leads WHERE follow_up_on != '' AND follow_up_on <= ?").get(nyDay()).n;
  return counts;
}

export function allTags() {
  const tags = new Map();
  for (const r of db.prepare("SELECT tags FROM outreach_leads WHERE tags != ''").all()) {
    for (const t of tagList(r.tags)) tags.set(t, (tags.get(t) || 0) + 1);
  }
  return [...tags].sort((a, b) => b[1] - a[1]).map(([tag, n]) => ({ tag, n }));
}

/** a business's page: the row, its history, its emails, and what it has done on the shop */
export function leadDetail(id) {
  const l = getLead(id);
  if (!l) return null;
  const events = db.prepare('SELECT id, kind, summary, body, at FROM outreach_events WHERE lead_id = ? ORDER BY at DESC, id DESC LIMIT 300').all(l.id);
  const kit = getKit();
  /* the design each email went out in: a one-off keeps its own, a sequence email the kit's */
  const emails = db.prepare(`SELECT id, step, subject, body, status, ai, ai_note, error, created_at, approved_at, sent_at, mailbox, design
                             FROM outreach_emails WHERE lead_id = ? ORDER BY id DESC`).all(l.id)
    .map(e => ({ ...e, design: (e.design || (e.step > 0 ? kit.sequence[e.step - 1]?.design : '') || '').replace(/^plain$/, '') }));
  let orders = [], enquiries = [];
  if (l.email) {
    orders = db.prepare(`SELECT reference, total, status, created_at FROM orders WHERE lower(email) = ? ORDER BY created_at DESC LIMIT 50`).all(l.email.toLowerCase());
    enquiries = db.prepare(`SELECT id, subject, body, created_at FROM messages WHERE lower(email) = ? ORDER BY created_at DESC LIMIT 50`).all(l.email.toLowerCase());
  }
  return { lead: shapeLead(l), events, emails, orders, enquiries, unsubscribeUrl: unsubscribeUrl(l.id) };
}

export function toCsv() {
  const cols = ['company', 'contact', 'title', 'email', 'phone', 'website', 'industry', 'city', 'state', 'crew_size', 'status', 'tags', 'source', 'follow_up_on', 'won_value', 'last_contact_at', 'replied_at', 'notes'];
  const esc = v => { const s = v == null ? '' : String(v); return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const rows = db.prepare('SELECT * FROM outreach_leads ORDER BY company COLLATE NOCASE').all();
  return [cols.join(','), ...rows.map(r => cols.map(c => esc(r[c])).join(','))].join('\r\n');
}
