/**
 * Session-cookie auth for the admin panel. Sessions live in SQLite so they
 * survive a restart, and the cookie is httpOnly so page scripts cannot read it.
 */
import { randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { db } from './db.js';

const DAY = 24 * 60 * 60 * 1000;
export const SESSION_TTL = 7 * DAY;
export const COOKIE = 'tecbro_admin';

export function login(email, password) {
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(String(email || '').toLowerCase().trim());
  // compare against a dummy hash when the user is absent, so a missing account
  // and a wrong password take the same amount of time
  const hash = user ? user.password : '$2a$10$invalidinvalidinvalidinvalidinvalidinvalidinvalidinvalidin';
  const ok = bcrypt.compareSync(String(password || ''), hash);
  if (!user || !ok) return null;

  const token = randomBytes(32).toString('hex');
  db.prepare('INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)')
    .run(token, user.id, Date.now() + SESSION_TTL);
  return { token, user: { id: user.id, email: user.email, name: user.name } };
}

export function logout(token) {
  if (token) db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
}

export function userFor(token) {
  if (!token) return null;
  const row = db.prepare(`
    SELECT s.expires_at, u.id, u.email, u.name
    FROM sessions s JOIN users u ON u.id = s.user_id
    WHERE s.token = ?
  `).get(token);
  if (!row) return null;
  if (row.expires_at < Date.now()) {
    db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
    return null;
  }
  return { id: row.id, email: row.email, name: row.name };
}

/** Express guard: 401 unless a valid session cookie is present. */
export function requireAdmin(req, res, next) {
  const user = userFor(req.cookies?.[COOKIE]);
  if (!user) return res.status(401).json({ error: 'Not signed in' });
  req.user = user;
  next();
}

export function cookieOptions() {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: SESSION_TTL,
    path: '/',
  };
}

/** Housekeeping, called on boot. */
export function pruneSessions() {
  db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(Date.now());
}
