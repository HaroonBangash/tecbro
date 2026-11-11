/**
 * The shop's filters: what each one is, how it reads from and writes to the
 * address bar, and how it narrows the products.
 *
 * Filters live in the URL (`/shop?cat=gloves&size=L,XL&sale=1`) so a filtered
 * page can be shared, bookmarked and paginated, and so they are applied on
 * the server with everything else. Every value comes from the product data;
 * nothing here is invented. The placeholder star ratings are deliberately not
 * a filter.
 *
 * Plain functions with no React, so the server page and the client sidebar
 * use the same definitions.
 */

const SIZE_ORDER = ['XS', 'S', 'M', 'L', 'XL', '2XL', '3XL', '4XL', '5XL', 'OS'];

export const PRICE_BANDS = [
  { value: '0-50', label: 'Under $50', min: 0, max: 50 },
  { value: '50-150', label: '$50 – $150', min: 50, max: 150 },
  { value: '150-250', label: '$150 – $250', min: 150, max: 250 },
  { value: '250-', label: '$250 and over', min: 250, max: Infinity },
];

/* warmth is the catalogue's own 1-5 scale, the one "Warmest first" sorts by */
export const WARMTH = [
  { value: '5', label: 'Warmest (5 of 5)' },
  { value: '4', label: 'Very warm (4 of 5)' },
  { value: '3', label: 'Warm (3 of 5)' },
  { value: '2', label: 'Light (2 of 5)' },
];

/* the URL keys, in the order the sidebar shows them */
export const KEYS = ['cat', 'job', 'size', 'color', 'price', 'warmth', 'sale'];

const list = v => (Array.isArray(v) ? v.join(',') : String(v || ''))
  .split(',').map(s => s.trim()).filter(Boolean);

/** The active filters, from the page's search params. */
export function readFilters(params = {}) {
  return {
    cat: list(params.cat),
    job: list(params.job),
    size: list(params.size),
    color: list(params.color),
    price: list(params.price),
    warmth: list(params.warmth),
    sale: params.sale === '1' || params.sale === 'true',
  };
}

export function activeCount(f) {
  return f.cat.length + f.job.length + f.size.length + f.color.length + f.price.length + f.warmth.length + (f.sale ? 1 : 0);
}

/* the price a shopper sees on the card: the reduced one when it is on sale */
const shownPrice = p => (p.salePercent > 0 && p.saleMinPrice != null ? p.saleMinPrice : p.minPrice);

const tests = {
  cat: (p, vals) => vals.includes(p.category),
  job: (p, vals) => vals.some(v => (p.jobs || []).includes(v)),
  size: (p, vals) => vals.some(v => (p.sizes || []).includes(v)),
  color: (p, vals) => vals.some(v => (p.colors || []).some(c => c.name === v)),
  price: (p, vals) => vals.some(v => { const b = PRICE_BANDS.find(x => x.value === v); const n = shownPrice(p); return b && n >= b.min && n < b.max; }),
  warmth: (p, vals) => vals.includes(String(p.warmth)),
  sale: (p, on) => !on || p.salePercent > 0,
};

/** Products passing every active filter, or every one but `except`. */
export function applyFilters(items, f, except) {
  return items.filter(p => KEYS.every(k => {
    if (k === except) return true;
    const v = f[k];
    if (k === 'sale') return tests.sale(p, v);
    return !v.length || tests[k](p, v);
  }));
}

/**
 * The sidebar's groups. Each option's count is how many products it would
 * show alongside the other groups' choices -- so a count of 0 means "this
 * would empty the page", and those options are dimmed rather than hidden.
 * `t` (the page's translator) turns the labels written here into the
 * page's language; values stay as they are.
 */
export function buildGroups(items, f, { categories = [], jobs = [], categoryPage = '', t = s => s } = {}) {
  const count = (key, test) => applyFilters(items, f, key).filter(test).length;

  const cats = categories
    .filter(c => items.some(p => p.category === c.slug))
    .map(c => ({ value: c.slug, label: c.name, count: count('cat', p => p.category === c.slug),
                 ...(categoryPage ? { href: `/category/${c.slug}`, current: c.slug === categoryPage } : {}) }));

  const jobOpts = jobs
    .filter(j => items.some(p => (p.jobs || []).includes(j.slug)))
    .map(j => ({ value: j.slug, label: j.name, count: count('job', p => (p.jobs || []).includes(j.slug)) }));

  const sizes = SIZE_ORDER
    .filter(s => items.some(p => (p.sizes || []).includes(s)))
    .map(s => ({ value: s, label: s === 'OS' ? t('One size') : s, count: count('size', p => (p.sizes || []).includes(s)) }));

  const colorMap = new Map();
  for (const p of items) for (const c of p.colors || []) if (!colorMap.has(c.name)) colorMap.set(c.name, c.hex);
  const colors = [...colorMap].map(([name, hex]) => ({ value: name, label: t(name), hex, count: count('color', p => (p.colors || []).some(c => c.name === name)) }));

  const prices = PRICE_BANDS.map(b => ({ value: b.value, label: t(b.label), count: count('price', p => { const n = shownPrice(p); return n >= b.min && n < b.max; }) }))
    .filter(o => items.some(p => { const n = shownPrice(p); const b = PRICE_BANDS.find(x => x.value === o.value); return n >= b.min && n < b.max; }));

  const warmth = WARMTH
    .filter(w => items.some(p => String(p.warmth) === w.value))
    .map(w => ({ ...w, label: t(w.label), count: count('warmth', p => String(p.warmth) === w.value) }));

  const onSale = count('sale', p => p.salePercent > 0);

  return [
    { key: 'sale', label: t('On sale'), type: 'switch', options: [{ value: '1', label: t('On sale'), count: onSale }] },
    /* on a category page the categories are links to the other category
       pages (keeping the other filters), not checkboxes */
    { key: 'cat', label: t('Category'), type: categoryPage ? 'link' : 'check', options: cats },
    { key: 'job', label: t('Work environment'), type: 'check', options: jobOpts },
    { key: 'size', label: t('Size'), type: 'size', options: sizes },
    { key: 'color', label: t('Colour'), type: 'swatch', options: colors },
    { key: 'price', label: t('Price'), type: 'check', options: prices },
    { key: 'warmth', label: t('Warmth'), type: 'check', options: warmth },
  ].filter(g => g.options.length);
}

/** The active choices as removable chips: [{ key, value, label }]. */
export function activeChips(f, groups, t = s => s) {
  const out = [];
  for (const g of groups) {
    if (g.type === 'link') continue;   // the category page itself, not a removable filter
    if (g.key === 'sale') { if (f.sale) out.push({ key: 'sale', value: '1', label: t('On sale') }); continue; }
    for (const v of f[g.key] || []) {
      const o = g.options.find(x => x.value === v);
      out.push({ key: g.key, value: v, label: o ? o.label : v });
    }
  }
  return out;
}
