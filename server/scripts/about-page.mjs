// The About page as rebuilt in Dec 2026 (web/app/[lang]/about/page.jsx): its
// words and photos, as content blocks the shop edits in admin › Page content
// (About). The copy is drawn from the shop's own Our Story / Our Purpose /
// Our Promise / What Sets Us Apart pages. Each block is written only while it
// is not already the new version (`v: 3`), so later edits in the admin are
// never overwritten. The Spanish is in src/i18n/es.json.
// node scripts/about-page.mjs data/tecbro.db [--write]
import { DatabaseSync } from 'node:sqlite';
const db = new DatabaseSync(process.argv[2]);
const BLOCKS = {
  'about.hero': {
    v: 3,
    eyebrow: 'About Tecbro',
    heading: 'Cold is not a day off',
    blurb: 'We make insulated workwear for the people whose work carries on when the temperature drops: in freezers, on job sites and through long days outside.',
    background: 'about/hero-ac408c22.webp',
    focus: '68% 55%',
    ctaText: 'Our story', ctaHref: '#story',
  },
  'about.story': {
    v: 3,
    eyebrow: 'Our story',
    heading: 'It started on the cold side of the door',
    lead: 'Tecbro was founded on a simple conviction: cold-weather gear should do more than keep the weather out. It should let people do their best work in it.',
    body: [
      'Tecbro grew out of first-hand experience in extreme environments. On industrial job sites, in cold-storage facilities and across exposed outdoor terrain, we saw how the cold wears down performance, safety and focus, and we set out to build protection that holds up when it matters most.',
      'Our products are not designed in isolation. They are shaped by the workers and outdoor professionals who face the cold every day. Their feedback informs every design decision and every choice of material.',
    ],
    image: 'about/story-cdc1073c.webp', imageFocus: '40% 40%',
    imageAlt: 'Two workers in hi-vis winter gear clearing snow in a blizzard outside an industrial building',
    inset: 'about/story-inset-e79dd6c3.webp',
    insetAlt: 'A worker with frost on the eyelashes, hat and face covering at dawn',
    note: 'Based in New York. Shipping across the United States.',
  },
  'about.purpose': {
    v: 3,
    eyebrow: 'Our purpose',
    text: 'Every day, our customers face the cold. Our purpose is to help them master it, not merely endure it.',
    background: 'about/purpose-6ca3c05c.webp', focus: '60% 55%',
  },
  'about.direction': {
    v: 3,
    items: [
      { label: 'Our mission', heading: 'Protection, comfort and freedom to move',
        body: 'To give working people the protection, comfort and freedom of movement they need to stay safe and get the job done, however harsh the conditions.' },
      { label: 'Our vision', heading: 'The first name a crew asks for',
        body: 'To be the gear a crew reaches for first when the temperature drops: trusted because it has been worn through real shifts, in real cold.' },
    ],
  },
  'about.standard': {
    v: 3,
    eyebrow: 'The CHILL-BLOC® standard',
    heading: 'Three things every piece has to do',
    body: 'CHILL-BLOC® is our own line of insulated workwear. Every product in it is built around three principles. We believe protection should never limit performance. It should enhance it.',
    image: 'about/standard-65547687.webp', imageFocus: '50% 45%',
    imageAlt: 'Snow crystals on the hood and shoulders of an insulated parka',
    items: [
      { title: 'Rugged durability', body: 'Tear and abrasion-resistant shells and reinforced seams, made to take demanding work day after day.' },
      { title: 'Serious insulation', body: 'Consistent warmth for a full shift. Our coveralls carry a manufacturer-stated rating of −50°F.' },
      { title: 'Design that works', body: 'Two-way zips, hoods that clear a hard hat and room to bend, lift and climb. Warmth is only useful if you can move in it.' },
    ],
    ctaText: 'See the range', ctaHref: '/shop',
  },
  'about.values': {
    v: 3,
    eyebrow: 'What we stand for',
    heading: 'Four values, one job',
    intro: 'These guide how we design the gear, how we describe it and how we look after the people who buy it.',
    items: [
      { title: 'Innovation', body: 'We do not settle for “good enough”. Every material, seam and feature is there to make the next piece warmer, stronger and more reliable than the last.' },
      { title: 'Reliability', body: 'Gear that is dependable when it is needed most, and a shop that does what it says: in stock, shipped on time, easy to return.' },
      { title: 'User focus', body: 'Nobody understands harsh conditions better than the people who work in them. We listen to them first, and build what they ask for.' },
      { title: 'Integrity', body: 'Straight answers. We publish the temperature rating the manufacturer states and nothing beyond it. Where a garment has no stated rating, we say so.' },
    ],
  },
  'about.jobs': {
    v: 3,
    eyebrow: 'Who we make it for',
    heading: 'People who clock in whatever the forecast says',
    body: 'Freezer crews, builders, drivers, dock workers and anyone who spends the working day in the cold.',
    // this page's own tile photos, by job slug (the homepage keeps its own)
    images: { 'cold-storage': 'about/job-cold-eb3064ab.webp', construction: 'about/job-construction-1c12671e.webp', logistics: 'about/job-logistics-fc95952b.webp', outdoor: 'about/job-outdoor-bb58d0e6.webp' },
    focus: { 'cold-storage': '50% 55%', construction: '50% 30%', logistics: '40% 40%', outdoor: '55% 50%' },
  },
  'about.promise': {
    v: 3,
    eyebrow: 'Our promise to you',
    heading: 'What you can count on',
    body: 'We are real people who care about getting it right, and we stand behind every order.',
    items: [
      { icon: 'shield', title: 'Honest ratings', body: 'The temperature rating on the page is the one the manufacturer states. No rounding up.' },
      { icon: 'truck', title: 'Fast from New York', body: 'Orders leave our New York warehouse within two business days. Shipping is free over $50 in the continental US.' },
      { icon: 'return', title: '30 days to decide', body: 'Send back anything unworn and unwashed within 30 days, with a free prepaid label.' },
      { icon: 'ruler', title: 'A size for everyone', body: 'XS to 5XL across the range, and made-to-measure sizing on selected pieces, so the whole crew is covered.' },
      { icon: 'chat', title: 'Real people', body: 'Our US-based team answers by phone and email, helps you choose the right gear and puts things right if something goes wrong.' },
      { icon: 'package', title: 'Crew and bulk orders', body: 'Kitting out ten or more? One point of contact and volume pricing for your team.' },
    ],
  },
  'about.contact': {
    v: 3,
    eyebrow: 'Talk to us',
    heading: 'There is a person at the other end',
    body: 'Questions about sizing, ratings or an order? Ask. We would rather help you choose right the first time.',
    ctaText: 'Contact us', ctaHref: '/contact',
    bulkHeading: 'Outfitting a crew?',
    bulkBody: 'Tell us how many people and what they do. We will put a kit and a price together.',
    bulkCtaText: 'Bulk and team orders', bulkCtaHref: '/bulk-orders',
  },
  'about.cta': {
    v: 3,
    heading: 'Ready when the cold is',
    body: 'Coveralls, bib overalls, parkas, gloves and headwear, in stock and ready to ship.',
    ctaText: 'Shop the range', ctaHref: '/shop',
    background: 'about/cta-608d2a6d.webp', focus: '50% 72%',
  },
};
const get = db.prepare('SELECT value FROM content WHERE key = ?');
const put = db.prepare("INSERT INTO content (key, value, updated_at) VALUES (?, ?, datetime('now')) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at");
for (const [key, block] of Object.entries(BLOCKS)) {
  const row = get.get(key);
  let old = null;
  try { old = row ? JSON.parse(row.value) : null; } catch { /* unreadable: replaced */ }
  if (old?.v >= 3) { console.log('kept (already new):', key); continue; }
  console.log(row ? 'to replace:' : 'to add:', key);
  if (process.argv.includes('--write')) put.run(key, JSON.stringify(block));
}
console.log(process.argv.includes('--write') ? 'written' : 'dry run: add --write');
