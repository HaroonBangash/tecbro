// The counting numbers (home.stats) in the reviews band, in place of the rating line ("on"), or in their own
// white section over it ("off"). The same as ticking "Show In Reviews Band" in admin › Page content › home.stats.
// node scripts/home-stats-band.mjs data/tecbro.db on|off [--write]
import { DatabaseSync } from 'node:sqlite';
const db = new DatabaseSync(process.argv[2]);
const on = process.argv[3] === 'on';
if (!['on', 'off'].includes(process.argv[3])) { console.log('say on or off'); process.exit(1); }
const row = db.prepare("SELECT value FROM content WHERE key = 'home.stats'").get();
if (!row) { console.log('no home.stats block (run home-stats.mjs first)'); process.exit(1); }
const v = JSON.parse(row.value);
console.log('now:', v.showInReviewsBand === true ? 'in the reviews band' : 'own section', '-> to be:', on ? 'in the reviews band' : 'own section');
v.showInReviewsBand = on;
if (process.argv.includes('--write')) { db.prepare("UPDATE content SET value = ?, updated_at = datetime('now') WHERE key = 'home.stats'").run(JSON.stringify(v)); console.log('written'); }
