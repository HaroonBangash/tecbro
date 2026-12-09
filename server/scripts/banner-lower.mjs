// the first banner's words: "bottom" was shown a little below the middle on computers; that is "lower" now
import { DatabaseSync } from 'node:sqlite';
const db = new DatabaseSync(process.argv[2]);
const write = process.argv.includes('--write');
const row = db.prepare("SELECT value FROM content WHERE key = 'home.heroSlides'").get();
const v = JSON.parse(row.value);
const hits = (v.slides || []).filter(s => s.textY === 'bottom');
console.log('bottom slides:', hits.map(s => s.id).join(', ') || 'none');
for (const s of hits) s.textY = 'lower';
if (write && hits.length) { db.prepare("UPDATE content SET value = ?, updated_at = datetime('now') WHERE key = 'home.heroSlides'").run(JSON.stringify(v)); console.log('written'); }
