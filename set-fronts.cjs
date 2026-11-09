// Put each new product's framed front view first in its photos (the card's picture).
//   node set-fronts.cjs <tecbro.db> <uploads dir> <dir with <slug>.webp> <plan.json>
// plan: [{ slug, replace: original file it was made from (taken out of the list, so
// the gallery does not show the same photo twice) or null (a crop from a
// back+front pair, which stays) }]. Files are copied in under a content-hash name;
// running it again is harmless (a front already first is left alone).
const { DatabaseSync } = require('node:sqlite');
const { readFileSync, writeFileSync, existsSync } = require('node:fs');
const { createHash } = require('node:crypto');
const { join } = require('node:path');
const [dbFile, uploads, srcDir, planFile] = process.argv.slice(2);
const db = new DatabaseSync(dbFile);
const plan = JSON.parse(readFileSync(planFile, 'utf8'));
for (const { slug, replace, full: given } of plan) {
  const full = given || `chill-bloc-${slug}`;
  const row = db.prepare('SELECT id, images FROM products WHERE slug = ?').get(full);
  if (!row) { console.log(`${slug}: no such product`); continue; }
  const buf = readFileSync(join(srcDir, `${slug}.webp`));
  const name = `${full}-front-${createHash('sha1').update(buf).digest('hex').slice(0, 8)}.webp`;
  if (!existsSync(join(uploads, name))) writeFileSync(join(uploads, name), buf);
  const img = `uploads/${name}`;
  const before = JSON.parse(row.images);
  const after = [img, ...before.filter(i => i !== img && i !== replace && !i.includes(`${full}-front-`))];
  db.prepare("UPDATE products SET images = ?, updated_at = datetime('now') WHERE id = ?").run(JSON.stringify(after), row.id);
  console.log(`${slug}: ${before.length} -> ${after.length} photos, first ${img}${replace ? `, dropped ${replace.split('/').pop()}` : ''}`);
}
