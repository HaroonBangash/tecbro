// Returns Policy: "Starting a return" points to the Returns tab in the
// customer's account (returns.js) instead of only an email. The Spanish is in
// src/i18n/es.json. Leaves the page alone if the owner has reworded that line.
// node scripts/returns-policy-account.mjs data/tecbro.db [--write]
import { DatabaseSync } from 'node:sqlite';
const OLD = 'To begin a free return, contact our customer service team at info@tecbro.co with your order number, and we will send you a prepaid return label.';
const NEW = 'To begin a free return, log in and open Returns in your account: choose the order and the items, tell us why, and we will email you a prepaid return label once the request is approved. Ordered without an account? Contact our customer service team at info@tecbro.co with your order number.';
const db = new DatabaseSync(process.argv[2]);
const row = db.prepare("SELECT value FROM content WHERE key = 'page.returns-policy'").get();
if (!row) { console.log('no page.returns-policy row: the seed text is used, nothing to do'); process.exit(0); }
const page = JSON.parse(row.value);
const sec = (page.sections || []).find(s => (s.body || []).includes(OLD) || (s.body || []).includes(NEW));
if (!sec) { console.log('"Starting a return" has been reworded in admin: left as it is'); process.exit(0); }
if (sec.body.includes(NEW)) { console.log('already updated'); process.exit(0); }
sec.body = sec.body.map(p => (p === OLD ? NEW : p));
console.log('to write:', NEW);
if (process.argv.includes('--write')) {
  db.prepare("UPDATE content SET value = ? WHERE key = 'page.returns-policy'").run(JSON.stringify(page));
  console.log('written');
}
