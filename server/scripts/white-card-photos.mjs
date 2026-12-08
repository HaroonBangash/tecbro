/**
 * One-off (8 Dec 2026): the five coveralls whose first photo (the card's
 * thumbnail) was a model on a grey studio backdrop get the same photo cut
 * out onto white and framed like the other card fronts (card-fronts.mjs: a
 * 4:5 white canvas, the figure 84% of its height), so every card in a listing
 * is on white and at one scale. The pairs are in
 * white-card-photos.json: { slug, was (grey photo), image (white photo) }.
 * The white photo takes the grey one's place in the product's photos.
 * Later the same day: the same five products' other studio shots on grey (side,
 * back, second model: 18 photos) cut onto white too, same size, not framed.
 * Close-ups, where the garment fills the frame, have no backdrop and are left.
 *
 *   node scripts/white-card-photos.mjs data/tecbro.db                 (dry run)
 *   node scripts/white-card-photos.mjs data/tecbro.db --write
 *   node scripts/white-card-photos.mjs data/tecbro.db --undo [--write]   (the grey photos back)
 *
 * A product is changed only while its photos still hold the expected one,
 * so a photo changed since in the admin is left alone. Safe to run twice.
 */
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';

const [file, ...flags] = process.argv.slice(2);
if (!file) { console.error('usage: node scripts/white-card-photos.mjs <db> [--undo] [--write]'); process.exit(1); }
const write = flags.includes('--write'), undo = flags.includes('--undo');
const db = new DatabaseSync(file);
const pairs = JSON.parse(readFileSync(new URL('./white-card-photos.json', import.meta.url), 'utf8'));
const get = db.prepare('SELECT id, images FROM products WHERE slug = ?');
const set = db.prepare("UPDATE products SET images = ?, updated_at = datetime('now') WHERE id = ?");
let n = 0;
for (const p of pairs) {
  /* `prior`: the white photo as first put up, before it was framed like the other card fronts (same day) */
  const to = undo ? p.was : p.image;
  const row = get.get(p.slug);
  if (!row) { console.log('no such product:', p.slug); continue; }
  const images = JSON.parse(row.images);
  if (images.includes(to)) { console.log('already set:', p.slug); continue; }
  const from = [p.image, ...(p.prior || []), p.was].find(i => i !== to && images.includes(i));
  if (!from) { console.log('expected photo not there, left:', p.slug); continue; }
  console.log(write ? 'photo set:' : 'would set photo:', p.slug, `(photo ${images.indexOf(from) + 1})`, '->', to);
  if (write) set.run(JSON.stringify(images.map(i => (i === from ? to : i))), row.id);
  n++;
}
console.log(`\n${n} ${write ? 'changed' : 'to change'}${write ? '' : ' (dry run: nothing changed; add --write)'}`);
