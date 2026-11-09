/**
 * One-off, November 2026: the bib overalls in sizes XS to 5XL, and Height and
 * Weight added to the men's size chart, on a database that already exists
 * (a fresh one gets both from the seed).
 *
 *  - The bibs were listed in one size ("OS"), so the product page had no size
 *    chart and no custom size. The OS variant becomes XS and the other eight
 *    sizes are added at the same price and stock state, so whatever price the
 *    admin has set carries over.
 *  - The men's chart gains Height and Weight columns, added to each existing
 *    row by its size, so any other admin edits to the chart are kept.
 *
 * Safe to run twice: each part runs only if it has not been done.
 *
 *   node bib-sizes.mjs <path to tecbro.db>
 */
import { DatabaseSync } from 'node:sqlite';

const file = process.argv[2];
if (!file) { console.error('usage: node bib-sizes.mjs <path to tecbro.db>'); process.exit(1); }
const db = new DatabaseSync(file);

const SIZES = ['XS', 'S', 'M', 'L', 'XL', '2XL', '3XL', '4XL', '5XL'];
const EXTRA = {
  XS: [`5'3" - 5'5"`, 140], S: [`5'5" - 5'8"`, 165], M: [`5'8" - 5'10"`, 190],
  L: [`5'10" - 6'0"`, 210], XL: [`6'0" - 6'1"`, 240], '2XL': [`6'1" - 6'2"`, 270],
  '3XL': [`6'2" - 6'4"`, 300], '4XL': [`6'4" - 6'5"`, 340], '5XL': [`6'5" - 6'6"`, 370],
};

db.exec('BEGIN');
try {
  // ---- the men's chart
  const row = db.prepare(`SELECT value FROM content WHERE key = 'size.guide'`).get();
  const guide = row ? JSON.parse(row.value) : null;
  const men = guide?.men;
  if (!men?.columns) console.log('chart: no men\'s chart, left alone');
  else if (men.columns.some(c => /^height/i.test(c))) console.log('chart: Height already there, left alone');
  else {
    men.columns = [...men.columns, 'Height', 'Weight (lbs)'];
    men.rows = men.rows.map(r => {
      const size = String(r).split('|')[0].trim();
      const [h, w] = EXTRA[size] || ['', ''];
      return `${r} | ${h} | ${w ? `Up to ${w}` : ''}`;
    });
    db.prepare(`UPDATE content SET value = ?, updated_at = datetime('now') WHERE key = 'size.guide'`).run(JSON.stringify(guide));
    console.log('chart: Height and Weight added');
    men.rows.forEach(r => console.log('   ', r));
  }

  // ---- the bibs
  const p = db.prepare(`SELECT id, sku, sizes FROM products WHERE slug = 'chill-bloc-bib-overalls'`).get();
  const sizes = p ? JSON.parse(p.sizes) : null;
  if (!p) console.log('bibs: not found, left alone');
  else if (!(sizes.length === 1 && sizes[0] === 'OS')) console.log(`bibs: already sized (${sizes.join(', ')}), left alone`);
  else {
    const os = db.prepare(`SELECT * FROM variants WHERE product_id = ? AND size = 'OS'`).all(p.id);
    // as seed.js names them: TB-05-xs-black
    const sku = (size, color) => `${p.sku}-${size.toLowerCase()}-${String(color).toLowerCase().replace(/\s+/g, '-')}`;
    for (const v of os) {
      db.prepare(`UPDATE variants SET size = 'XS', sku = ? WHERE id = ?`).run(sku('XS', v.color), v.id);
      for (const size of SIZES.slice(1)) {
        db.prepare(`INSERT INTO variants (product_id, sku, size, color, price, in_stock) VALUES (?, ?, ?, ?, ?, ?)`)
          .run(p.id, sku(size, v.color), size, v.color, v.price, v.in_stock);
      }
    }
    db.prepare(`UPDATE products SET sizes = ?, updated_at = datetime('now') WHERE id = ?`).run(JSON.stringify(SIZES), p.id);
    console.log(`bibs: OS -> ${SIZES.join(', ')}`);
    for (const v of db.prepare(`SELECT sku, size, color, price, in_stock FROM variants WHERE product_id = ?`).all(p.id)) {
      console.log('   ', v.sku, v.price, v.in_stock ? 'in stock' : 'out of stock');
    }
  }
  db.exec('COMMIT');
} catch (e) {
  db.exec('ROLLBACK');
  throw e;
}
