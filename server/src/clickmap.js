/**
 * Our own click heatmap (Dec 2026). Microsoft Clarity keeps its heatmap
 * pictures on its own site -- there is no API for them, and its dashboard
 * refuses to open inside another page -- so the storefront also sends each
 * click here (web/components/ClickMap.jsx) and the admin's Analytics page
 * draws them over the live page, as a computer, tablet or phone sees it
 * (web/components/admin/ClickHeatmap.jsx).
 *
 * A click is stored as: the page, the screen width (so phone, tablet or
 * computer), the element clicked (a CSS path from the nearest id, so the dot
 * lands on the same button whatever the screen size), where inside that
 * element, and a short label for buttons and links. No cookie, no visitor ID,
 * no IP address and nothing typed is kept. Clicks older than 180 days go.
 */
import { Router, text } from 'express';
import { db } from './db.js';
import { TZ, validDay, today, daysBetween } from './analytics.js';

db.exec(`
CREATE TABLE IF NOT EXISTS clicks (
  id         INTEGER PRIMARY KEY,
  path       TEXT NOT NULL,                 -- /product/xyz, /es/shop ...
  vw         INTEGER NOT NULL,              -- screen (viewport) width in CSS px
  selector   TEXT NOT NULL,                 -- the element clicked
  ox         REAL NOT NULL,                 -- where inside it, 0..1 across
  oy         REAL NOT NULL,                 -- and down
  label      TEXT NOT NULL DEFAULT '',      -- "Add to basket", for links and buttons
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_clicks_when ON clicks(created_at);
CREATE INDEX IF NOT EXISTS idx_clicks_page ON clicks(path, created_at);
`);

export const DEVICES = {
  mobile: [0, 767],
  tablet: [768, 1023],
  desktop: [1024, 100000],
};

/* ------------------------------------------------------------ collecting */
const PATH = /^\/[\w\-./%~]{0,200}$/;
const SELECTOR = /^[\w\-#>:().\s]{1,600}$/;
const clean = s => String(s || '').replace(/\S+@\S+/g, '').replace(/\d{5,}/g, '').replace(/\s+/g, ' ').trim().slice(0, 70);

/* at most 400 clicks from one address in ten minutes; enough for a real
   shopper, not enough for a script to bury the map */
const recent = new Map();
function allow(ip, n) {
  const now = Date.now();
  const r = recent.get(ip);
  if (!r || now - r.since > 600e3) { recent.set(ip, { since: now, n }); return true; }
  if (r.n + n > 400) return false;
  r.n += n;
  return true;
}
setInterval(() => { const cut = Date.now() - 600e3; for (const [k, v] of recent) if (v.since < cut) recent.delete(k); }, 600e3).unref();

let inserts = 0;
const insert = db.prepare('INSERT INTO clicks (path, vw, selector, ox, oy, label) VALUES (?, ?, ?, ?, ?, ?)');
const unit = v => (Number.isFinite(+v) ? Math.min(1, Math.max(0, +v)) : null);

export const clickPublicRouter = Router();
/* sent with navigator.sendBeacon, which posts plain text */
clickPublicRouter.post('/clicks', text({ type: () => true, limit: '64kb' }), (req, res) => {
  res.status(204).end();
  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch { return; } }
  if (!body || typeof body !== 'object') return;
  const path = String(body.path || '');
  const vw = Math.round(+body.vw);
  const list = Array.isArray(body.clicks) ? body.clicks.slice(0, 40) : [];
  if (!PATH.test(path) || /^\/(admin|api)\b/.test(path) || !(vw >= 240 && vw <= 5000) || !list.length) return;
  const ip = String(req.headers['x-real-ip'] || req.headers['x-forwarded-for'] || req.ip || '').split(',')[0].trim();
  if (!allow(ip, list.length)) return;
  try {
    for (const c of list) {
      const ox = unit(c?.ox), oy = unit(c?.oy), s = String(c?.s || '');
      if (ox == null || oy == null || !SELECTOR.test(s)) continue;
      insert.run(path, vw, s, ox, oy, clean(c.l));
    }
    if ((inserts += list.length) > 2000) {
      inserts = 0;
      db.prepare("DELETE FROM clicks WHERE created_at < datetime('now', '-180 days')").run();
    }
  } catch (err) { console.warn('clicks:', err.message); }
});

/* --------------------------------------------------------------- reading */
const ymd = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
/** midnight in New York on that day, as a stored UTC timestamp */
function startOf(day) {
  const base = Date.parse(`${day}T00:00:00Z`);
  for (const h of [4, 5, 3, 6]) {
    const t = base + h * 3600e3;
    if (ymd.format(t) === day && ymd.format(t - 1) !== day) return new Date(t).toISOString().slice(0, 19).replace('T', ' ');
  }
  return `${day} 05:00:00`;
}
const nextDay = d => new Date(Date.parse(`${d}T12:00:00Z`) + 86400e3).toISOString().slice(0, 10);

function range(q) {
  const to = validDay(q.to) ? q.to : today();
  const from = validDay(q.from) ? q.from : to;
  if (from > to || daysBetween(from, to) > 731) return null;
  return [startOf(from), startOf(nextDay(to))];
}

/** "/product/x" -> "Product: X title"; Spanish pages say so */
function pageName(path) {
  const es = /^\/es(\/|$)/.test(path);
  const p = es ? path.slice(3) || '/' : path;
  const [, a, b] = p.split('/');
  let name;
  if (!a) name = 'Home page';
  else if (a === 'product' && b) {
    /* a product's title is its line and name together (db.js shapeProduct);
       there is no title column -- asking for one failed the whole list as
       soon as a product page had been clicked */
    const row = db.prepare('SELECT line, name FROM products WHERE slug = ?').get(b);
    name = `Product: ${row ? [row.line, row.name].filter(Boolean).join(' ') : b}`;
  }
  else if (a === 'category' && b) name = `Category: ${db.prepare('SELECT name FROM categories WHERE slug = ?').get(b)?.name || b}`;
  else if (a === 'bundle' && b) name = `Bundle: ${b}`;
  else if (a === 'journal' && b) name = `Journal: ${db.prepare('SELECT title FROM articles WHERE slug = ?').get(b)?.title || b}`;
  else name = a[0].toUpperCase() + a.slice(1).replace(/-/g, ' ') + (b ? ` / ${b}` : '');
  return es ? `${name} (Spanish)` : name;
}

export const clickAdminRouter = Router();

/** the pages clicked in the dates, busiest first, with clicks per kind of screen */
clickAdminRouter.get('/clicks/pages', (req, res) => {
  const r = range(req.query);
  if (!r) return res.status(400).json({ error: 'Pick a valid date range.' });
  const rows = db.prepare(`
    SELECT path,
           SUM(vw < 768) mobile, SUM(vw >= 768 AND vw < 1024) tablet, SUM(vw >= 1024) desktop, COUNT(*) total
    FROM clicks WHERE created_at >= ? AND created_at < ? GROUP BY path ORDER BY total DESC LIMIT 80`).all(...r);
  const all = db.prepare('SELECT COUNT(*) n, MIN(created_at) first FROM clicks').get();
  res.json({ pages: rows.map(p => ({ ...p, name: pageName(p.path) })), everCollected: all.n, since: all.first });
});

/** one page's clicks on one kind of screen, grouped by element and spot */
clickAdminRouter.get('/clicks', (req, res) => {
  const r = range(req.query);
  const path = String(req.query.path || '');
  const device = DEVICES[req.query.device] ? req.query.device : 'desktop';
  if (!r || !PATH.test(path)) return res.status(400).json({ error: 'Pick a page and dates.' });
  const [lo, hi] = DEVICES[device];
  const where = 'path = ? AND vw BETWEEN ? AND ? AND created_at >= ? AND created_at < ?';
  const args = [path, lo, hi, ...r];
  const spots = db.prepare(`
    SELECT selector s, ROUND(ox, 2) ox, ROUND(oy, 2) oy, COUNT(*) n
    FROM clicks WHERE ${where} GROUP BY s, ROUND(ox, 2), ROUND(oy, 2) ORDER BY n DESC LIMIT 15000`).all(...args);
  const elements = db.prepare(`
    SELECT selector s, MAX(label) label, COUNT(*) n
    FROM clicks WHERE ${where} GROUP BY s ORDER BY n DESC LIMIT 400`).all(...args);
  const total = db.prepare(`SELECT COUNT(*) n FROM clicks WHERE ${where}`).get(...args).n;
  const width = db.prepare(`SELECT vw, COUNT(*) n FROM clicks WHERE ${where} GROUP BY vw ORDER BY n DESC LIMIT 1`).get(...args)?.vw || null;
  res.json({ path, device, name: pageName(path), total, width, spots, elements });
});

