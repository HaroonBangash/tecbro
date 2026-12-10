// Shop by job ("Where do you work?") tile photos, 2026-12-10: worker-led photos with the setting in view.
// Construction = Pexels 32141071 (crew warming at a fire on a winter site); cold storage = Pexels 15061323 (parka);
// logistics = Pexels 4487672 (van and boxes); outdoor = Pexels 19213223 (forestry in snow). All Pexels licence.
// The old photos stay in web/public/img/jobs, so going back is a matter of putting the old names in again.
// node scripts/home-job-images.mjs data/tecbro.db [--write]
import { DatabaseSync } from 'node:sqlite';
const IMAGES = {
  'cold-storage': 'jobs/job-cold-storage-cae05e67.webp',
  construction: 'jobs/job-construction-abb15735.webp',
  logistics: 'jobs/job-logistics-4586295d.webp',
  outdoor: 'jobs/job-outdoor-289e2df8.webp',
};
const db = new DatabaseSync(process.argv[2]);
const row = db.prepare("SELECT value FROM content WHERE key = 'home.shopByJob'").get();
if (!row) { console.log('no home.shopByJob block'); process.exit(1); }
const v = JSON.parse(row.value);
for (const it of v.items || []) {
  if (!IMAGES[it.slug]) { console.log(it.slug, 'kept:', it.image); continue; }
  console.log(it.slug, it.image, '->', IMAGES[it.slug]);
  it.image = IMAGES[it.slug];
}
if (process.argv.includes('--write')) {
  db.prepare("UPDATE content SET value = ?, updated_at = datetime('now') WHERE key = 'home.shopByJob'").run(JSON.stringify(v));
  console.log('written');
}
