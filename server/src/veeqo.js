/**
 * Veeqo (Dec 2026): the free shipping software the shop buys its labels in
 * (USPS, UPS, FedEx, DHL). This is the connection's first part, the admin's
 * Admin › Veeqo shipping page:
 *
 *   - the API key, pasted by the owner, checked with Veeqo before it is kept,
 *     stored in data/veeqo.json (mode 600, never in git, never sent back to a
 *     browser -- only its last four characters);
 *   - which Veeqo store the website's orders go into (a "Direct" store: the
 *     only kind Veeqo takes orders from a custom website in) and which
 *     warehouse ships them, chosen from the account's own lists;
 *   - a check that Veeqo will not email customers itself (the site sends its
 *     own shipping emails; two would confuse them).
 *
 * Sending orders to Veeqo and bringing the tracking numbers back is the next
 * part; `syncReady()` says whether everything it needs is set.
 *
 * Veeqo's API: https://api.veeqo.com, the key in the x-api-key header,
 * 5 requests a second. VEEQO_API_BASE points it elsewhere for local tests.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { DATA_DIR } from './db.js';

const FILE = resolve(DATA_DIR, 'veeqo.json');
const API = () => (process.env.VEEQO_API_BASE || 'https://api.veeqo.com').replace(/\/$/, '');

/* ------------------------------------------------------------- settings */
function read() {
  try { return existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf8')) : {}; } catch { return {}; }
}
function write(s) { writeFileSync(FILE, JSON.stringify(s, null, 2), { mode: 0o600 }); }

/** the key, for the order connection (server only) */
export const veeqoKey = () => read().apiKey || '';

/** what the admin sees: never the key, only its end */
export function veeqoSettings() {
  const s = read();
  const store = (s.stores || []).find(x => x.id === s.channelId) || null;
  return {
    connected: !!s.apiKey,
    keyEnd: s.apiKey ? s.apiKey.slice(-4) : '',
    company: s.company || null,
    connectedAt: s.connectedAt || '',
    checkedAt: s.checkedAt || '',
    stores: s.stores || [],
    warehouses: s.warehouses || [],
    channelId: s.channelId || null,
    warehouseId: s.warehouseId || null,
    store,
    ready: syncReady(s),
  };
}

/** everything the order connection needs: a key, a Direct store, a warehouse */
export function syncReady(s = read()) {
  return !!(s.apiKey && s.channelId && s.warehouseId
    && (s.stores || []).some(x => x.id === s.channelId && x.direct)
    && (s.warehouses || []).some(w => w.id === s.warehouseId));
}

/* ------------------------------------------------------------ the API */
/** one call to Veeqo; throws a sentence the admin can act on */
export async function veeqo(method, path, body, key = veeqoKey()) {
  if (!key) throw new Error('Veeqo is not connected: paste the API key first.');
  let res;
  try {
    res = await fetch(API() + path, {
      method,
      headers: { 'x-api-key': key, accept: 'application/json', ...(body ? { 'content-type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(20000),
    });
  } catch {
    throw new Error('Could not reach Veeqo. Check the internet connection and try again in a minute.');
  }
  if (res.status === 401) throw new Error('Veeqo did not accept that API key. In Veeqo open Settings › Users › your name, copy the API key again (or click "Regenerate API key") and paste the whole key.');
  if (res.status === 403) throw new Error('Veeqo knows this key but did not allow it (403). API access may not be switched on for the account yet: ask Veeqo support to enable API access, then try again.');
  if (res.status === 429) throw new Error('Veeqo is busy (too many requests). Try again in a minute.');
  if (!res.ok) throw new Error(`Veeqo answered with an error (${res.status}). Try again in a few minutes.`);
  return res.status === 204 ? null : res.json();
}

/* a store and a warehouse as the admin needs them */
const shapeStore = c => ({
  id: c.id,
  name: c.name || `Store ${c.id}`,
  type: c.type_code || '',
  direct: c.type_code === 'direct',
  currency: c.currency_code || '',
  active: c.state ? c.state === 'active' : true,
  /* would Veeqo email this store's customers itself? */
  emailsCustomers: !!(c.send_notification_emails_to_customers || c.default_send_shipment_email),
});
const shapeWarehouse = w => ({
  id: w.id,
  name: w.name || `Warehouse ${w.id}`,
  place: [w.city, w.region, w.post_code].filter(Boolean).join(', '),
});

/** the account's stores and warehouses, fresh from Veeqo */
async function lists(key) {
  const [stores, warehouses] = await Promise.all([
    veeqo('GET', '/channels?page_size=100', null, key),
    veeqo('GET', '/warehouses?page_size=100', null, key),
  ]);
  return {
    stores: (Array.isArray(stores) ? stores : []).filter(c => !c.deleted_at).map(shapeStore),
    warehouses: (Array.isArray(warehouses) ? warehouses : []).filter(w => !w.deleted_at).map(shapeWarehouse),
  };
}

/** pick the obvious one when there is only one choice, keep a choice that still exists */
function choose(s) {
  const direct = s.stores.filter(x => x.direct && x.active);
  if (!s.stores.some(x => x.id === s.channelId && x.direct)) s.channelId = direct.length === 1 ? direct[0].id : null;
  if (!s.warehouses.some(w => w.id === s.warehouseId)) s.warehouseId = s.warehouses.length === 1 ? s.warehouses[0].id : null;
}

/** the pasted key without what tends to come with it: spaces and line breaks,
 *  quotes, a "x-api-key:" or "Bearer" label copied along from Veeqo's page */
export function cleanKey(raw) {
  return String(raw ?? '')
    .replace(/\s+/g, '')
    .replace(/^["'`]+|["'`]+$/g, '')
    .replace(/^(x-api-key:|apikey:|api-key:|bearer)/i, '')
    .replace(/^["'`]+|["'`]+$/g, '');
}

/** a refused key in the server log, for finding out why: its shape, never the key */
function note(why, key) {
  const odd = [...new Set(key.replace(/[A-Za-z0-9]/g, ''))].join('');
  console.warn(`[veeqo] key refused (${why}): ${key.length} characters, symbols "${odd}"`);
}

/**
 * The admin's save. { apiKey } connects: checked with Veeqo first, kept only
 * if Veeqo accepts it. { channelId, warehouseId } chooses. { refresh } reads
 * the stores and warehouses again (after one is made in Veeqo).
 */
export async function saveVeeqo(body = {}) {
  const s = read();
  if (body.apiKey !== undefined) {
    const key = cleanKey(body.apiKey);
    /* only the length is checked here: Veeqo's keys can hold "/", "+", "="
       and more (Dec 2026: a real key was refused by a letters-only check),
       so whether it is right is Veeqo's to say */
    if (key.length < 16 || key.length > 400 || !/^[\x21-\x7e]+$/.test(key)) {
      note('format', key);
      throw new Error(key.length < 16
        ? 'That key is too short. In Veeqo: Settings › Users › your name › API key, then copy the whole key.'
        : 'That key has characters a Veeqo key does not (letters from another language, or symbols). Copy it again straight from Veeqo.');
    }
    let found;
    try { found = await lists(key); }
    catch (err) { note(err.message.slice(0, 40), key); throw err; }
    /* the company name is only for the page: an error here does not stop the connection */
    const company = await veeqo('GET', '/current_company', null, key).catch(() => null);
    Object.assign(s, found);
    s.apiKey = key;
    s.company = { name: company?.name || company?.company_name || 'your Veeqo account', id: company?.id || null };
    s.connectedAt = new Date().toISOString();
    s.checkedAt = s.connectedAt;
    choose(s);
  } else if (body.refresh) {
    Object.assign(s, await lists(s.apiKey || ''));
    s.checkedAt = new Date().toISOString();
    choose(s);
  }
  if (body.channelId !== undefined) {
    const id = Number(body.channelId) || null;
    if (id && !(s.stores || []).some(x => x.id === id)) throw new Error('That store is not in this Veeqo account. Click "Check again".');
    if (id && !(s.stores || []).find(x => x.id === id).direct) throw new Error('Choose a "Direct" store: Veeqo only takes orders from a website in one of those.');
    s.channelId = id;
  }
  if (body.warehouseId !== undefined) {
    const id = Number(body.warehouseId) || null;
    if (id && !(s.warehouses || []).some(w => w.id === id)) throw new Error('That warehouse is not in this Veeqo account. Click "Check again".');
    s.warehouseId = id;
  }
  write(s);
  return veeqoSettings();
}

export function disconnectVeeqo() {
  write({});
  return veeqoSettings();
}
