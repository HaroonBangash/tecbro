// The numbers band over the reviews (StatsCounter.jsx): put its `home.stats` block in the database, so it is
// editable in admin › Page content. Leaves a block that is already there alone.
import { DatabaseSync } from 'node:sqlite';
const db = new DatabaseSync(process.argv[2]);
const write = process.argv.includes('--write');
const row = db.prepare("SELECT value FROM content WHERE key = 'home.stats'").get();
if (row) { console.log('home.stats already there:', row.value); process.exit(0); }
const value = { items: [
  { figure: '1,000+', label: 'Happy customers' },
  { figure: '4.9', label: 'Average review rating' },
  { figure: '5+', label: 'Years in industry' },
  { figure: '20+', label: 'Cold storage locations' },
] };
console.log('to add:', JSON.stringify(value));
if (write) { db.prepare("INSERT INTO content (key, value, updated_at) VALUES ('home.stats', ?, datetime('now'))").run(JSON.stringify(value)); console.log('written'); }
