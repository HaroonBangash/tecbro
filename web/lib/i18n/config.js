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

/**
 * An API message in the page's language: its own entry if it has one, or one
 * of the messages the server puts together ("First name is required.",
 * "<product> (L) is out of stock."), rebuilt from its parts. Anything else as
 * it came.
 */
export function serverText(t, msg) {
  if (typeof msg !== 'string' || !msg) return msg;
  const whole = t(msg);
  if (whole !== msg || t.lang === DEFAULT_LANG) return whole;
  let m;
  if ((m = /^(.+) is required\.$/.exec(msg))) return t('{field} is required.', { field: t(m[1]) });
  if ((m = /^(.+) is out of stock\.$/.exec(msg))) return t('{item} is out of stock.', { item: m[1] });
  /* stock counts (server/src/stock.js) */
  if ((m = /^Only (\d+) left of (.+): lower the quantity to \d+\.$/.exec(msg))) return t('Only {n} left of {item}: lower the quantity to {n}.', { n: m[1], item: m[2] });
  if ((m = /^(.+) has just sold out\.$/.exec(msg))) return t('{item} has just sold out.', { item: m[1] });
  if ((m = /^This coupon needs an order of at least (\S+)\.$/.exec(msg))) return t('This coupon needs an order of at least {amount}.', { amount: m[1] });
  if ((m = /^The (\d+)-day return window for this order has closed\.$/.exec(msg))) return t('The {days}-day return window for this order has closed.', { days: m[1] });
  if ((m = /^(.+) \(custom size\): (.+)$/.exec(msg))) return t('{item} (custom size): {problem}', { item: m[1], problem: serverText(t, m[2]) });
  if ((m = /^Your (.+) measurement is missing\.$/.exec(msg))) return t('Your {name} measurement is missing.', { name: t(m[1]) });
  if ((m = /^Your (.+) measurement should be between (\S+) and (\S+) (\w+)\.$/.exec(msg))) {
    return t('Your {name} measurement should be between {low} and {high} {unit}.', { name: t(m[1]), low: m[2], high: m[3], unit: m[4] });
  }
  if ((m = /^Your (weight|height) should be between (\S+) and (\S+) (\w+)\.$/.exec(msg))) {
    return t('Your {name} should be between {low} and {high} {unit}.', { name: t(m[1]), low: m[2], high: m[3], unit: m[4] });
  }
  return msg;
}

/** { email: 'That email address does not look right.' } in the page's language */
export const serverErrors = (t, errors) =>
  errors && typeof errors === 'object'
    ? Object.fromEntries(Object.entries(errors).map(([k, v]) => [k, serverText(t, v)]))
    : errors;
