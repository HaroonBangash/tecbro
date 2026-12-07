/**
 * One-off (7 Dec 2026, Journal redesign): the 18 articles whose picture was a
 * product cut-out get a photograph (web/public/img/journal/photos), listed in
 * journal-covers.json. An article whose picture is already a Journal
 * photograph is left as it is.
 *
 *   node scripts/journal-covers.mjs data/tecbro.db          (dry run)
 *   node scripts/journal-covers.mjs data/tecbro.db --write
 */
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';

const [file, flag] = process.argv.slice(2);
if (!file) { console.error('usage: node scripts/journal-covers.mjs <db> [--write]'); process.exit(1); }
const write = flag === '--write';
const db = new DatabaseSync(file);
const covers = JSON.parse(readFileSync(new URL('./journal-covers.json', import.meta.url), 'utf8'));
const get = db.prepare('SELECT image FROM articles WHERE slug = ?');
const set = db.prepare('UPDATE articles SET image = ? WHERE slug = ?');
for (const [slug, image] of Object.entries(covers)) {
  const row = get.get(slug);
  if (!row) { console.log('no such article:', slug); continue; }
  if (row.image === image) { console.log('already set:', slug); continue; }
  /* an earlier cover of ours (journal/photos/<slug>-<hash>) may be replaced; any other photograph is left */
  if (row.image.startsWith('journal/photos/') && !row.image.startsWith(`journal/photos/${slug}-`)) { console.log('has its own photograph, left:', slug); continue; }
  console.log(write ? 'cover set:' : 'would set cover:', slug, '<-', row.image);
  if (write) set.run(image, slug);
}
if (!write) console.log('\n(dry run: nothing changed; add --write)');
