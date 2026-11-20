/**
 * One-off (20 Nov 2026): the homepage sale band shows the shop's finished
 * poster ("Tecbro Outerwear Collection") -- wide on a computer, tall on a
 * phone -- with only a small "Up to 20% off · Shop the sale" button
 * (components/SaleBanner.jsx). The band's other words stay in home.sale (the
 * headline is still read out to screen readers); removing posterDesktop
 * brings the old band back.
 *
 *   node scripts/sale-poster.mjs data/tecbro.db          (dry run)
 *   node scripts/sale-poster.mjs data/tecbro.db --write
 */
import { DatabaseSync } from 'node:sqlite';
import { readdirSync } from 'node:fs';

const [file, flag] = process.argv.slice(2);
if (!file) { console.error('usage: node scripts/sale-poster.mjs <db> [--write]'); process.exit(1); }
const names = readdirSync(new URL('../../web/public/img/art/', import.meta.url));
const find = p => { const f = names.find(n => n.startsWith(p)); if (!f) throw new Error(`no ${p}*`); return `art/${f}`; };

const db = new DatabaseSync(file);
const row = db.prepare("SELECT value FROM content WHERE key = 'home.sale'").get();
if (!row) { console.error('no home.sale'); process.exit(1); }
const before = JSON.parse(row.value);
const after = { ...before, posterDesktop: find('sale-poster-d-'), posterMobile: find('sale-poster-m-'), ctaHref: '/shop?sale=1' };
const changed = JSON.stringify(after) !== JSON.stringify(before);
console.log(`${flag === '--write' ? 'Changed' : 'Would change'}: ${changed ? JSON.stringify({ posterDesktop: after.posterDesktop, posterMobile: after.posterMobile, ctaHref: after.ctaHref }) : 'nothing'}`);
if (flag === '--write' && changed) {
  db.prepare("UPDATE content SET value = ?, updated_at = datetime('now') WHERE key = 'home.sale'").run(JSON.stringify(after));
}
