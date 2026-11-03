/**
 * Microsoft Clarity: session recordings, heatmaps and frustration signals
 * (rage clicks, dead clicks, quick backs ...), free.
 *
 * The storefront loads Clarity's tag once a project ID is set in the admin
 * (components/Analytics.jsx). The admin's Analytics page shows Clarity's own
 * figures, read with the Data Export API and a token made in Clarity's
 * settings. That API is tight: 10 requests a project a day, and only the last
 * 1 to 3 days. So a refresh costs two requests (by page and by device -- the
 * totals are summed from the device rows), runs at most every 6 hours, and
 * what it fetched is kept on disk, along with today's count of requests, so a
 * restart neither loses the figures nor spends the allowance again.
 *
 * Settings (project ID, token) live in server/data/clarity.json, readable by
 * the site's user only and never sent back to the browser whole.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { DATA_DIR } from './db.js';

const SETTINGS_FILE = resolve(DATA_DIR, 'clarity.json');
const CACHE_FILE = resolve(DATA_DIR, 'clarity-cache.json');
const API = process.env.CLARITY_API || 'https://www.clarity.ms/export-data/api/v1/project-live-insights';
const DAYS = 3;                    // the most the API gives
const FRESH_MS = 6 * 3600e3;       // four refreshes a day at most: 8 of the 10 requests
const DAILY_LIMIT = 10;
const PER_REFRESH = 2;

const PROJECT_ID = /^[a-z0-9]{6,20}$/;

const readJson = (file, fallback) => {
  try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return fallback; }
};
const writeJson = (file, value) => writeFileSync(file, JSON.stringify(value), { mode: 0o600 });

/* --------------------------------------------------------------- settings */

export function claritySettings() {
  const s = readJson(SETTINGS_FILE, {});
  return {
    projectId: s.projectId || '',
    // enough to recognise which token it is, never enough to use it
    tokenHint: s.token ? `…${s.token.slice(-6)}` : '',
    reporting: Boolean(s.projectId && s.token),
  };
}

export const clarityTagId = () => readJson(SETTINGS_FILE, {}).projectId || null;

export function saveClaritySettings({ projectId, token, removeToken } = {}) {
  const s = readJson(SETTINGS_FILE, {});
  if (projectId !== undefined) {
    const id = String(projectId).trim().toLowerCase();
    if (id && !PROJECT_ID.test(id)) throw new Error('The Clarity project ID is a short code of letters and numbers, like k2m9x7ab3c.');
    if (id !== s.projectId) writeJson(CACHE_FILE, {});   // another project's figures do not carry over
    s.projectId = id;
  }
  if (removeToken) delete s.token;
  if (token) {
    const t = String(token).trim();
    if (t.length < 20 || /\s/.test(t)) throw new Error('That does not look like a Clarity API token. Copy the whole token from Settings › Data Export.');
    s.token = t;
    // the old token's figures go, but not today's count: Clarity counts requests per project
    const { callsDay, calls } = readJson(CACHE_FILE, {});
    writeJson(CACHE_FILE, { callsDay, calls });
  }
  writeJson(SETTINGS_FILE, s);
  return claritySettings();
}

/* ------------------------------------------------------------- the API */

const todayUtc = () => new Date().toISOString().slice(0, 10);

/** Requests already made today (UTC, as Clarity counts), from the cache file. */
function callsToday(cache) {
  return cache.callsDay === todayUtc() ? cache.calls || 0 : 0;
}

async function fetchInsights(token, dimension) {
  const url = `${API}?numOfDays=${DAYS}&dimension1=${encodeURIComponent(dimension)}`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(20000),
  });
  if (res.ok) return res.json();
  if (res.status === 401 || res.status === 403) throw new Error('Clarity did not accept the API token. Make a new one in Clarity: Settings › Data Export › Generate new API token, and paste it below.');
  if (res.status === 429) throw new Error('Clarity’s daily limit of 10 requests is used up. The figures below are the last ones fetched; they refresh tomorrow.');
  throw new Error(`Clarity answered with an error (${res.status}).`);
}

/* ------------------------------------------------------------- reading */

// a row's field by name, whatever its casing (Clarity is not consistent: URL / Url)
const field = (row, ...names) => {
  for (const name of names) {
    const key = Object.keys(row).find(k => k.toLowerCase() === name.toLowerCase());
    if (key !== undefined && row[key] !== null && row[key] !== '') return row[key];
  }
  return undefined;
};
const num = v => { const n = Number(v); return Number.isFinite(n) ? n : 0; };

const SIGNALS = [
  ['RageClickCount', 'Rage clicks', 'Clicking the same spot again and again, usually because nothing happened'],
  ['DeadClickCount', 'Dead clicks', 'Clicks on something that does nothing'],
  ['QuickbackClick', 'Quick backs', 'Opening a page and leaving it again at once'],
  ['ExcessiveScroll', 'Excessive scrolling', 'Scrolling up and down more than reading would need'],
  ['ErrorClickCount', 'Error clicks', 'Clicks followed by a script error'],
  ['ScriptErrorCount', 'Script errors', 'Something on the page broke in the visitor’s browser'],
];

/**
 * One API answer, grouped by the dimension's value (a device, a page):
 * { [value]: { sessions, bots, users, pagesPerSession, scroll, active, total,
 *              signals: { RageClickCount: { count, sessionsWith } ... } } }
 */
function byDimension(answer, dimension) {
  const out = {};
  const at = row => {
    const key = String(field(row, dimension, 'name') ?? 'Unknown');
    return (out[key] ||= { sessions: 0, bots: 0, users: 0, pagesPerSession: 0, scroll: null, active: null, total: null, signals: {} });
  };
  for (const metric of Array.isArray(answer) ? answer : []) {
    for (const row of metric.information || []) {
      const g = at(row);
      const sessions = num(field(row, 'sessionsCount', 'totalSessionCount'));
      switch (metric.metricName) {
        case 'Traffic':
          g.sessions = num(field(row, 'totalSessionCount', 'sessionsCount'));
          g.bots = num(field(row, 'totalBotSessionCount'));
          g.users = num(field(row, 'distinctUserCount', 'distantUserCount'));
          g.pagesPerSession = num(field(row, 'PagesPerSessionPercentage', 'pagesPerSession'));
          break;
        case 'ScrollDepth':
          g.scroll = num(field(row, 'averageScrollDepth'));
          if (!g.sessions) g.sessions = sessions;
          break;
        case 'EngagementTime':
          g.active = num(field(row, 'activeTime'));
          g.total = num(field(row, 'totalTime'));
          if (!g.sessions) g.sessions = sessions;
          break;
        default:
          if (SIGNALS.some(([id]) => id === metric.metricName)) {
            const pct = num(field(row, 'sessionsWithMetricPercentage'));
            g.signals[metric.metricName] = {
              count: num(field(row, 'subTotal')),
              sessionsWith: sessions ? Math.round((pct / 100) * sessions) : 0,
              sessions,
            };
            if (!g.sessions) g.sessions = sessions;
          }
      }
    }
  }
  return out;
}

/** The overall figures, summed from the per-device groups (averages weighted by sessions). */
function totalsOf(groups) {
  const list = Object.values(groups);
  const sessions = list.reduce((n, g) => n + g.sessions, 0);
  const weighted = key => {
    const w = list.filter(g => g[key] != null && g.sessions);
    const s = w.reduce((n, g) => n + g.sessions, 0);
    return s ? w.reduce((n, g) => n + g[key] * g.sessions, 0) / s : null;
  };
  const signals = SIGNALS.map(([id, label, help]) => {
    const rows = list.map(g => g.signals[id]).filter(Boolean);
    const count = rows.reduce((n, r) => n + r.count, 0);
    const withIt = rows.reduce((n, r) => n + r.sessionsWith, 0);
    return { id, label, help, count, sessions: withIt, share: sessions ? withIt / sessions : 0 };
  });
  return {
    sessions,
    bots: list.reduce((n, g) => n + g.bots, 0),
    users: list.reduce((n, g) => n + g.users, 0),
    pagesPerSession: weighted('pagesPerSession'),
    scrollDepth: weighted('scroll'),
    activeTime: weighted('active'),
    totalTime: weighted('total'),
    signals,
  };
}

function shape(byDevice, byUrl, fetchedAt) {
  const devices = Object.entries(byDevice).map(([label, g]) => ({ label, value: g.sessions }))
    .filter(d => d.value > 0).sort((a, b) => b.value - a.value);
  const pages = Object.entries(byUrl).map(([url, g]) => {
    const s = id => g.signals[id]?.count || 0;
    let path = url;
    try { const u = new URL(url); path = u.pathname + u.search; } catch { /* already a path */ }
    return {
      url: path, sessions: g.sessions, scrollDepth: g.scroll,
      rage: s('RageClickCount'), dead: s('DeadClickCount'), quickback: s('QuickbackClick'),
      excessive: s('ExcessiveScroll'), errors: s('ScriptErrorCount') + s('ErrorClickCount'),
    };
  }).filter(p => p.sessions > 0);
  const trouble = p => p.rage * 3 + p.dead * 2 + p.quickback + p.excessive + p.errors * 3;
  return {
    fetchedAt, days: DAYS,
    totals: totalsOf(byDevice),
    devices,
    pages: pages.sort((a, b) => trouble(b) - trouble(a) || b.sessions - a.sessions).slice(0, 12),
    popular: [...pages].sort((a, b) => b.sessions - a.sessions).slice(0, 8).map(p => ({ label: p.url, value: p.sessions })),
  };
}

/**
 * Clarity's figures for the last three days, from the cache when it is fresh
 * or the allowance is used; `force` refreshes early when the allowance allows.
 * Returns null when Clarity reporting is not set up.
 */
export async function clarityInsights({ force = false } = {}) {
  const s = readJson(SETTINGS_FILE, {});
  if (!s.projectId || !s.token) return null;
  const cache = readJson(CACHE_FILE, {});
  const used = callsToday(cache);
  const left = DAILY_LIMIT - used;
  const fresh = cache.data && cache.data.fetchedAt && Date.now() - Date.parse(cache.data.fetchedAt) < FRESH_MS;
  const meta = extra => ({ projectId: s.projectId, requestsLeftToday: DAILY_LIMIT - callsToday(readJson(CACHE_FILE, {})), ...extra });

  if ((fresh && !force) || left < PER_REFRESH) {
    return { ...(cache.data || {}), ...meta(left < PER_REFRESH && !fresh ? { notice: 'Clarity’s daily allowance of 10 requests is used up, so these are the last figures fetched.' } : {}) };
  }
  // the requests are counted before they are made: a failed one still counts at Clarity
  writeJson(CACHE_FILE, { ...cache, callsDay: todayUtc(), calls: used + PER_REFRESH });
  try {
    const [device, url] = await Promise.all([fetchInsights(s.token, 'Device'), fetchInsights(s.token, 'URL')]);
    const data = shape(byDimension(device, 'Device'), byDimension(url, 'URL'), new Date().toISOString());
    writeJson(CACHE_FILE, { ...readJson(CACHE_FILE, {}), data });
    return { ...data, ...meta() };
  } catch (err) {
    return { ...(cache.data || {}), ...meta({ error: err.message }) };
  }
}
