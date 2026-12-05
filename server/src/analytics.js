/**
 * Analytics: the Google Analytics tag on the storefront, and the figures the
 * admin's Analytics page shows.
 *
 * Two sources, each used for what it is good at:
 *   - sales, orders, products and customers come from this store's own orders
 *     table, so they are exact (Google misses buyers who block its script);
 *   - visitors -- sessions, sources, devices, countries, landing pages and the
 *     funnel from visit to purchase -- come from Google Analytics 4 through its
 *     free Data API, read with a service account the owner adds as a Viewer.
 *
 * Settings live in server/data (never in git, never overwritten by a deploy):
 * analytics.json holds the tag's measurement ID and the property ID, and
 * ga-key.json the service account key, readable by the site's user only. The
 * key's private part is never sent back to the browser.
 *
 * Days are counted in New York time, where the store is; the GA4 property is
 * expected to report in the same zone (the setup steps say so).
 */
import { existsSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { createSign } from 'node:crypto';
import { resolve } from 'node:path';
import { db, DATA_DIR } from './db.js';

export const TZ = 'America/New_York';
const SETTINGS_FILE = resolve(DATA_DIR, 'analytics.json');
const KEY_FILE = resolve(DATA_DIR, 'ga-key.json');
// both overridable so the client can be tested against a stand-in
const DATA_API = process.env.GA_DATA_API || 'https://analyticsdata.googleapis.com/v1beta';
const TOKEN_URL = process.env.GA_TOKEN_URL || 'https://oauth2.googleapis.com/token';
const SCOPE = 'https://www.googleapis.com/auth/analytics.readonly';
const CACHE_MS = 10 * 60e3;       // Google's figures lag by hours anyway; this keeps within the free quota
const LIVE_MS = 60e3;

const MEASUREMENT_ID = /^G-[A-Z0-9]{4,16}$/;
const PROPERTY_ID = /^\d{6,14}$/;

/* --------------------------------------------------------------- settings */

const readJson = (file, fallback) => {
  try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return fallback; }
};

function readKey() {
  const key = readJson(KEY_FILE, null);
  return key && key.client_email && key.private_key ? key : null;
}

/** What the admin may see: the IDs, and which service account is connected. */
export function analyticsSettings() {
  const s = readJson(SETTINGS_FILE, {});
  const key = readKey();
  return {
    measurementId: s.measurementId || '',
    propertyId: s.propertyId || '',
    keyEmail: key?.client_email || '',
    reporting: Boolean(s.propertyId && key),
  };
}

/** The storefront only ever learns the measurement ID, which is public anyway. */
export const tagId = () => readJson(SETTINGS_FILE, {}).measurementId || null;

/**
 * Saves what the admin sent. Blank IDs switch that part off; `key` is the text
 * of the JSON file Google gives for a service account; `removeKey` forgets it.
 * Throws an Error with a message fit to show when something is malformed.
 */
export function saveAnalyticsSettings({ measurementId, propertyId, key, removeKey } = {}) {
  const s = readJson(SETTINGS_FILE, {});
  if (measurementId !== undefined) {
    const id = String(measurementId).trim().toUpperCase();
    if (id && !MEASUREMENT_ID.test(id)) throw new Error('The measurement ID looks like G-XXXXXXXXXX.');
    s.measurementId = id;
  }
  if (propertyId !== undefined) {
    const id = String(propertyId).trim().replace(/^properties\//, '');
    if (id && !PROPERTY_ID.test(id)) throw new Error('The property ID is a number, like 412345678.');
    s.propertyId = id;
  }
  if (removeKey) { try { unlinkSync(KEY_FILE); } catch { /* none */ } }
  if (key) {
    let parsed;
    try { parsed = JSON.parse(key); } catch { throw new Error('That is not the JSON key file Google gave you.'); }
    if (parsed.type !== 'service_account' || !parsed.client_email || !parsed.private_key) {
      throw new Error('That file is not a service account key. Download a JSON key for the service account.');
    }
    writeFileSync(KEY_FILE, JSON.stringify(parsed), { mode: 0o600 });
  }
  writeFileSync(SETTINGS_FILE, JSON.stringify(s, null, 2), { mode: 0o600 });
  cache.clear();
  token = null;
  return analyticsSettings();
}

/* ------------------------------------------------------- Google's Data API */

let token = null;   // { value, until }

const b64url = v => Buffer.from(typeof v === 'string' ? v : JSON.stringify(v)).toString('base64url');

/** A short-lived access token for the service account (a signed JWT, traded in). */
async function accessToken() {
  if (token && token.until > Date.now()) return token.value;
  const key = readKey();
  if (!key) throw new Error('No service account key is connected.');
  const now = Math.floor(Date.now() / 1000);
  const unsigned = `${b64url({ alg: 'RS256', typ: 'JWT' })}.${b64url({ iss: key.client_email, scope: SCOPE, aud: TOKEN_URL, iat: now, exp: now + 3600 })}`;
  let signature;
  try { signature = createSign('RSA-SHA256').update(unsigned).sign(key.private_key, 'base64url'); }
  catch { throw new Error('The service account key could not be read. Download a fresh JSON key.'); }
  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${unsigned}.${signature}` }),
    signal: AbortSignal.timeout(15000),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || !body.access_token) {
    throw new Error(`Google refused the service account key (${body.error_description || body.error || res.status}). It may have been deleted -- download a new one.`);
  }
  token = { value: body.access_token, until: Date.now() + (Number(body.expires_in) || 3600) * 1000 - 60e3 };
  return token.value;
}

async function callGoogle(method, body) {
  const { propertyId } = analyticsSettings();
  const res = await fetch(`${DATA_API}/properties/${propertyId}:${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await accessToken()}` },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(20000),
  });
  const data = await res.json().catch(() => ({}));
  if (res.ok) return data;
  const msg = data.error?.message || `status ${res.status}`;
  if (res.status === 403) {
    throw new Error(`Google Analytics would not share this property with the service account. In Google Analytics, open Admin > Property access management and add ${analyticsSettings().keyEmail} as a Viewer. (${msg})`);
  }
  if (res.status === 404 || /property/i.test(msg) && res.status === 400) {
    throw new Error(`Google Analytics has no property ${propertyId} for this key. Check the property ID. (${msg})`);
  }
  throw new Error(`Google Analytics: ${msg}`);
}

/** A report's rows as plain objects: { [dimension]: value, [metric]: number }. */
function rowsOf(report) {
  const dims = (report.dimensionHeaders || []).map(h => h.name);
  const mets = (report.metricHeaders || []).map(h => h.name);
  return (report.rows || []).map(r => {
    const o = {};
    dims.forEach((d, i) => { o[d] = r.dimensionValues[i]?.value; });
    mets.forEach((m, i) => { o[m] = Number(r.metricValues[i]?.value) || 0; });
    return o;
  });
}

const FUNNEL = ['session_start', 'view_item', 'add_to_cart', 'begin_checkout', 'purchase'];

/** Visitor figures for a period and the one before it, from Google. */
async function trafficFor(cur, prev) {
  const ranges = [
    { startDate: cur.from, endDate: cur.to, name: 'current' },
    { startDate: prev.from, endDate: prev.to, name: 'previous' },
  ];
  const one = [{ startDate: cur.from, endDate: cur.to }];
  const top = (dimension, limit = 8) => ({
    dateRanges: one, dimensions: [{ name: dimension }], metrics: [{ name: 'sessions' }],
    orderBys: [{ metric: { metricName: 'sessions' }, desc: true }], limit,
  });
  const [a, b] = await Promise.all([
    callGoogle('batchRunReports', { requests: [
      { dateRanges: ranges, dimensions: [{ name: 'date' }],
        metrics: [{ name: 'sessions' }, { name: 'totalUsers' }, { name: 'newUsers' }, { name: 'engagedSessions' }, { name: 'screenPageViews' }],
        limit: 1000 },
      top('sessionDefaultChannelGroup'),
      top('deviceCategory', 5),
      top('country'),
      top('landingPage'),
    ] }),
    callGoogle('batchRunReports', { requests: [
      { dateRanges: ranges, dimensions: [{ name: 'eventName' }], metrics: [{ name: 'sessions' }],
        dimensionFilter: { filter: { fieldName: 'eventName', inListFilter: { values: FUNNEL } } } },
      top('sessionSource'),
      // the totals again without the date split: users are not additive over days
      { dateRanges: ranges, metrics: [{ name: 'sessions' }, { name: 'totalUsers' }, { name: 'newUsers' }, { name: 'engagedSessions' }, { name: 'screenPageViews' }] },
    ] }),
  ]);
  const [daily, channels, devices, countries, landing] = a.reports.map(rowsOf);
  const [funnel, sources, totals] = b.reports.map(rowsOf);

  const total = name => {
    const r = totals.find(x => x.dateRange === name) || {};
    return { sessions: r.sessions || 0, users: r.totalUsers || 0, newUsers: r.newUsers || 0, engaged: r.engagedSessions || 0, pageViews: r.screenPageViews || 0 };
  };
  const series = name => {
    const byDay = new Map(daily.filter(r => r.dateRange === name).map(r => [`${r.date.slice(0, 4)}-${r.date.slice(4, 6)}-${r.date.slice(6, 8)}`, r.sessions]));
    return byDay;
  };
  const steps = name => Object.fromEntries(FUNNEL.map(e => [e, (funnel.find(r => r.eventName === e && r.dateRange === name) || {}).sessions || 0]));
  const list = (rows, dim) => rows.map(r => ({ label: r[dim] || '(not set)', sessions: r.sessions }));

  return {
    current: total('current'), previous: total('previous'),
    dailyCurrent: series('current'), dailyPrevious: series('previous'),
    funnel: { current: steps('current'), previous: steps('previous') },
    channels: list(channels, 'sessionDefaultChannelGroup'),
    devices: list(devices, 'deviceCategory'),
    countries: list(countries, 'country'),
    landingPages: list(landing, 'landingPage'),
    sources: list(sources, 'sessionSource'),
  };
}

/** Visitors on the site right now (the last 30 minutes, as Google counts it). */
let live = null;
export async function liveVisitors() {
  if (!analyticsSettings().reporting) return null;
  if (live && live.at > Date.now() - LIVE_MS) return live.value;
  const data = await callGoogle('runRealtimeReport', { metrics: [{ name: 'activeUsers' }] });
  const value = Number(data.rows?.[0]?.metricValues?.[0]?.value) || 0;
  live = { at: Date.now(), value };
  return value;
}

/** Proves the key and property work: the cheapest report there is. */
export async function testConnection() {
  await callGoogle('runReport', { dateRanges: [{ startDate: '7daysAgo', endDate: 'today' }], metrics: [{ name: 'sessions' }] });
  return true;
}

/* ------------------------------------------------------------------ dates */

const ymd = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
/** A stored UTC timestamp ('YYYY-MM-DD HH:MM:SS') as its New York calendar day. */
const storeDay = utc => ymd.format(new Date(`${String(utc).replace(' ', 'T')}Z`));
export const today = () => ymd.format(new Date());

const DAY = 86400e3;
const asDate = s => new Date(`${s}T12:00:00Z`);   // noon, so adding days never trips over a clock change
const iso = d => d.toISOString().slice(0, 10);
const addDays = (s, n) => iso(new Date(asDate(s).getTime() + n * DAY));
export const daysBetween = (a, b) => Math.round((asDate(b) - asDate(a)) / DAY) + 1;
export const validDay = s => /^\d{4}-\d{2}-\d{2}$/.test(s || '') && iso(asDate(s)) === s;

/** The period asked for, and the one of the same length right before it. */
export function periods(from, to) {
  const len = daysBetween(from, to);
  return { cur: { from, to, days: len }, prev: { from: addDays(from, -len), to: addDays(from, -1), days: len } };
}
const eachDay = ({ from, days }) => Array.from({ length: days }, (_, i) => addDays(from, i));

/* ------------------------------------------------------------ store sales */

const COUNTRY = { US: 'United States', USA: 'United States', CA: 'Canada', GB: 'United Kingdom', UK: 'United Kingdom', AU: 'Australia' };
const countryName = c => COUNTRY[String(c || '').trim().toUpperCase()] || String(c || '').trim() || 'Unknown';

/* US states by name and by code, so "NY", "ny" and "New York" are one state on the map */
const STATES = {
  AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California', CO: 'Colorado', CT: 'Connecticut', DE: 'Delaware',
  DC: 'District of Columbia', FL: 'Florida', GA: 'Georgia', HI: 'Hawaii', ID: 'Idaho', IL: 'Illinois', IN: 'Indiana', IA: 'Iowa',
  KS: 'Kansas', KY: 'Kentucky', LA: 'Louisiana', ME: 'Maine', MD: 'Maryland', MA: 'Massachusetts', MI: 'Michigan', MN: 'Minnesota',
  MS: 'Mississippi', MO: 'Missouri', MT: 'Montana', NE: 'Nebraska', NV: 'Nevada', NH: 'New Hampshire', NJ: 'New Jersey',
  NM: 'New Mexico', NY: 'New York', NC: 'North Carolina', ND: 'North Dakota', OH: 'Ohio', OK: 'Oklahoma', OR: 'Oregon',
  PA: 'Pennsylvania', RI: 'Rhode Island', SC: 'South Carolina', SD: 'South Dakota', TN: 'Tennessee', TX: 'Texas', UT: 'Utah',
  VT: 'Vermont', VA: 'Virginia', WA: 'Washington', WV: 'West Virginia', WI: 'Wisconsin', WY: 'Wyoming',
};
const STATE_BY_NAME = new Map(Object.entries(STATES).map(([c, n]) => [n.toLowerCase(), c]));
const stateCode = r => {
  const t = String(r || '').trim().replace(/\.$/, '');
  if (STATES[t.toUpperCase()]) return t.toUpperCase();
  return STATE_BY_NAME.get(t.toLowerCase()) || null;
};

/* weekday (0 Sunday) and hour of an order, in New York time */
const whenParts = new Intl.DateTimeFormat('en-US', { timeZone: TZ, weekday: 'short', hour: 'numeric', hourCycle: 'h23' });
const weekHour = utc => {
  const p = Object.fromEntries(whenParts.formatToParts(new Date(`${String(utc).replace(' ', 'T')}Z`)).map(x => [x.type, x.value]));
  return [['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(p.weekday), Number(p.hour) % 24];
};

function salesFor(cur, prev) {
  // a day either side, so every order whose New York day is in range is fetched
  const rows = db.prepare(`
    SELECT reference, email, items, subtotal, shipping + urgent_fee AS shipping, discount, total, status, region, country, created_at
    FROM orders WHERE created_at >= ? AND created_at < ?`).all(`${addDays(prev.from, -1)} 00:00:00`, `${addDays(cur.to, 2)} 00:00:00`);
  const firstOrder = new Map(db.prepare(`
    SELECT email, MIN(created_at) first FROM orders WHERE status != 'cancelled' GROUP BY lower(email)`).all()
    .map(r => [r.email.toLowerCase(), r.first]));
  const categories = new Map(db.prepare(`
    SELECT p.slug, COALESCE(c.name, 'Uncategorised') category FROM products p LEFT JOIN categories c ON c.id = p.category_id`).all()
    .map(r => [r.slug, r.category]));

  const inRange = (r, p) => { const d = storeDay(r.created_at); return d >= p.from && d <= p.to; };
  const summarise = p => {
    const all = rows.filter(r => inRange(r, p));
    const live = all.filter(r => r.status !== 'cancelled');
    const sum = k => live.reduce((n, r) => n + (Number(r[k]) || 0), 0);
    const emails = new Set(live.map(r => r.email.toLowerCase()));
    // returning: their first order with us came before this one
    const returning = [...emails].filter(e => {
      const first = firstOrder.get(e);
      return first && live.some(r => r.email.toLowerCase() === e && r.created_at > first);
    }).length;
    let units = 0;
    for (const r of live) for (const it of JSON.parse(r.items || '[]')) units += Number(it.quantity) || 0;
    const total = sum('total');
    return {
      orders: live.length, cancelled: all.length - live.length,
      totalSales: total, grossSales: sum('subtotal'), discounts: sum('discount'), shipping: sum('shipping'),
      aov: live.length ? total / live.length : 0, units,
      customers: emails.size, returningCustomers: returning,
      returningRate: emails.size ? returning / emails.size : 0,
      orders_: live,
    };
  };
  const a = summarise(cur), b = summarise(prev);

  const daily = (s, p) => {
    const m = new Map(eachDay(p).map(d => [d, { sales: 0, orders: 0 }]));
    for (const r of s.orders_) { const v = m.get(storeDay(r.created_at)); if (v) { v.sales += r.total; v.orders += 1; } }
    return m;
  };

  const products = new Map(), cats = new Map(), regions = new Map(), countries = new Map(), statuses = new Map(), states = new Map();
  const byHour = Array.from({ length: 7 }, () => Array(24).fill(0));   // orders, [weekday][hour]
  for (const r of a.orders_) {
    for (const it of JSON.parse(r.items || '[]')) {
      const p = products.get(it.productSlug) || { slug: it.productSlug, title: it.title, units: 0, sales: 0 };
      p.units += Number(it.quantity) || 0; p.sales += Number(it.lineTotal) || 0;
      products.set(it.productSlug, p);
      const c = categories.get(it.productSlug) || 'Uncategorised';
      cats.set(c, (cats.get(c) || 0) + (Number(it.lineTotal) || 0));
    }
    const code = stateCode(r.region);
    const region = code ? STATES[code] : (r.region || '').trim() || 'Not given';
    regions.set(region, (regions.get(region) || 0) + r.total);
    if (code) states.set(code, (states.get(code) || 0) + r.total);
    const [wd, hr] = weekHour(r.created_at);
    if (wd >= 0) byHour[wd][hr] += 1;
    const country = countryName(r.country);
    countries.set(country, (countries.get(country) || 0) + r.total);
    statuses.set(r.status, (statuses.get(r.status) || 0) + 1);
  }
  const ranked = (m, limit = 8) => [...m].map(([label, value]) => ({ label, value })).sort((x, y) => y.value - x.value).slice(0, limit);
  const strip = ({ orders_, ...rest }) => rest;

  return {
    current: strip(a), previous: strip(b),
    dailyCurrent: daily(a, cur), dailyPrevious: daily(b, prev),
    topProducts: [...products.values()].sort((x, y) => y.sales - x.sales).slice(0, 8),
    byCategory: ranked(cats), byRegion: ranked(regions), byCountry: ranked(countries),
    byStatus: ['pending', 'processing', 'shipped', 'completed'].map(s => ({ label: s, value: statuses.get(s) || 0 })),
    byState: [...states].map(([code, value]) => ({ code, name: STATES[code], value })).sort((x, y) => y.value - x.value),
    byHour,
  };
}

/* ----------------------------------------------------------------- report */

const cache = new Map();

/**
 * Everything the Analytics page shows for `from`..`to` (New York days,
 * inclusive), each figure with the same figure for the period before it.
 * Google's part is null when reporting is not connected, and carries an
 * `error` instead of figures when Google could not be read -- the sales
 * figures are shown either way.
 */
export async function analyticsReport(from, to) {
  const { cur, prev } = periods(from, to);
  const sales = salesFor(cur, prev);

  let traffic = null;
  if (analyticsSettings().reporting) {
    const key = `${from}|${to}`;
    const hit = cache.get(key);
    if (hit && hit.at > Date.now() - CACHE_MS) traffic = hit.value;
    else {
      try {
        traffic = await trafficFor(cur, prev);
        cache.set(key, { at: Date.now(), value: traffic });
      } catch (err) {
        traffic = { error: err.message };
      }
    }
  }

  const days = eachDay(cur), prevDays = eachDay(prev);
  const ok = traffic && !traffic.error;
  const series = days.map((d, i) => ({
    date: d, prevDate: prevDays[i],
    sales: sales.dailyCurrent.get(d).sales, prevSales: sales.dailyPrevious.get(prevDays[i]).sales,
    orders: sales.dailyCurrent.get(d).orders, prevOrders: sales.dailyPrevious.get(prevDays[i]).orders,
    sessions: ok ? traffic.dailyCurrent.get(d) || 0 : null,
    prevSessions: ok ? traffic.dailyPrevious.get(prevDays[i]) || 0 : null,
  }));

  const conversion = (orders, sessions) => (sessions ? orders / sessions : null);
  return {
    range: { from, to, days: cur.days, prevFrom: prev.from, prevTo: prev.to, timeZone: TZ },
    sales: {
      current: sales.current, previous: sales.previous,
      topProducts: sales.topProducts, byCategory: sales.byCategory,
      byRegion: sales.byRegion, byCountry: sales.byCountry, byStatus: sales.byStatus,
      byState: sales.byState, byHour: sales.byHour,
    },
    traffic: !traffic ? null : traffic.error ? { error: traffic.error } : {
      current: { ...traffic.current, conversion: conversion(sales.current.orders, traffic.current.sessions) },
      previous: { ...traffic.previous, conversion: conversion(sales.previous.orders, traffic.previous.sessions) },
      funnel: traffic.funnel, channels: traffic.channels, devices: traffic.devices,
      countries: traffic.countries, landingPages: traffic.landingPages, sources: traffic.sources,
    },
    series,
    generatedAt: new Date().toISOString(),
  };
}
