/**
 * Wording for the eleven products of the cost & composition sheet, from the
 * shop (16 Nov 2026, after products-2026-11-16.mjs):
 *
 *  - "nylon Taslan" is called "High Quality Improved Nylon Outer Shell",
 *  - the sheet's inner wadding, which the pages called "Insulation", is called
 *    "Inner lining" (the spec, and the descriptions and features).
 *
 * The percentages stay, in brackets after the shell's name. Only those eleven
 * products are touched; the gloves' and older garments' "Insulation" stays.
 * Safe to run twice. Back up the database first.
 *
 *   node products-2026-11-16b.mjs <path to tecbro.db>
 */
import { DatabaseSync } from 'node:sqlite';

const [file] = process.argv.slice(2);
if (!file) { console.error('usage: node products-2026-11-16b.mjs <tecbro.db>'); process.exit(1); }
const db = new DatabaseSync(file);

const SLUGS = [
  'chill-bloc-fur-collar-coveralls', 'chill-bloc-reflective-coveralls', 'chill-bloc-camo-bib-overalls',
  'chill-bloc-two-tone-bib-overalls', 'chill-bloc-hivis-bib-overalls', 'chill-bloc-hivis-parka',
  'chill-bloc-removable-hood-parka', 'chill-bloc-hivis-orange-jacket', 'chill-bloc-camo-softshell-jacket',
  'chill-bloc-two-tone-work-jacket', 'chill-bloc-hivis-lime-jacket',
];
const SHELL = 'High Quality Improved Nylon Outer Shell';

/* sentences: most particular first */
const PROSE = [
  [/A 100% nylon Taslan shell over (\d+g) polyester insulation/g, `A ${SHELL} (100% nylon) over a $1 polyester inner lining`],
  [/(\d+)% nylon Taslan shell/g, `${SHELL} ($1% nylon)`],
  [/nylon Taslan shell \(([^)]*)\)/g, `${SHELL} ($1)`],
  [/(^|\. )(\d+g) polyester insulation (delivers|keeps)/g, '$1A $2 polyester inner lining $3'],
  [/(^|\. )Polyester insulation delivers/g, '$1A polyester inner lining delivers'],
  [/with (\d+g) polyester insulation/g, 'with a $1 polyester inner lining'],
];
const FEATURES = {
  '100% nylon Taslan shell': SHELL,
  'Nylon Taslan shell': SHELL,
  'Polyester insulation, parachute lining': 'Polyester inner lining, parachute lining',
};
const featureOf = f => FEATURES[f] ?? f.replace(/^(\d+g) polyester insulation$/, '$1 polyester inner lining');
const SHELL_SPEC = {
  '100% nylon Taslan': `${SHELL} (100% nylon)`,
  '98% nylon Taslan, 2% polyester': `${SHELL} (98% nylon, 2% polyester)`,
};

let changed = 0;
db.exec('BEGIN');
try {
  for (const slug of SLUGS) {
    const p = db.prepare('SELECT id, description, features, specs FROM products WHERE slug = ?').get(slug);
    if (!p) throw new Error(`no product ${slug}`);
    const desc = JSON.parse(p.description).map(s => PROSE.reduce((t, [re, to]) => t.replace(re, to), s));
    const feat = JSON.parse(p.features).map(featureOf);
    const specs = JSON.parse(p.specs).map(([l, v]) => [l === 'Insulation' ? 'Inner lining' : l, l === 'Shell' ? SHELL_SPEC[v] ?? v : v]);
    const out = [JSON.stringify(desc), JSON.stringify(feat), JSON.stringify(specs)];
    if (out[0] !== p.description || out[1] !== p.features || out[2] !== p.specs) {
      db.prepare('UPDATE products SET description = ?, features = ?, specs = ? WHERE id = ?').run(...out, p.id);
      changed++;
    }
    const left = out.join(' ').match(/taslan|insulation/gi);
    if (left) throw new Error(`${slug} still says ${left.join(', ')}: ${out.join(' ')}`);
  }
  db.exec('COMMIT');
} catch (e) { db.exec('ROLLBACK'); throw e; }
console.log(`products reworded: ${changed}`);
