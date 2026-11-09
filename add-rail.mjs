/**
 * Puts products on the homepage rail from photos already prepared: each
 * garment's front and side view, background removed, on a hanger, on the
 * rail's 960x1200 canvas, saved in the uploads/rail folder. (The admin's
 * Homepage rail page does the same one garment at a time; this is for a
 * batch.) They go at the end of the rail, shown, linked to their product.
 *
 *   [ { "slug": "chill-bloc-reflective-coveralls", "front": "1794...-r.webp", "side": "1794...-r.webp",
 *       "color": "" } ]                       // color optional: one of the product's, or all
 *
 * Safe to run twice: a garment whose front photo is already on the rail is
 * left alone.
 *
 *   node add-rail.mjs <path to tecbro.db> <path to plan.json>
 */
import { DatabaseSync } from 'node:sqlite';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

const [file, planFile] = process.argv.slice(2);
if (!file || !planFile) { console.error('usage: node add-rail.mjs <tecbro.db> <plan.json>'); process.exit(1); }
const db = new DatabaseSync(file);
const plan = JSON.parse(readFileSync(planFile, 'utf8'));
const RAIL_DIR = resolve(dirname(file), 'uploads', 'rail');

db.exec('BEGIN');
try {
  for (const g of plan) {
    const p = db.prepare('SELECT id FROM products WHERE slug = ?').get(g.slug);
    if (!p) throw new Error(`no product ${g.slug}`);
    for (const f of [g.front, g.side]) if (!existsSync(resolve(RAIL_DIR, f))) throw new Error(`${f} is not in ${RAIL_DIR}`);
    if (db.prepare('SELECT 1 FROM rail_items WHERE front = ?').get(g.front)) {
      console.log(`${g.slug}: already on the rail, left alone`);
      continue;
    }
    const next = (db.prepare('SELECT MAX(position) m FROM rail_items').get().m ?? -1) + 1;
    db.prepare('INSERT INTO rail_items (product_id, color, word, front, side, visible, position) VALUES (?, ?, ?, ?, ?, 1, ?)')
      .run(p.id, g.color || '', '', g.front, g.side, next);
    console.log(`${g.slug}: on the rail at place ${next + 1}`);
  }
  db.exec('COMMIT');
} catch (e) {
  db.exec('ROLLBACK');
  throw e;
}
