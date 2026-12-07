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

/* which category a section is about, from its words (English and Spanish), for the product pitched under it */
const TOPICS = [
  ['gloves', /\b(gloves?|hands?|fingers?|grip|guantes?|manos?|dedos?)\b/gi],
  ['headwear', /\b(balaclavas?|gaiters?|headbands?|hard hats?|face|ears?|neck|pasamontañas|cubrecuellos?|casco|cara|orejas|cuello)\b/gi],
  ['bib-overalls', /\b(bibs?|bib overalls|suspenders|overoles de peto|petos?|tirantes)\b/gi],
  ['jackets-parkas', /\b(parkas?|jackets?|coats?|chaquetas?|abrigos?)\b/gi],
  ['coveralls', /\b(coveralls?|freezer suits?|one-piece|overol(es)?|trajes? para congelador)\b/gi],
  ['accessories', /\b(keys?|lockers?|llaves?|casilleros?)\b/gi],
];
/* a product of a kind the section's words call for goes first: hi-vis under talk of being seen, camo under talk of hunting */
const KINDS = [
  [/hivis|reflective/, /\b(hi-vis|high[- ]visibility|visib\w*|reflective|low light|traffic|seen|alta visibilidad|reflectant\w*|tr[aá]fico)\b/i],
  [/camo/, /\b(hunt\w*|camo\w*|blinds?|wildlife|caza\w*|camuflaje)\b/i],
];
const short = p => String(p.title || '').replace(/^CHILL-BLOC®\s*/i, '');
const count = (re, text) => (text.match(re) || []).length;

/**
 * The products each article puts forward (Dec 2026, after RefrigiWear's blog,
 * which closes each section on a product), worked out over the whole Journal
 * at once so that the whole catalogue is shown, not the same few products:
 *
 *  - a section (a heading and the paragraphs under it) that links to or names
 *    a product pitches that product;
 *  - any other section pitches one from the category its words are mostly
 *    about: of those, the one the Journal has shown least so far (a newer
 *    product before an older one);
 *  - one per section, none twice in an article, `max` an article;
 *  - a product no section took is added to the row under the article that
 *    speaks most about its category.
 *
 * Returns Map: article slug -> { pitch: Map(index of the section's last block -> product), extra: [product] }.
 * The same for every article page, as the articles are gone through by address.
 */
export function pitchPlan(articles, products, max = 3) {
  const shown = new Map(products.map(p => [p.slug, 0]));
  const plan = new Map();
  const list = [...articles].sort((a, b) => (a.slug < b.slug ? -1 : 1));
  const stock = products.filter(p => p.inStock !== false);

  for (const article of list) {
    const body = article.body || [];
    const used = new Set(), pitch = new Map();
    const sections = [];
    let start = -1;
    body.forEach((b, i) => {
      if (b.type !== 'heading') return;
      if (start >= 0 && i - 1 > start) sections.push({ start, end: i - 1 });
      start = i;
    });
    if (start >= 0 && body.length - 1 > start) sections.push({ start, end: body.length - 1 });
    for (const s of sections) s.text = body.slice(s.start, s.end + 1).map(b => b.text).join(' ');
    const take = (s, p) => { used.add(p.slug); pitch.set(s.end, p); shown.set(p.slug, shown.get(p.slug) + 1); };

    /* the sections that name a product first */
    for (const s of sections) {
      if (pitch.size >= max) break;
      const links = [...s.text.matchAll(/\]\(\/product\/([a-z0-9-]+)\)/g)].map(m => m[1]);
      const p = links.map(l => products.find(x => x.slug === l)).find(x => x && !used.has(x.slug))
        || products.find(x => !used.has(x.slug) && short(x).length > 8 && s.text.includes(short(x)));
      if (p) take(s, p);
    }
    /* then the rest by subject */
    for (const s of sections) {
      if (pitch.size >= max) break;
      if (pitch.has(s.end)) continue;
      const topics = TOPICS.map(([cat, re]) => [cat, count(re, s.text)]).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]);
      for (const [cat] of topics) {
        const kind = KINDS.find(([, words]) => words.test(s.text));
        const score = p => shown.get(p.slug) - (kind && kind[0].test(p.slug) ? 1.5 : 0);
        const p = stock.filter(x => x.category === cat && !used.has(x.slug)).sort((a, b) => score(a) - score(b) || b.id - a.id)[0];
        if (p) { take(s, p); break; }
      }
    }
    plan.set(article.slug, { pitch, extra: [], used });
  }

  /* what no section took: under the article that says most about its category */
  for (const p of stock) {
    if (shown.get(p.slug) > 0) continue;
    const re = TOPICS.find(([cat]) => cat === p.category)?.[1];
    const best = list.map(a => ({ a, e: plan.get(a.slug), n: re ? count(re, (a.body || []).map(b => b.text).join(' ')) : 0 }))
      .sort((x, y) => x.e.extra.length - y.e.extra.length || y.n - x.n)[0];
    if (best) best.e.extra.push(p);
  }
  /* an article with no section to pitch under (no headings, or no product subject) still shows gear: the least shown, newest first */
  for (const article of list) {
    const e = plan.get(article.slug);
    if (e.pitch.size) continue;
    for (const p of stock.filter(x => x.category !== 'accessories').sort((x, y) => shown.get(x.slug) - shown.get(y.slug) || y.id - x.id)) {
      if (e.extra.length >= 4) break;
      if (!e.extra.includes(p)) { e.extra.push(p); shown.set(p.slug, shown.get(p.slug) + 1); }
    }
  }
  return plan;
}
