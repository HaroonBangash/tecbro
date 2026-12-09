// New Arrivals paging is now set in admin › Product order. Keep the look it had: computers 5 a page and
// the first 10 only (CSS hid the 11th on), phones 4 a page (two by two) and every product.
import { DatabaseSync } from 'node:sqlite';
const db = new DatabaseSync(process.argv[2]);
const write = process.argv.includes('--write');
const row = db.prepare("SELECT value FROM content WHERE key = 'home.newArrivals'").get();
if (!row) { console.log('no home.newArrivals block'); process.exit(0); }
const v = JSON.parse(row.value);
console.log('products:', (v.products || []).length, '| layout now:', JSON.stringify(v.layout ?? null));
if (v.layout) { console.log('layout already set, nothing to do'); process.exit(0); }
v.layout = { desktop: 5, mobile: 4, showDesktop: 10, showMobile: null };
console.log('layout to be:', JSON.stringify(v.layout));
if (write) { db.prepare("UPDATE content SET value = ?, updated_at = datetime('now') WHERE key = 'home.newArrivals'").run(JSON.stringify(v)); console.log('written'); }
