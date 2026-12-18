/**
 * The shop's own words in Spanish: product names and descriptions, the
 * categories, the journal, every page's content blocks.
 *
 * Translations are keyed by the English text itself, not by where it sits.
 * A Spanish page's data is the English data with every string that has a
 * translation swapped for it. So:
 *   - editing the English (in the admin) leaves that one string in English
 *     until it is translated again -- nothing breaks, nothing goes stale
 *     silently: the admin's Translations page lists it as missing;
 *   - a phrase used in five places is translated once.
 *
 * Two sources, the second winning: i18n/es.json, shipped with the code (the
 * first full translation), and the `translations` table, what the admin has
 * written or corrected since.
 *
 * Only text is translated. Addresses, slugs, images, colours and sizes (the
 * basket and the variants match on those), and settings such as a banner's
 * layout are passed through as they are: see SKIP and isText().
 */
import { readFileSync } from 'node:fs';
import { Router } from 'express';
import { db, getAllContent, getProducts, getCategories } from './db.js';
import { requireAdmin } from './auth.js';

export const LANGS = ['es'];

db.exec(`
CREATE TABLE IF NOT EXISTS translations (
  lang       TEXT NOT NULL,
  source     TEXT NOT NULL,
  target     TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (lang, source)
)`);

function loadSeed(lang) {
  try { return JSON.parse(readFileSync(new URL(`./i18n/${lang}.json`, import.meta.url), 'utf8')); }
  catch { return {}; }
}

const cache = new Map();
/** English -> Spanish for a language: the shipped file, then the admin's edits over it */
export function dictionary(lang) {
  if (!LANGS.includes(lang)) return null;
  if (!cache.has(lang)) {
    const d = new Map(Object.entries(loadSeed(lang)).filter(([, v]) => typeof v === 'string' && v.trim()));
    for (const r of db.prepare('SELECT source, target FROM translations WHERE lang = ?').all(lang)) {
      if (r.target.trim()) d.set(r.source, r.target);
    }
    cache.set(lang, d);
  }
  return cache.get(lang);
}
const forget = lang => cache.delete(lang);

/**
 * When the English text changes everywhere at once (admin › Settings: a new
 * phone number, email or price), the translations follow: `change` is that
 * edit, string -> string. A translation whose English holds the old value is
 * saved again under the new English -- with the same edit made to the
 * Spanish when the Spanish holds the value too (a phone number, an email);
 * when it does not (opening hours, written out in Spanish) nothing is saved,
 * so the new English shows until someone translates it (admin › Spanish
 * lists it as missing) rather than the Spanish going on saying the old thing.
 * Returns { carried, untranslated }: how many were saved again, and how
 * many English texts now wait for a Spanish translation.
 */
export function rewriteTranslations(change) {
  let n = 0;
  let waiting = 0;
  for (const lang of LANGS) {
    const save = db.prepare(`INSERT INTO translations (lang, source, target) VALUES (?, ?, ?)
                             ON CONFLICT (lang, source) DO UPDATE SET target = excluded.target, updated_at = CURRENT_TIMESTAMP`);
    for (const [source, target] of dictionary(lang)) {
      const next = change(source);
      if (next === source) continue;
      const nextTarget = change(target);
      if (nextTarget !== target && next.trim() && nextTarget.trim()) { save.run(lang, next.trim(), nextTarget.trim()); n++; } else waiting++;
    }
    forget(lang);
  }
  return { carried: n, untranslated: waiting };
}

/* keys whose values are never words to read */
const SKIP = new Set([
  'slug', 'slugs', 'sku', 'href', 'ctaHref', 'url', 'image', 'images', 'background', 'backgroundFocus',
  'desktopImage', 'mobileImage', 'foreground', 'poster', 'src', 'focus', 'icon', 'id', 'email', 'phone',
  'phoneHref', 'address', 'date', 'accent', 'categories', 'productSlug', 'products', 'source', 'style',
  'textSide', 'textY', 'theme', 'tone', 'use', 'variant', 'overlay', 'wordmark', 'sizes', 'size', 'colors',
  'color', 'jobs', 'cardPhoto', 'photoBgs', 'spin', 'reference', 'status', 'currency', 'code', 'glass', 'position', 'bg',
  'createdAt', 'created_at', 'updated_at', 'publishedAt', 'published_at', 'password', 'token',
]);

/** a string a person reads, as opposed to a slug, a setting or a path */
export function isText(s) {
  if (typeof s !== 'string') return false;
  const v = s.trim();
  if (v.length < 2 || !/\p{L}/u.test(v)) return false;
  if (/^(https?:|mailto:|tel:|\/|#)/i.test(v) || /^[\w.+-]+@[\w-]+\.[\w.]+$/.test(v)) return false;
  if (/^[\w./-]+\.(jpe?g|png|webp|avif|svg|gif|mp4|webm|pdf)$/i.test(v)) return false;
  if (/^[a-z0-9]+([-_][a-z0-9]+)+$/.test(v) || /^[a-z]*\d[a-z\d]*$/.test(v)) return false;   // a slug ("cold-storage") or a code; settings ("light") are kept out by SKIP
  return true;
}

function swap(s, d) {
  const key = s.trim();
  const hit = d.get(key);
  if (hit === undefined) return s;
  return key === s ? hit : s.replace(key, hit);   // keep the original's surrounding spaces
}

/** a copy of `value` with every translated string in Spanish */
/* A product's `category` is its category's code ("coveralls", "jackets-parkas"):
   the page compares it ("gloves" chooses the gloves chart), so it must stay
   as it is. An article's category is words ("Buying Guides") and is
   translated. Told apart by the look: lower case, no spaces. */
const CODE_KEYS = new Set(['category']);
const isCode = (key, v) => CODE_KEYS.has(key) && typeof v === 'string' && /^[a-z0-9-]+$/.test(v);

export function translate(value, lang) {
  const d = dictionary(lang);
  if (!d || !d.size) return value;
  const walk = (v, key) => {
    if (typeof v === 'string') return key && (SKIP.has(key) || isCode(key, v)) ? v : swap(v, d);
    if (Array.isArray(v)) return v.map(x => walk(x, key));
    if (!v || typeof v !== 'object') return v;
    if (key && SKIP.has(key)) return v;
    const out = {};
    for (const [k, x] of Object.entries(v)) out[k] = walk(x, k);
    /* a product's full title is its line and its name: rebuilt from the
       translated name rather than looked up joined */
    if (typeof out.title === 'string' && typeof v.name === 'string' && 'line' in v && out.name !== v.name) {
      out.title = [out.line, out.name].filter(Boolean).join(' ');
    }
    /* size charts: the size advisor and a custom-size order work by the
       columns' English names ("Chest", "Inseam"), so those ride along as
       columnKeys, and a how-to-measure entry keeps its English title as key */
    if (Array.isArray(v.columns) && v.columns.every(c => typeof c === 'string')) out.columnKeys = v.columns;
    if (key === 'measures' && typeof v.title === 'string') out.key = v.title;
    return out;
  };
  return walk(value, null);
}

/** Spanish for one string, or the string (for search) */
export const tr = (s, lang) => (typeof s === 'string' && dictionary(lang)?.get(s.trim())) || s;

/** every string a visitor can read in the shop's data, with where it was found */
export function collect() {
  const found = new Map();
  const add = (s, where) => {
    if (!isText(s)) return;
    const key = s.trim();
    if (!found.has(key)) found.set(key, new Set());
    found.get(key).add(where);
  };
  const walk = (v, key, where) => {
    if (key && (SKIP.has(key) || isCode(key, v))) return;
    if (typeof v === 'string') add(v, where);
    else if (Array.isArray(v)) v.forEach(x => walk(x, key, where));
    else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) walk(x, k, where);
  };
  for (const [k, v] of Object.entries(getAllContent())) walk(v, null, `content: ${k}`);
  for (const p of getProducts({ includeUnpublished: true })) {
    const where = `product: ${p.slug}`;
    for (const f of ['name', 'tagline', 'badge', 'description', 'features', 'specs']) walk(p[f], f, where);
  }
  for (const c of getCategories()) { add(c.name, `category: ${c.slug}`); add(c.blurb, `category: ${c.slug}`); }
  for (const a of db.prepare('SELECT slug, title, category, excerpt, body FROM articles').all()) {
    const where = `journal: ${a.slug}`;
    for (const f of ['title', 'category', 'excerpt']) add(a[f], where);
    /* the body is stored as JSON blocks ({ type, text }) and served parsed, so
       each paragraph and heading is its own string */
    let body; try { body = JSON.parse(a.body); } catch { body = a.body; }
    walk(body, null, where);
  }
  try {
    for (const r of db.prepare('SELECT word FROM rail_items').all()) add(r.word, 'homepage rail');
  } catch { /* no rail words */ }
  return found;
}

/**
 * On every storefront answer: with ?lang=es, the answer's words in Spanish.
 * The admin's own endpoints are never translated.
 */
export function localize(req, res, next) {
  const lang = String(req.query.lang || '');
  if (!LANGS.includes(lang) || req.path.startsWith('/admin')) return next();
  req.lang = lang;
  const json = res.json.bind(res);
  res.json = body => json(res.statusCode < 400 ? translate(body, lang) : body);
  next();
}

/* ---------------------------------------------------------------- admin
   GET  /api/admin/translations?lang=es  every string, its Spanish and where it is
   PUT  /api/admin/translations          { lang, source, target } -- an empty
                                         target goes back to the shipped one */
export const translationsAdminRouter = Router();
translationsAdminRouter.use(requireAdmin);

translationsAdminRouter.get('/', (req, res) => {
  const lang = LANGS.includes(req.query.lang) ? req.query.lang : 'es';
  const seed = loadSeed(lang);
  const edited = new Map(db.prepare('SELECT source, target, updated_at FROM translations WHERE lang = ?').all(lang)
    .map(r => [r.source, r]));
  const items = [...collect()].map(([source, where]) => {
    const own = edited.get(source);
    const target = own?.target || seed[source] || '';
    return { source, target, shipped: seed[source] || '', edited: !!own, updatedAt: own?.updated_at || null, where: [...where] };
  });
  items.sort((a, b) => Number(!!a.target) - Number(!!b.target) || a.where[0].localeCompare(b.where[0]));
  res.json({ lang, total: items.length, missing: items.filter(i => !i.target).length, items });
});

translationsAdminRouter.put('/', (req, res) => {
  const { lang = 'es', source, target = '' } = req.body || {};
  if (!LANGS.includes(lang) || typeof source !== 'string' || !source.trim()) {
    return res.status(400).json({ error: 'Need the English text and a language' });
  }
  const key = source.trim();
  if (String(target).trim()) {
    db.prepare(`INSERT INTO translations (lang, source, target) VALUES (?, ?, ?)
                ON CONFLICT (lang, source) DO UPDATE SET target = excluded.target, updated_at = CURRENT_TIMESTAMP`)
      .run(lang, key, String(target).trim());
  } else {
    db.prepare('DELETE FROM translations WHERE lang = ? AND source = ?').run(lang, key);
  }
  forget(lang);
  res.json({ ok: true, target: dictionary(lang).get(key) || '' });
});
