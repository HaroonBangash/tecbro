// Homepage content, Nov 10: the sale banner at the top (home.heroSlides.use = "sale";
// "campaign" brings the slides back) and a 12th New Arrival for three pages of four.
//   node set-home.cjs <tecbro.db>
const { DatabaseSync } = require('node:sqlite');
const db = new DatabaseSync(process.argv[2]);
const get = k => JSON.parse(db.prepare('SELECT value FROM content WHERE key = ?').get(k).value);
const put = (k, v) => db.prepare("UPDATE content SET value = ?, updated_at = datetime('now') WHERE key = ?").run(JSON.stringify(v), k);
const hero = get('home.heroSlides'); hero.use = 'sale'; put('home.heroSlides', hero);
const arr = get('home.newArrivals');
if (!arr.products.includes('chill-bloc-coveralls-without-hood')) arr.products.push('chill-bloc-coveralls-without-hood');
put('home.newArrivals', arr);
console.log('hero use:', hero.use, '| slides kept:', hero.slides.length, '| new arrivals:', arr.products.length);
