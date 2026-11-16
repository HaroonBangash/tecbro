/**
 * Puts the rail's front photos that have no hanger on one (server/src/hanger.js),
 * as the admin's upload now does: for photos uploaded before it did.
 * Each is saved as a new file and the garment points to it; the old file is
 * kept beside it. Photos with a hanger already are left alone, so it is safe
 * to run twice.
 *
 *   node hang-rail.mjs <path to tecbro.db>        (run from the repo root)
 */
import { DatabaseSync } from 'node:sqlite';
import { randomBytes } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { onHanger } from './server/src/hanger.js';

const [file] = process.argv.slice(2);
if (!file) { console.error('usage: node hang-rail.mjs <tecbro.db>'); process.exit(1); }
const db = new DatabaseSync(file);
const RAIL_DIR = resolve(dirname(file), 'uploads', 'rail');

for (const r of db.prepare('SELECT id, front FROM rail_items ORDER BY position').all()) {
  const { buffer, added } = await onHanger(readFileSync(resolve(RAIL_DIR, r.front)));
  if (!added) { console.log(`#${r.id} ${r.front}: on a hanger already`); continue; }
  const name = `${Date.now()}-${randomBytes(6).toString('hex')}-h.webp`;
  writeFileSync(resolve(RAIL_DIR, name), buffer);
  db.prepare('UPDATE rail_items SET front = ? WHERE id = ?').run(name, r.id);
  console.log(`#${r.id} ${r.front}: put on a hanger -> ${name}`);
}
