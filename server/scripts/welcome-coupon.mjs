// The sign-up offer (welcome.js): a coupon WELCOME10, 10% off one order for an
// account holder, applied at checkout by itself. Afterwards it is edited (or
// switched off) in admin › Coupons like any other. Does nothing if a sign-up
// coupon exists already. Needs the server to have run once since Dec 2026
// (the signup_only column).
// node scripts/welcome-coupon.mjs data/tecbro.db [--write]
import { DatabaseSync } from 'node:sqlite';
const db = new DatabaseSync(process.argv[2]);
const cols = db.prepare('PRAGMA table_info(coupons)').all().map(c => c.name);
if (!cols.includes('signup_only')) { console.log('no signup_only column yet: start the server once first'); process.exit(1); }
const have = db.prepare('SELECT code, value, active FROM coupons WHERE signup_only = 1').all();
if (have.length) { console.log('already there:', have); process.exit(0); }
if (db.prepare("SELECT 1 FROM coupons WHERE code = 'WELCOME10'").get()) { console.log('a coupon WELCOME10 exists but is not a sign-up offer: tick it in admin'); process.exit(1); }
console.log('to add: WELCOME10, 10% off, once per account, sign-up offer');
if (process.argv.includes('--write')) {
  db.prepare(`INSERT INTO coupons (code, kind, value, min_order, max_uses, once_per_customer, signup_only, starts_on, ends_on, active, note)
              VALUES ('WELCOME10', 'percent', 10, 0, NULL, 1, 1, '', '', 1, ?)`)
    .run('Sign-up offer: 10% off one order for anyone with an account. Applied at checkout by itself; the gift button offers it. Untick Active to stop the offer.');
  console.log('written');
}
