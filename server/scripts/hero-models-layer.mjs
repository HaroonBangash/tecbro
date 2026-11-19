/**
 * One-off (19 Nov 2026): gives homepage campaigns 1-4 their models' layer --
 * the cut-out of the people and the "plate" (the photograph with them painted
 * out) -- so HeroSlider can bring the models closer as the mouse moves down
 * the banner or the page scrolls (components/hero/HeroSlide.jsx).
 *
 *   node scripts/hero-models-layer.mjs data/tecbro.db          (dry run)
 *   node scripts/hero-models-layer.mjs data/tecbro.db --write
 *
 * Campaign 5 (the axe) gets none: the man fills the frame and the cut-out
 * was not clean, so that slide zooms its whole photograph instead. The image
 * files are in web/public/img/hero; their names are matched by prefix, so
 * this works whatever hash they carry.
 */
import { DatabaseSync } from 'node:sqlite';
import { readdirSync } from 'node:fs';

const [file, flag] = process.argv.slice(2);
if (!file) { console.error('usage: node scripts/hero-models-layer.mjs <db> [--write]'); process.exit(1); }
const HERO = new URL('../../web/public/img/hero/', import.meta.url);
const names = readdirSync(HERO);
const find = prefix => {
  const f = names.find(n => n.startsWith(prefix));
  if (!f) throw new Error(`no ${prefix}* in web/public/img/hero`);
  return `hero/${f}`;
};

/* the models' middle-bottom in each crop, where the zoom grows from */
const ORIGIN = {
  1: ['51% 90%', '47% 87%'],
  2: ['61% 96%', '42% 96%'],
  3: ['25% 100%', '50% 100%'],
  4: ['65% 100%', '57% 100%'],
};

const db = new DatabaseSync(file);
const row = db.prepare("SELECT value FROM content WHERE key = 'home.heroSlides'").get();
if (!row) { console.error('no home.heroSlides'); process.exit(1); }
const block = JSON.parse(row.value);

const changed = [];
block.slides = block.slides.map(s => {
  const n = Number(String(s.desktopImage || '').match(/hero-(\d)-d-/)?.[1]);
  if (!ORIGIN[n]) return s;
  const next = {
    ...s,
    desktopCutout: find(`hero-${n}-d-cut-`), mobileCutout: find(`hero-${n}-m-cut-`),
    desktopPlate: find(`hero-${n}-d-plate-`), mobilePlate: find(`hero-${n}-m-plate-`),
    cutoutOrigin: ORIGIN[n][0], cutoutOriginMobile: ORIGIN[n][1],
  };
  if (JSON.stringify(next) !== JSON.stringify(s)) changed.push(`${n} ${s.title}`);
  return next;
});

console.log(`${flag === '--write' ? 'Changed' : 'Would change'}: ${changed.join(', ') || 'nothing'}`);
if (flag === '--write' && changed.length) {
  db.prepare("UPDATE content SET value = ?, updated_at = datetime('now') WHERE key = 'home.heroSlides'").run(JSON.stringify(block));
}
