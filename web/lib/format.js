const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

export const price = n => money.format(Number(n) || 0);

export function priceRange(min, max) {
  if (!max || min === max) return price(min);
  return `${price(min)}–${price(max)}`;
}

/** Seeded images live in /public/img; admin uploads are served from /uploads. */
export function imageUrl(name, folder = 'products') {
  if (!name) return '/img/art/cat-coveralls.jpg';
  if (name.startsWith('http') || name.startsWith('/')) return name;
  if (name.startsWith('uploads/')) return `/${name}`;
  if (name.includes('/')) return `/img/${name}`;               // e.g. "art/hero-home.jpg"
  return `/img/${folder}/${name}${/\.\w{3,4}$/.test(name) ? '' : '.webp'}`;
}

/** a Journal photograph (img/journal/photos/), shown filling its frame,
    rather than a product cut-out, shown whole with room round it */
export const isJournalPhoto = name => String(name || '').startsWith('journal/photos/');

export const formatDate = (iso, locale = 'en-US') =>
  new Date(iso.replace(' ', 'T') + (iso.endsWith('Z') ? '' : 'Z'))
    .toLocaleDateString(locale, { year: 'numeric', month: 'long', day: 'numeric' });

/** a custom size's measurements, for a basket or order line: "Chest 41 · Waist 36 in" */
export const customSummary = (custom, t = s => s) =>
  custom?.values ? `${Object.entries(custom.values).map(([k, v]) => `${t(k)} ${v}`).join(' · ')} ${custom.unit || 'in'}` : '';
