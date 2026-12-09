// Custom sizes: from a fixed total per product (custom_price) to an extra on top of the largest size's
// price (custom_extra, shown "Custom size · +$70"), Dec 2026. Each total becomes total minus the dearest
// size, so every custom size costs what it did. Dry run unless --write.
//   node scripts/custom-extra.mjs data/tecbro.db [--write]
import { DatabaseSync } from 'node:sqlite';
const db = new DatabaseSync(process.argv[2]);
const write = process.argv.includes('--write');
if (!db.prepare("SELECT 1 FROM pragma_table_info('products') WHERE name = 'custom_extra'").get()) {
  console.log('adding the custom_extra column');
  if (write) db.exec('ALTER TABLE products ADD COLUMN custom_extra REAL');
}
const rows = db.prepare(`
  SELECT p.id, p.slug, p.custom_price,
         (SELECT MAX(price) FROM variants WHERE product_id = p.id) AS top,
         (SELECT COUNT(DISTINCT color) FROM variants v WHERE v.product_id = p.id
            AND v.price = (SELECT MAX(price) FROM variants WHERE product_id = p.id AND color IS v.color)) AS colours,
         (SELECT COUNT(DISTINCT m) FROM (SELECT MAX(price) AS m FROM variants WHERE product_id = p.id GROUP BY color)) AS tops
  FROM products p WHERE p.custom_price > 0`).all();
if (!rows.length) { console.log('no fixed custom prices: nothing to do'); process.exit(0); }
for (const r of rows) {
  const extra = Math.round((r.custom_price - r.top) * 100) / 100;
  const note = extra < 0 ? '  ! the fixed price was below the largest size: no extra, custom costs the largest size'
    : r.tops > 1 ? '  ! colours have different top prices: extra measured from the dearest' : '';
  console.log(`${r.slug}: custom $${r.custom_price}, largest size $${r.top} -> +$${Math.max(0, extra)}${note}`);
  if (write) db.prepare('UPDATE products SET custom_extra = ?, custom_price = NULL WHERE id = ?').run(extra > 0 ? extra : null, r.id);
}
console.log(write ? `written: ${rows.length} products` : `dry run: ${rows.length} products (add --write)`);
