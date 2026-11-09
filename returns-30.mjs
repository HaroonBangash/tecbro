/**
 * One-off, November 2026: returns go from 60 days to 30, and custom sizes
 * cannot be returned, on a database that already exists (a fresh one gets
 * both from the seed).
 *
 *  - Every "60-day" / "60 days" in the site's text blocks and journal
 *    articles becomes 30. All of them are about returns; check with a dry run.
 *  - The returns policy gains a "Custom sizes" section and an eligibility
 *    line; the FAQ's returns answer and the returns article gain a sentence.
 *
 * Safe to run twice: each part checks whether it is already done.
 *
 *   node returns-30.mjs <path to tecbro.db>            make the changes
 *   node returns-30.mjs <path to tecbro.db> --dry-run  show them only
 */
import { DatabaseSync } from 'node:sqlite';

const [file, flag] = process.argv.slice(2);
if (!file) { console.error('usage: node returns-30.mjs <path to tecbro.db> [--dry-run]'); process.exit(1); }
const DRY = flag === '--dry-run';
const db = new DatabaseSync(file);

const NO_RETURN = 'Custom-size items are made to your measurements and cannot be returned.';
const thirty = s => s
  .replace(/\b60-day\b/g, '30-day')
  .replace(/\b60 days\b/g, '30 days')
  .replace('30-day free returns on every order.', '30-day free returns.');

/** apply fn to every string inside a parsed JSON value */
const walk = (v, fn) => typeof v === 'string' ? fn(v)
  : Array.isArray(v) ? v.map(x => walk(x, fn))
  : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x, fn)]))
  : v;

const log = [];
db.exec('BEGIN');
try {
  // ---- 60 -> 30, everywhere in the text blocks
  for (const { key, value } of db.prepare('SELECT key, value FROM content').all()) {
    let v = walk(JSON.parse(value), thirty);

    if (key === 'page.returns-policy') {
      const email = (value.match(/[\w.+-]+@[\w-]+\.[\w.]+/) || [])[0];
      const elig = v.sections?.find(s => /eligib/i.test(s.heading));
      if (elig?.list && !elig.list.some(l => /custom/i.test(l))) {
        elig.list.push('The item was not made to custom measurements');
      }
      if (!v.sections?.some(s => /custom/i.test(s.heading))) {
        const at = v.sections.indexOf(elig) + 1;
        v.sections.splice(at, 0, {
          heading: 'Custom sizes',
          body: [
            'Items ordered in a custom size are made to your own measurements, for you alone, so they cannot be returned or exchanged. Please check your measurements carefully before you order.',
            `If a custom item arrives damaged or defective, contact our customer service team${email ? ` at ${email}` : ''} and we will put it right.`,
          ],
        });
      }
      v.updated = 'November 9, 2026';
    }

    if (key === 'faq.groups') {
      for (const g of v.groups || []) for (const item of g.items || []) {
        if (/returns policy/i.test(item.q) && !/custom/i.test(item.a)) item.a = `${item.a} ${NO_RETURN}`;
      }
    }

    const next = JSON.stringify(v);
    if (next !== JSON.stringify(JSON.parse(value))) {
      log.push(`content ${key}`);
      if (!DRY) db.prepare(`UPDATE content SET value = ?, updated_at = datetime('now') WHERE key = ?`).run(next, key);
    }
  }

  // ---- the journal
  for (const a of db.prepare('SELECT id, slug, excerpt, body FROM articles').all()) {
    const body = walk(JSON.parse(a.body), thirty);
    if (a.slug === 'ordering-shipping-and-returns') {
      const p = body.find(b => b.type === 'text' && /days from shipment to return/i.test(b.text));
      if (p && !/custom/i.test(p.text)) p.text = `${p.text} ${NO_RETURN}`;
    }
    const excerpt = thirty(a.excerpt);
    if (JSON.stringify(body) !== JSON.stringify(JSON.parse(a.body)) || excerpt !== a.excerpt) {
      log.push(`article ${a.slug}`);
      if (!DRY) db.prepare('UPDATE articles SET body = ?, excerpt = ? WHERE id = ?').run(JSON.stringify(body), excerpt, a.id);
    }
  }
  db.exec(DRY ? 'ROLLBACK' : 'COMMIT');
} catch (e) {
  db.exec('ROLLBACK');
  throw e;
}
console.log(log.length ? `${DRY ? 'would change' : 'changed'}:\n  ${log.join('\n  ')}` : 'nothing to change');
