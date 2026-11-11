/**
 * The shop's languages. English is the default and keeps its URLs as they
 * were (/shop, /product/x); Spanish lives under /es (/es/shop, /es/product/x).
 * proxy.js maps the English URLs onto app/[lang] internally (/shop -> /en/shop),
 * so every page is one route that knows its language.
 */
export const LANGS = ['en', 'es'];
export const DEFAULT_LANG = 'en';
export const LANG_NAMES = { en: 'English', es: 'Español' };
/* for Intl: numbers, prices and dates the way each reader writes them */
export const LOCALES = { en: 'en-US', es: 'es-US' };

export const isLang = l => LANGS.includes(l);

/* paths that are files or other apps, never a page with a language */
const NOT_PAGES = /^\/(api|admin|uploads|img|video|fonts|_next)(\/|$)|\.[a-z0-9]{2,5}$/i;

/** "/shop" -> "/es/shop" for Spanish; English, outside links, files and
 *  in-page anchors as they are. */
export function localizeHref(href, lang) {
  if (lang === DEFAULT_LANG || typeof href !== 'string' || !href.startsWith('/') || href.startsWith('//')) return href;
  const path = href.split(/[?#]/)[0];
  if (NOT_PAGES.test(path) || path === `/${lang}` || path.startsWith(`/${lang}/`)) return href;
  return href === '/' ? `/${lang}` : `/${lang}${href.startsWith('/?') || href.startsWith('/#') ? href.slice(1) : href}`;
}

/** "/es/shop" -> "/shop": the page's path whatever its language */
export function stripLang(path = '/') {
  const m = /^\/(en|es)(?=\/|$)/.exec(path);
  if (!m) return path || '/';
  return path.slice(m[0].length) || '/';
}

/** "Hello {name}" with { name: 'Ana' } -> "Hello Ana" */
export const fill = (text, vars) =>
  vars ? String(text).replace(/\{(\w+)\}/g, (all, k) => (vars[k] !== undefined && vars[k] !== null ? vars[k] : all)) : text;

/** a t() for a dictionary: the Spanish for an English phrase, or the phrase
 *  itself (English, or a phrase not translated yet) */
export const makeT = dict => (text, vars) => fill(dict && Object.prototype.hasOwnProperty.call(dict, text) ? dict[text] : text, vars);

/** "/api/products?ids=1" with the page's language added, for the browser's own
 *  requests (English adds nothing) */
export const apiUrl = (url, lang) =>
  !lang || lang === DEFAULT_LANG ? url : `${url}${url.includes('?') ? '&' : '?'}lang=${lang}`;
