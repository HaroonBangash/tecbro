/**
 * The homepage's sections and their order (admin › Homepage layout, Dec 2026).
 *
 * Saved as the `home.layout` content block:
 *   { sections: [ { id, type, hidden, ...settings }, ... ] }
 * Built-in sections (New Arrivals, the film, reviews ...) are just
 * { id, type: id, hidden } -- what they show is edited on their own admin
 * pages. Sections the shop adds itself carry their settings here: type
 * 'banner' (a photo with words and buttons over it), 'text' (words and
 * buttons on a colour), 'split' (a photo beside words) or 'products'
 * (products the shop picks).
 *
 * The top banners (the hero) always come first and are not in the list.
 * Until a layout is saved, the page is in the order it was built in, with the
 * hanging rail where admin › Homepage rail put it.
 */

export const BUILTINS = [
  { id: 'arrivals',   name: 'New Arrivals',              edit: '/admin/product-order',                     note: 'Products, order and how many per page' },
  { id: 'rail',       name: 'Hanging rail',              edit: '/admin/rail',                              note: 'Garments on the swinging rail' },
  { id: 'ring',       name: '3D product ring',           edit: '/admin/content?key=home.ring',             note: 'The hanging rail’s garments standing on a turning ring; pick one to see it' },
  { id: 'video',      name: 'The film (video)',          edit: '/admin/content?key=home.video',            note: 'The video band' },
  { id: 'stats',      name: 'Numbers (counting up)',     edit: '/admin/content?key=home.stats',            note: '1,000+ happy customers, 4.9 rating ... counting up from 0' },
  { id: 'reviews',    name: 'Customer reviews',          edit: '/admin/home-reviews',                      note: 'The green reviews band' },
  { id: 'categories', name: 'Shop by category',          edit: '/admin/content?key=home.shopByCategory',   note: 'Category tiles' },
  { id: 'coldkit',    name: 'Cold-shift kit',            edit: '/admin/content?key=home.coldKit',          note: 'Kit by temperature' },
  { id: 'promises',   name: 'Promises (shipping, returns)', edit: '/admin/content?key=home.promises',      note: 'The blue band with icons' },
  { id: 'jobs',       name: 'Shop by job',               edit: '/admin/content?key=home.shopByJob',        note: 'Tall job photos' },
  { id: 'partners',   name: 'Partner logos strip',       edit: null,                                       note: 'The scrolling orange strip' },
  { id: 'sale',       name: 'Sale banner',               edit: '/admin/content?key=home.sale',             note: 'The sale photo with the offer' },
  { id: 'journal',    name: 'Journal',                   edit: '/admin/content?key=home.journal',          note: 'Articles from the journal' },
  { id: 'about',      name: 'About Tecbro',              edit: '/admin/content?key=home.about',            note: 'Who the company is' },
];
export const BUILTIN_IDS = BUILTINS.map(b => b.id);

export const CUSTOM_TYPES = {
  banner:   'Banner (photo with words and buttons)',
  text:     'Text and buttons on a colour',
  split:    'Photo beside words',
  products: 'Products you pick',
};

/* the page as it was built, the rail placed by its old setting */
const RAIL_AFTER = {
  'before-arrivals': null, 'after-arrivals': 'arrivals', 'after-video': 'video', 'after-reviews': 'reviews',
  'after-categories': 'categories', 'after-promises': 'promises', 'before-journal': 'sale',
};
export function defaultOrder(railPosition = 'after-video') {
  /* the ring (Dec 2026) goes wherever the rail is, straight after it */
  const order = BUILTIN_IDS.filter(id => id !== 'rail' && id !== 'ring');
  const after = RAIL_AFTER[railPosition] === undefined ? 'video' : RAIL_AFTER[railPosition];
  order.splice(after ? order.indexOf(after) + 1 : 0, 0, 'rail', 'ring');
  return order;
}

/**
 * The sections to draw, in order: the saved list, with any built-in section
 * it does not name (one added to the site later) put back after the section
 * it followed in the original order. Unknown entries are dropped.
 */
export function resolveLayout(saved, railPosition) {
  const base = defaultOrder(railPosition);
  const list = Array.isArray(saved?.sections) ? saved.sections : null;
  if (!list) return base.map(id => ({ id, type: id, hidden: false }));
  const seen = new Set();
  const out = [];
  for (const s of list) {
    if (!s || typeof s.id !== 'string' || seen.has(s.id)) continue;
    const builtin = BUILTIN_IDS.includes(s.id);
    if (!builtin && !CUSTOM_TYPES[s.type]) continue;
    seen.add(s.id);
    out.push(builtin ? { id: s.id, type: s.id, hidden: !!s.hidden } : { ...s, hidden: !!s.hidden });
  }
  base.forEach((id, i) => {
    if (seen.has(id)) return;
    const prev = base.slice(0, i).reverse().find(p => seen.has(p));
    out.splice(prev ? out.findIndex(s => s.id === prev) + 1 : 0, 0, { id, type: id, hidden: false });
    seen.add(id);
  });
  return out;
}

/* choices the admin offers and the page understands */
export const ASPECTS_DESKTOP = [['4/1', 'Very wide strip (4:1)'], ['3/1', 'Wide strip (3:1)'], ['21/9', 'Cinema (21:9)'], ['2/1', 'Wide (2:1)'], ['16/9', 'Widescreen (16:9)'], ['3/2', 'Photo (3:2)'], ['4/3', 'Classic (4:3)']];
export const ASPECTS_PHONE = [['16/9', 'Wide (16:9)'], ['4/3', 'Classic (4:3)'], ['1/1', 'Square (1:1)'], ['4/5', 'Portrait (4:5)'], ['3/4', 'Tall (3:4)'], ['9/16', 'Full phone screen (9:16)']];
export const ASPECTS_SPLIT = [['1/1', 'Square (1:1)'], ['4/5', 'Portrait (4:5)'], ['3/4', 'Tall (3:4)'], ['4/3', 'Landscape (4:3)'], ['16/9', 'Wide (16:9)']];
export const SWATCHES = [
  ['#ffffff', 'White'], ['#000000', 'Black'], ['#101820', 'Night'], ['#232323', 'Charcoal'], ['#f5f5f5', 'Light grey'],
  ['#f6f1ec', 'Cream'], ['#fe7c1a', 'Tecbro orange'], ['#7c9d4c', 'Green'], ['#0443ad', 'Tecbro blue'], ['#c8102e', 'Sale red'],
];
const HEX = /^#[0-9a-f]{6}$/i;
export const colour = (v, fallback) => (HEX.test(v || '') ? v : fallback);
export const pick = (v, list, fallback) => (list.some(([k]) => k === v) ? v : fallback);
const ONE_OF = (v, list, fallback) => (list.includes(v) ? v : fallback);
export const spot = (v, fallback = 'center-center') => {
  const [y, x] = String(v || '').split('-');
  return `${ONE_OF(y, ['top', 'center', 'bottom'], fallback.split('-')[0])}-${ONE_OF(x, ['left', 'center', 'right'], fallback.split('-')[1])}`;
};

/* two colours too alike to tell apart (a button on a background of its colour) */
export function tooClose(a, b) {
  const rgb = h => [1, 3, 5].map(i => parseInt(colour(h, '#ffffff').slice(i, i + 2), 16));
  const [x, y] = [rgb(a), rgb(b)];
  return Math.abs(x[0] - y[0]) + Math.abs(x[1] - y[1]) + Math.abs(x[2] - y[2]) < 90;
}

/* a light colour wants dark words on it (and the other way round) */
export function isLight(hex) {
  const h = colour(hex, '#ffffff').slice(1);
  const [r, g, b] = [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16) / 255)
    .map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.4;
}

/* new sections, as the admin adds them */
export function blankSection(type) {
  const id = `s-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const button = { text: 'Shop now', href: '/shop', bg: '#fe7c1a', color: '#ffffff', style: 'solid', shape: 'pill' };
  const words = { eyebrow: '', heading: '', body: '', buttons: [button] };
  if (type === 'banner') return {
    id, type, hidden: false, ...words,
    image: '', imageMobile: '', focus: '50% 50%', focusMobile: '50% 50%',
    width: 'full', aspect: '3/1', aspectMobile: '4/5',
    textPos: 'center-left', textPosMobile: 'bottom-center', buttonPos: 'with', buttonPosMobile: 'with',
    textColor: '#ffffff', size: 'l', shade: 'medium', shadeColor: '#000000', show: 'all',
  };
  if (type === 'text') return {
    id, type, hidden: false, ...words, buttons: [{ ...button, bg: '#232323' }],
    bg: '#f6f1ec', textColor: '#232323', align: 'center', size: 'l', show: 'all',
  };
  if (type === 'split') return {
    id, type, hidden: false, ...words, image: '', focus: '50% 50%', imageSide: 'left', aspect: '4/5',
    bg: '#ffffff', textColor: '#232323', valign: 'center', size: 'l', show: 'all',
  };
  if (type === 'products') return {
    id, type, hidden: false, eyebrow: '', heading: 'Picked for you', body: '', buttons: [{ ...button, text: 'See all', style: 'outline', bg: '#232323', color: '#232323' }],
    products: [], perRow: 4, showPrice: true, show: 'all',
  };
  return null;
}
