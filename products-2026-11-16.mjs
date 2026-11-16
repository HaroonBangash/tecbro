/**
 * Product changes of 16 Nov 2026, from the shop:
 *
 *  1. Hi-Vis Coveralls (TB-03) was one page for two colours. It becomes two:
 *     the lime one keeps the page (its slug, reviews, 360° view, which is
 *     lime) as "Hi-Vis Lime Coveralls"; the orange one gets its own,
 *     "Hi-Vis Orange Coveralls" (TB-29), with the orange photos, the orange
 *     sizes and the rail's orange garment. It joins the winter sale with it.
 *
 *  2. The eleven products added on 9 Nov get their style numbers and fabrics
 *     from the factory's cost & composition sheet ("TB COST & COMPOSITON
 *     FILE.pdf"): shell, insulation (wadding) and lining, in the specs, and
 *     wherever the description or features said otherwise. (The sheet's costs
 *     are the shop's own and are not put on the site.)
 *
 *  3. Snapchat comes off the site's social links.
 *
 * Safe to run twice. Back up the database first.
 *
 *   node products-2026-11-16.mjs <path to tecbro.db>
 */
import { DatabaseSync } from 'node:sqlite';

const [file] = process.argv.slice(2);
if (!file) { console.error('usage: node products-2026-11-16.mjs <tecbro.db>'); process.exit(1); }
const db = new DatabaseSync(file);
const J = s => JSON.parse(s);
const product = slug => db.prepare('SELECT * FROM products WHERE slug = ?').get(slug);

/* specs helpers: [[label, value], ...] */
const setSpec = (specs, label, value, after) => {
  const i = specs.findIndex(([l]) => l === label);
  if (i >= 0) { specs[i] = [label, value]; return specs; }
  const a = after ? specs.findIndex(([l]) => l === after) : -1;
  specs.splice(a >= 0 ? a + 1 : specs.length, 0, [label, value]);
  return specs;
};
const dropSpec = (specs, label) => specs.filter(([l]) => l !== label);
const swap = (list, from, to) => list.map(x => (x === from ? to : x));

db.exec('BEGIN');
try {
  /* ---------------------------------------------------------------- 1. split */
  const LIME = [
    'test-images/chill-blochivis-coveralls--green-front-view-3fa9d9b2.webp',
    'chill-blochivis-coveralls-6', 'chill-blochivis-coveralls-5', 'chill-blochivis-coveralls-7',
    'chill-blochivis-coveralls-8', 'chill-blochivis-coveralls-9',
    'test-images/chill-blochivis-coveralls--green-back-view-85228f85.webp',
    'test-images/chill-blochivis-coveralls--green-left-view-42280a52.webp',
    'test-images/chill-blochivis-coveralls--green-right-view-43ca4db5.webp',
  ];
  const ORANGE = [
    'new-arrivals/chill-blochivis-coveralls-601ffc4c.webp',
    'chill-blochivis-coveralls-1', 'chill-blochivis-coveralls-2', 'chill-blochivis-coveralls-3', 'chill-blochivis-coveralls-4',
    'test-images/chill-blochivis-coveralls--orange-front-view-2c4bd058.webp',
    'test-images/chill-blochivis-coveralls--orange-front-view-button-opened-ec90d9ea.webp',
    'test-images/chill-blochivis-coveralls--orange-back-view-aa91e76e.webp',
    'test-images/chill-blochivis-coveralls--orange-left-view-2432b124.webp',
  ];
  const ORANGE_SLUG = 'chill-bloc-hivis-orange-coveralls';
  const lime = product('chill-blochivis-coveralls');
  if (!lime) throw new Error('no chill-blochivis-coveralls');
  let orange = product(ORANGE_SLUG);
  const colorSpecs = (specs, c) => setSpec(dropSpec(specs, 'Colors'), 'Color', c, 'Visibility');
  if (!orange) {
    const r = db.prepare(`INSERT INTO products (slug, sku, line, name, category_id, tagline, description, features, specs, images,
        sizes, colors, jobs, rating, warmth, badge, featured, published, position, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`).run(
      ORANGE_SLUG, 'TB-29', lime.line, 'Hi-Vis Orange Coveralls', lime.category_id, lime.tagline, lime.description,
      lime.features, JSON.stringify(colorSpecs(J(lime.specs), 'Orange')), JSON.stringify(ORANGE), lime.sizes,
      JSON.stringify([{ name: 'Orange', hex: '#ff7a1a' }]), lime.jobs, lime.rating, lime.warmth, lime.badge,
      lime.featured, lime.published, lime.position, lime.created_at);
    orange = product(ORANGE_SLUG);
    console.log(`new product #${r.lastInsertRowid} ${ORANGE_SLUG}`);
  }
  db.prepare(`UPDATE products SET name = 'Hi-Vis Lime Coveralls', colors = ?, images = ?, specs = ?, updated_at = datetime('now') WHERE id = ?`)
    .run(JSON.stringify([{ name: 'Lime', hex: '#c8f031' }]), JSON.stringify(LIME), JSON.stringify(colorSpecs(J(lime.specs), 'Lime')), lime.id);
  const moved = db.prepare(`UPDATE variants SET product_id = ?, sku = replace(sku, 'TB-03-', 'TB-29-') WHERE product_id = ? AND color = 'Orange'`)
    .run(orange.id, lime.id).changes;
  const railMoved = db.prepare(`UPDATE rail_items SET product_id = ? WHERE product_id = ? AND color = 'Orange'`).run(orange.id, lime.id).changes;
  console.log(`orange sizes moved: ${moved}, rail garments moved: ${railMoved}`);

  const content = key => { const r = db.prepare('SELECT value FROM content WHERE key = ?').get(key); return r ? J(r.value) : null; };
  const saveContent = (key, v) => db.prepare(`UPDATE content SET value = ?, updated_at = datetime('now') WHERE key = ?`).run(JSON.stringify(v), key);
  const sale = content('shop.sale');
  if (sale && sale.products.includes(lime.slug) && !sale.products.includes(ORANGE_SLUG)) {
    sale.products.splice(sale.products.indexOf(lime.slug) + 1, 0, ORANGE_SLUG);
    saveContent('shop.sale', sale);
    console.log('orange coveralls added to the sale');
  }

  /* ------------------------------------------------------- 2. the PDF's facts */
  const COV_P2 = 'A 100% nylon Taslan shell over 250g polyester insulation, with reinforced seams and brass rivets at stress points, delivers lasting strength, while the attached hood and fleece-lined collar keep you dry and warm.';
  const BIB_P1 = rest => `A high front and back rise locks in heat and blocks icy drafts. ${rest}`;
  const JACKET_P1 = (shell, grams) => `${shell} blocks wind and light rain while allowing full mobility, with ${grams} polyester insulation for warmth without bulk, ready for commuting, deliveries and weekend adventures.`;
  const P100 = '100% polyester';
  const PARACHUTE = 'Parachute, 100% polyester';

  const facts = {
    'chill-bloc-fur-collar-coveralls': {
      sku: 'TB-1002', desc: d => [d[0], COV_P2],
      feat: f => swap(f, 'Tear-resistant nylon shell', '100% nylon Taslan shell'),
      shell: '100% nylon Taslan', insulation: '250g polyester', lining: P100,
    },
    'chill-bloc-reflective-coveralls': {
      sku: 'TB-7128', desc: d => [d[0], COV_P2],
      feat: f => swap(f, 'Tear-resistant nylon shell', '100% nylon Taslan shell'),
      shell: '100% nylon Taslan', insulation: '250g polyester', lining: P100,
    },
    'chill-bloc-camo-bib-overalls': {
      sku: 'TB-7102',
      desc: () => [BIB_P1('200g polyester insulation delivers serious warmth with a secure, comfortable fit.'),
        'A tough 100% polyester shell with reinforced seams, brass rivets and heel patches means these bibs last season after season.'],
      feat: f => swap(f, '300g high-performance insulation', '200g polyester insulation'),
      shell: P100, insulation: '200g polyester', lining: P100,
    },
    'chill-bloc-two-tone-bib-overalls': {
      sku: 'TB-7140',
      desc: () => [BIB_P1('150g polyester insulation keeps you warm without bulk, with a secure, comfortable fit.'),
        'A nylon Taslan shell (98% nylon, 2% polyester) with reinforced seams, brass rivets and heel patches means these bibs last season after season.'],
      feat: f => swap(f, '300g high-performance insulation', '150g polyester insulation'),
      shell: '98% nylon Taslan, 2% polyester', insulation: '150g polyester', lining: P100,
    },
    'chill-bloc-hivis-bib-overalls': {
      sku: 'TB-7250',
      desc: () => [BIB_P1('Polyester insulation delivers serious warmth with a secure, comfortable fit.'),
        'A nylon Taslan shell (98% nylon, 2% polyester) over a smooth parachute-polyester lining, with reinforced seams, brass rivets and heel patches, means these bibs last season after season.'],
      feat: f => swap(f, '300g high-performance insulation', 'Polyester insulation, parachute lining'),
      shell: '98% nylon Taslan, 2% polyester', insulation: P100, lining: PARACHUTE,
    },
    'chill-bloc-hivis-parka': {
      sku: 'TB-110',
      desc: d => [d[0], 'A tough nylon Taslan shell (98% nylon, 2% polyester) stands up to wind, snow and rough use, with 250g polyester insulation trapping body heat inside.'],
      feat: f => swap(swap(f, '200g polyester insulation', '250g polyester insulation'), 'Tear & abrasion-resistant nylon', 'Nylon Taslan shell'),
      shell: '98% nylon Taslan, 2% polyester', insulation: '250g polyester', lining: P100,
    },
    'chill-bloc-removable-hood-parka': {
      sku: 'TB-1005',
      desc: d => ['A durable 100% nylon Taslan shell blocks wind and light rain while allowing full mobility, with 250g polyester insulation for warmth through long, cold days.', d[1]],
      feat: f => swap(f, 'Lightweight softshell', '250g polyester insulation'),
      shell: '100% nylon Taslan', insulation: '250g polyester', lining: P100,
    },
    'chill-bloc-hivis-orange-jacket': {
      sku: 'TB-400',
      desc: d => [JACKET_P1('A durable 100% polyester shell', '150g'), d[1]],
      feat: f => swap(f, 'Lightweight softshell', '150g polyester insulation'),
      shell: P100, insulation: '150g polyester', lining: P100,
    },
    'chill-bloc-camo-softshell-jacket': {
      sku: 'TB-8102',
      desc: d => [JACKET_P1('A durable 100% polyester shell', '200g'), d[1]],
      feat: f => swap(f, 'Lightweight softshell', '200g polyester insulation'),
      shell: P100, insulation: '200g polyester', lining: PARACHUTE,
    },
    'chill-bloc-two-tone-work-jacket': {
      sku: 'TB-8140',
      desc: d => [JACKET_P1('A tough CORDURA® nylon shell (96% nylon, 4% polyester)', '150g'), d[1]],
      feat: f => swap(f, 'Lightweight softshell', '150g polyester insulation'),
      shell: '96% nylon CORDURA®, 4% polyester', insulation: '150g polyester', lining: P100,
    },
    'chill-bloc-hivis-lime-jacket': {
      sku: 'TB-8310',
      desc: d => [JACKET_P1('A durable 100% polyester shell', '150g'), d[1]],
      feat: f => swap(f, 'Lightweight softshell', '150g polyester insulation'),
      shell: P100, insulation: '150g polyester', lining: P100,
    },
  };

  for (const [slug, f] of Object.entries(facts)) {
    const p = product(slug);
    if (!p) throw new Error(`no product ${slug}`);
    let specs = J(p.specs);
    specs = setSpec(specs, 'Shell', f.shell);
    specs = dropSpec(specs, 'Weight');                       // "Lightweight": they are insulated
    specs = setSpec(specs, 'Insulation', f.insulation, 'Shell');
    specs = setSpec(specs, 'Lining', f.lining, 'Insulation');
    db.prepare(`UPDATE products SET sku = ?, description = ?, features = ?, specs = ?, updated_at = datetime('now') WHERE id = ?`)
      .run(f.sku, JSON.stringify(f.desc(J(p.description))), JSON.stringify(f.feat(J(p.features))), JSON.stringify(specs), p.id);
    const old = p.sku === f.sku ? null : `${p.sku}-`;
    const v = old ? db.prepare('UPDATE variants SET sku = ? || substr(sku, ?) WHERE product_id = ? AND sku LIKE ?')
      .run(`${f.sku}-`, old.length + 1, p.id, `${old}%`).changes : 0;
    console.log(`${slug}: ${p.sku} -> ${f.sku}, ${v} size SKUs`);
  }

  /* ----------------------------------------------------------- 3. Snapchat */
  const site = content('site');
  if (site?.social?.some(s => /snapchat/i.test(s.label))) {
    site.social = site.social.filter(s => !/snapchat/i.test(s.label));
    saveContent('site', site);
    console.log('Snapchat link removed');
  }

  db.exec('COMMIT');
} catch (e) {
  db.exec('ROLLBACK');
  throw e;
}
