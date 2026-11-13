/**
 * Shoppers' accounts: sign-up and log-in with a password, or through Google,
 * Facebook or Apple (routes/account.js), and the session that keeps them
 * signed in. Kept apart from auth.js, which is the admin's: a shopper's
 * session can never open the admin, and the other way round.
 *
 * Sessions are random tokens in an httpOnly cookie, stored in SQLite so they
 * survive a restart. Passwords are bcrypt hashes.
 */
import { randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { db } from './db.js';

const DAY = 24 * 60 * 60 * 1000;
export const CUSTOMER_TTL = 30 * DAY;
export const CUSTOMER_COOKIE = 'tecbro_customer';
const DUMMY = '$2a$10$invalidinvalidinvalidinvalidinvalidinvalidinvalidinvalidin';

export const normalEmail = e => String(e || '').trim().toLowerCase();
export const isEmail = e => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e);
export const PROVIDERS = ['google', 'facebook', 'apple'];

const shape = c => c && ({
  id: c.id, email: c.email, name: c.name, verified: !!c.email_verified,
  hasPassword: !!c.password,
  linked: PROVIDERS.filter(p => c[`${p}_id`]),
});

export function startSession(customerId) {
  const token = randomBytes(32).toString('hex');
  db.prepare('INSERT INTO customer_sessions (token, customer_id, expires_at) VALUES (?, ?, ?)')
    .run(token, customerId, Date.now() + CUSTOMER_TTL);
  // tidy up while we are here: expired sessions are never used again
  db.prepare('DELETE FROM customer_sessions WHERE expires_at < ?').run(Date.now());
  return token;
}

export function endSession(token) {
  if (token) db.prepare('DELETE FROM customer_sessions WHERE token = ?').run(token);
}

export function customerFor(token) {
  if (!token) return null;
  const row = db.prepare(`
    SELECT s.expires_at, c.* FROM customer_sessions s JOIN customers c ON c.id = s.customer_id WHERE s.token = ?
  `).get(token);
  if (!row) return null;
  if (row.expires_at < Date.now()) { endSession(token); return null; }
  return shape(row);
}

/** a new account with a password; { error } when it cannot be made */
export function register({ name, email, password }) {
  const e = normalEmail(email);
  const existing = db.prepare('SELECT * FROM customers WHERE email = ?').get(e);
  if (existing) {
    const via = PROVIDERS.filter(p => existing[`${p}_id`]);
    return { error: existing.password || !via.length
      ? 'An account with this email already exists. Log in instead.'
      : `This email is already signed up through ${via.map(cap).join(' and ')}. Continue with ${cap(via[0])} instead.` };
  }
  const info = db.prepare('INSERT INTO customers (email, name, password) VALUES (?, ?, ?)')
    .run(e, String(name).trim().slice(0, 120), bcrypt.hashSync(String(password), 10));
  return { customer: shape(db.prepare('SELECT * FROM customers WHERE id = ?').get(Number(info.lastInsertRowid))) };
}

/** a customer for an email and password, or null; the same time taken either way */
export function checkPassword(email, password) {
  const c = db.prepare('SELECT * FROM customers WHERE email = ?').get(normalEmail(email));
  const ok = bcrypt.compareSync(String(password || ''), c?.password || DUMMY);
  return c && c.password && ok ? shape(c) : null;
}

/**
 * A new password. With one already set, the current one has to be given; an
 * account made through Google, Facebook or Apple can add one. Every other
 * session is signed out, so a password changed because it leaked shuts out
 * whoever had it.
 *   { ok: true } | { error: { field: message } }
 */
export function changePassword(customerId, current, next, keepToken) {
  const c = db.prepare('SELECT * FROM customers WHERE id = ?').get(customerId);
  if (!c) return { error: { form: 'Not signed in' } };
  if (c.password && !bcrypt.compareSync(String(current || ''), c.password)) return { error: { current: 'That is not your current password.' } };
  const p = String(next || '');
  if (p.length < 8) return { error: { password: 'Use at least 8 characters.' } };
  if (p.length > 200) return { error: { password: 'That password is too long.' } };
  db.prepare('UPDATE customers SET password = ? WHERE id = ?').run(bcrypt.hashSync(p, 10), customerId);
  db.prepare('DELETE FROM customer_sessions WHERE customer_id = ? AND token != ?').run(customerId, String(keepToken || ''));
  return { ok: true };
}

/**
 * The account for someone Google, Facebook or Apple has just vouched for.
 *
 * Found by that provider's id; failing that, by email, and the provider is
 * linked to it; failing that, a new account. When the provider confirms the
 * address and the account it lands on had an unconfirmed one, the account's
 * password is removed: anyone could have typed this address into the sign-up
 * form before its owner arrived, and the password they chose must not keep
 * working on an account that has now been shown to be someone else's.
 */
export function socialLogin(provider, { id, email, name, verified }) {
  const col = `${provider}_id`;
  const byId = db.prepare(`SELECT * FROM customers WHERE ${col} = ?`).get(String(id));
  if (byId) return shape(byId);
  const e = normalEmail(email);
  if (!e) return null;
  const byEmail = db.prepare('SELECT * FROM customers WHERE email = ?').get(e);
  if (byEmail) {
    if (!verified) return null;            // never link on an address the provider has not confirmed
    const dropPassword = !byEmail.email_verified && byEmail.password;
    db.prepare(`UPDATE customers SET ${col} = ?, email_verified = 1${dropPassword ? ', password = NULL' : ''}${byEmail.name ? '' : ', name = ?'} WHERE id = ?`)
      .run(...[String(id), ...(byEmail.name ? [] : [String(name || '').slice(0, 120)]), byEmail.id]);
    return shape(db.prepare('SELECT * FROM customers WHERE id = ?').get(byEmail.id));
  }
  const info = db.prepare(`INSERT INTO customers (email, name, email_verified, ${col}) VALUES (?, ?, ?, ?)`)
    .run(e, String(name || '').slice(0, 120), verified ? 1 : 0, String(id));
  return shape(db.prepare('SELECT * FROM customers WHERE id = ?').get(Number(info.lastInsertRowid)));
}

/**
 * The customer's orders: those placed while signed in, and -- only where the
 * address has been confirmed by Google, Facebook or Apple -- those placed as a
 * guest with the same email. An unconfirmed address shows only its own
 * signed-in orders, or signing up with a stranger's email would show theirs.
 */
export function ordersFor(customer) {
  const rows = customer.verified
    ? db.prepare('SELECT * FROM orders WHERE customer_id = ? OR lower(email) = ? ORDER BY created_at DESC LIMIT 100').all(customer.id, customer.email)
    : db.prepare('SELECT * FROM orders WHERE customer_id = ? ORDER BY created_at DESC LIMIT 100').all(customer.id);
  return rows.map(o => {
    let items = [];
    try { items = JSON.parse(o.items); } catch { /* none */ }
    return { reference: o.reference, createdAt: o.created_at, status: o.status, total: o.total,
             count: items.reduce((n, i) => n + (Number(i.quantity) || 0), 0) };
  });
}

export function cookieOptions() {
  return { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', maxAge: CUSTOMER_TTL, path: '/' };
}

const cap = s => s.charAt(0).toUpperCase() + s.slice(1);

/* Too many wrong passwords: at most 10 tries per email and 30 per address in
   15 minutes, so a password cannot be guessed by brute force. In memory: a
   restart forgets, which errs on the side of letting people in. */
const tries = new Map();
const WINDOW = 15 * 60 * 1000;
export function tooManyTries(keys) {
  const now = Date.now();
  return keys.some(([k, limit]) => (tries.get(k) || []).filter(t => now - t < WINDOW).length >= limit);
}
export function noteFailure(keys) {
  const now = Date.now();
  for (const [k] of keys) tries.set(k, [...(tries.get(k) || []).filter(t => now - t < WINDOW), now]);
  if (tries.size > 5000) for (const [k, v] of tries) if (!v.some(t => now - t < WINDOW)) tries.delete(k);
}
