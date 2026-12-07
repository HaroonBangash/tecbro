/**
 * The Journal's look (Dec 2026 redesign): each category has a colour of its
 * own -- the pill on a card, the bar under a heading, the reading-progress
 * line -- and every article says how long it takes to read.
 *
 * A category arrives as words, in the page's language, so both are listed.
 */
const TONES = {
  'Buying Guides': 'guides', 'Guías de compra': 'guides',
  'Care & Sizing': 'care', 'Cuidado y tallas': 'care',
  'In The Cold': 'cold', 'En el frío': 'cold',
  'On The Job': 'job', 'En el trabajo': 'job',
  'Outdoors': 'out', 'Al aire libre': 'out',
};
export const tone = category => `tone-${TONES[category] || 'care'}`;

/** minutes to read an article's body, at an easy 200 words a minute */
export function readMinutes(article) {
  const words = (article?.body || []).reduce((n, b) => n + String(b.text || '').split(/\s+/).filter(Boolean).length, 0);
  return Math.max(1, Math.round(words / 200));
}

/** an article's headings, each with the anchor its section is linked by */
export const headings = article => (article?.body || [])
  .map((b, i) => (b.type === 'heading' ? { text: b.text, id: `s-${i}` } : null)).filter(Boolean);
