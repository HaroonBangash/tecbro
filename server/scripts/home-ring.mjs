// The product ring on the homepage (web/components/ProductRing.jsx) takes the
// hanging rail's place (Dec 2026: the shop compared the two and kept the ring).
//   - home.ring: its words, and the garments on it, `products: [{ slug, image }]`
//     in order (image empty = the product's first photo). Created if missing.
//     Without a list of its own yet, it gets the rail's garments, in the rail's
//     order, so the ring keeps showing what it showed. Edited from then on in
//     admin › Homepage ring.
//   - home.rail: switched off (admin › Homepage rail, "Show the rail"), so the
//     rail is gone from the homepage; its garments and photos are kept, and
//     ticking the box there brings it back. The ring keeps the rail's place.
// node scripts/home-ring.mjs data/tecbro.db [--write]
import { DatabaseSync } from 'node:sqlite';
const db = new DatabaseSync(process.argv[2]);
const write = process.argv.includes('--write');
const read = key => { const r = db.prepare('SELECT value FROM content WHERE key = ?').get(key); try { return r ? JSON.parse(r.value) : null; } catch { return null; } };
const put = (key, value) => db.prepare(`INSERT INTO content (key, value, updated_at) VALUES (?, ?, datetime('now'))
  ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`).run(key, JSON.stringify(value));

const ring = read('home.ring') || { eyebrow: 'The range in the round', heading: 'Spin the range.', products: [] };
delete ring.text;                       // the line under the heading is gone (Dec 2026)
const own = (ring.products || []).filter(x => (typeof x === 'string' ? x : x?.slug));
if (own.length < 3) {
  const slugs = db.prepare(`SELECT p.slug FROM rail_items r JOIN products p ON p.id = r.product_id
                            WHERE r.visible = 1 ORDER BY r.position`).all().map(r => r.slug);
  ring.products = [...new Set(slugs)].map(slug => ({ slug, image: '' }));
  console.log('home.ring products from the rail:', ring.products.map(p => p.slug).join(', '));
} else {
  ring.products = own.map(x => (typeof x === 'string' ? { slug: x, image: '' } : x));
  console.log('home.ring keeps its own', ring.products.length, 'products');
}
const rail = read('home.rail') || {};
console.log('home.rail:', JSON.stringify(rail), '-> enabled: false');
if (write) {
  put('home.ring', ring);
  put('home.rail', { position: 'after-video', heading: '', ...rail, enabled: false });
  console.log('written');
} else console.log('dry run: add --write');
