// home.stats wording (Dec 2026, the owner): "Happy workers" -> "Happy customers", "15+" years -> "5+".
// Changes only entries still reading the old words. node scripts/home-stats-words.mjs data/tecbro.db [--write]
import { DatabaseSync } from 'node:sqlite';
const db = new DatabaseSync(process.argv[2]);
const row = db.prepare("SELECT value FROM content WHERE key = 'home.stats'").get();
if (!row) { console.log('no home.stats block'); process.exit(1); }
const v = JSON.parse(row.value);
for (const it of v.items || []) {
  if (it.label === 'Happy workers') it.label = 'Happy customers';
  if (it.label === 'Years in industry' && it.figure === '15+') it.figure = '5+';
}
console.log('to be:', JSON.stringify(v));
if (process.argv.includes('--write')) { db.prepare("UPDATE content SET value = ?, updated_at = datetime('now') WHERE key = 'home.stats'").run(JSON.stringify(v)); console.log('written'); }
