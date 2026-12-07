/**
 * One-off (8 Dec 2026): the Journal's covers become free-licence photographs
 * from the web that show what each article is about (Pexels, Unsplash), shown
 * whole and landscape at the top of the article. journal-web-covers.json
 * lists, per article, the new picture, the picture it replaces (`was`) and
 * where the photograph came from (site, photographer, licence, page).
 *
 *   node scripts/journal-web-covers.mjs data/tecbro.db                 (dry run)
 *   node scripts/journal-web-covers.mjs data/tecbro.db --write
 *   node scripts/journal-web-covers.mjs data/tecbro.db --undo          (dry run of putting the old pictures back)
 *   node scripts/journal-web-covers.mjs data/tecbro.db --undo --write
 *
 * An article is changed only while its picture is the one expected (`was`
 * going forward, the new one when undoing), so a cover set since in the
 * admin is left alone. Safe to run twice.
 */
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';

const [file, ...flags] = process.argv.slice(2);
if (!file) { console.error('usage: node scripts/journal-web-covers.mjs <db> [--undo] [--write]'); process.exit(1); }
const write = flags.includes('--write'), undo = flags.includes('--undo');
const db = new DatabaseSync(file);
const covers = JSON.parse(readFileSync(new URL('./journal-web-covers.json', import.meta.url), 'utf8'));
const get = db.prepare('SELECT image FROM articles WHERE slug = ?');
const set = db.prepare('UPDATE articles SET image = ? WHERE slug = ?');
let n = 0;
for (const c of covers) {
  const [from, to] = undo ? [c.image, c.was] : [c.was, c.image];
  const row = get.get(c.slug);
  if (!row) { console.log('no such article:', c.slug); continue; }
  if (row.image === to) { console.log('already set:', c.slug); continue; }
  if (row.image !== from) { console.log('has another picture, left:', c.slug, row.image); continue; }
  console.log(write ? 'cover set:' : 'would set cover:', c.slug, '->', to);
  if (write) set.run(to, c.slug);
  n++;
}
console.log(`\n${n} ${write ? 'changed' : 'to change'}${write ? '' : ' (dry run: nothing changed; add --write)'}`);
