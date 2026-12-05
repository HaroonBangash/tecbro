/**
 * The keys for "Continue with Google / Facebook / Apple" (routes/account.js
 * does the sign-in itself). They are pasted in the admin (Customer sign-in)
 * and kept in server/data/signin.json (mode 600, never committed); the
 * server's environment is still read as a fallback:
 *   GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET
 *   FACEBOOK_APP_ID, FACEBOOK_APP_SECRET
 *   APPLE_CLIENT_ID (the Services ID), APPLE_TEAM_ID, APPLE_KEY_ID, APPLE_PRIVATE_KEY
 *
 * Keys are checked with the provider before they are kept: each token
 * endpoint is asked to trade a made-up code, and a provider that knows the
 * app says "bad code" (invalid_grant) where one that does not says
 * "unknown app" (invalid_client). Secrets never go back to the browser,
 * only their last four characters.
 *
 *   GET    /api/admin/signin            each provider: on, its IDs, the secret's end
 *   PUT    /api/admin/signin/:provider  { ...keys } -- checked, then kept
 *   DELETE /api/admin/signin/:provider  forget them (the button disappears)
 */
import { Router } from 'express';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createPrivateKey, randomBytes, sign } from 'node:crypto';
import { DATA_DIR } from './db.js';
import { requireAdmin } from './auth.js';

const FILE = resolve(DATA_DIR, 'signin.json');

export const site = () => (process.env.PUBLIC_WEB_URL || process.env.WEB_ORIGIN || 'http://127.0.0.1:3000').replace(/\/$/, '');
export const callbackUrl = p => `${site()}/api/auth/${p}/callback`;

/* The providers' addresses. OAUTH_TEST_BASE (local tests only) sends them
   all to a stand-in instead: <base>/<provider>/<name>. Facebook's are
   unversioned, so they follow the app's own API version and never expire. */
const REAL = {
  google: { auth: 'https://accounts.google.com/o/oauth2/v2/auth', token: 'https://oauth2.googleapis.com/token' },
  facebook: { auth: 'https://www.facebook.com/dialog/oauth', token: 'https://graph.facebook.com/oauth/access_token', graph: 'https://graph.facebook.com' },
  apple: { auth: 'https://appleid.apple.com/auth/authorize', token: 'https://appleid.apple.com/auth/token' },
};
export const endpoint = (p, name) => process.env.OAUTH_TEST_BASE
  ? `${process.env.OAUTH_TEST_BASE.replace(/\/$/, '')}/${p}/${name}` : REAL[p][name];

/* what each provider needs; secret: never shown again */
const FIELDS = {
  google: [['clientId', 'GOOGLE_CLIENT_ID'], ['clientSecret', 'GOOGLE_CLIENT_SECRET', true]],
  facebook: [['appId', 'FACEBOOK_APP_ID'], ['appSecret', 'FACEBOOK_APP_SECRET', true]],
  apple: [['clientId', 'APPLE_CLIENT_ID'], ['teamId', 'APPLE_TEAM_ID'], ['keyId', 'APPLE_KEY_ID'], ['privateKey', 'APPLE_PRIVATE_KEY', true]],
};
export const PROVIDER_NAMES = Object.keys(FIELDS);

/* ------------------------------------------------------------- settings */
function read() {
  try { return existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf8')) : {}; } catch { return {}; }
}
function write(s) { writeFileSync(FILE, JSON.stringify(s, null, 2), { mode: 0o600 }); }

/** the keys in use for one provider: the admin's, else the environment's */
export function keysFor(p) {
  const saved = read()[p];
  if (saved && FIELDS[p].every(([k]) => saved[k])) return { ...saved, source: 'admin' };
  const fromEnv = Object.fromEntries(FIELDS[p].map(([k, e]) => [k, process.env[e] || '']));
  if (p === 'apple') fromEnv.privateKey = fromEnv.privateKey.replace(/\\n/g, '\n');
  return { ...fromEnv, source: FIELDS[p].every(([k]) => fromEnv[k]) ? 'env' : '' };
}
export const providerOn = p => !!FIELDS[p] && !!keysFor(p).source;

/** what the admin sees: the IDs (public anyway), only the end of a secret */
export function signinSettings() {
  const saved = read();
  return Object.fromEntries(PROVIDER_NAMES.map(p => {
    const k = keysFor(p);
    const out = { on: !!k.source, source: k.source, callback: callbackUrl(p), checkedAt: saved[p]?.checkedAt || null, app: saved[p]?.app || '' };
    for (const [f, , secret] of FIELDS[p]) {
      out[f] = !k.source ? '' : secret ? (f === 'privateKey' ? 'saved' : `…${k[f].slice(-4)}`) : k[f];
    }
    return [p, out];
  }));
}

/* Apple's client secret: a JWT signed with the .p8 key, valid five minutes */
export function appleSecret(k = keysFor('apple')) {
  const now = Math.floor(Date.now() / 1000);
  const enc = o => Buffer.from(JSON.stringify(o)).toString('base64url');
  const head = enc({ alg: 'ES256', kid: k.keyId });
  const body = enc({ iss: k.teamId, iat: now, exp: now + 300, aud: 'https://appleid.apple.com', sub: k.clientId });
  const key = createPrivateKey(k.privateKey);
  const sig = sign('sha256', Buffer.from(`${head}.${body}`), { key, dsaEncoding: 'ieee-p1363' }).toString('base64url');
  return `${head}.${body}.${sig}`;
}

export const form = o => ({ method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
  body: new URLSearchParams(o), signal: AbortSignal.timeout(10000) });

/* -------------------------------------------------------------- checking */
const clean = v => String(v ?? '').trim();

/** tidy what was pasted, or say what is wrong with it */
function tidy(p, body) {
  const k = {};
  for (const [f] of FIELDS[p]) k[f] = clean(body[f]);
  if (p === 'google') {
    if (!/^[\w-]+\.apps\.googleusercontent\.com$/.test(k.clientId)) throw new Error('The Client ID ends in .apps.googleusercontent.com. Copy it again from the Google Cloud console.');
    if (k.clientSecret.length < 10) throw new Error('Paste the Client secret too (it usually starts GOCSPX-).');
  }
  if (p === 'facebook') {
    if (!/^\d{5,20}$/.test(k.appId)) throw new Error('The App ID is a long number, shown at the top of the app in Meta for Developers.');
    if (!/^[0-9a-f]{32}$/i.test(k.appSecret)) throw new Error('The App secret is 32 letters and numbers (App settings › Basic › App secret › Show).');
  }
  if (p === 'apple') {
    if (!/^[\w.-]{3,}$/.test(k.clientId) || !k.clientId.includes('.')) throw new Error('The Services ID looks like co.tecbro.signin (the identifier of the Services ID, not the App ID).');
    if (!/^[A-Z0-9]{10}$/.test(k.teamId)) throw new Error('The Team ID is 10 letters and numbers, shown top right in the Apple developer account.');
    if (!/^[A-Z0-9]{10}$/.test(k.keyId)) throw new Error('The Key ID is 10 letters and numbers, shown next to the key under Keys.');
    k.privateKey = k.privateKey.replace(/\\n/g, '\n').replace(/\r/g, '');
    if (!/-----BEGIN PRIVATE KEY-----[\s\S]+-----END PRIVATE KEY-----/.test(k.privateKey)) throw new Error('Choose the .p8 key file Apple let you download once (AuthKey_XXXXXXXXXX.p8).');
    try { createPrivateKey(k.privateKey); } catch { throw new Error('That .p8 file could not be read as a key. Choose the file exactly as Apple downloaded it.'); }
  }
  return k;
}

async function ask(url, init) {
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(10000), ...init });
    return await r.json().catch(() => ({}));
  } catch {
    throw new Error('Could not reach the provider to check the keys. Please try again in a minute.');
  }
}

/** does the provider know these keys? returns { app } (a name to show) or throws */
const CHECK = {
  async google(k) {
    const r = await ask(endpoint('google', 'token'), form({ code: 'tecbro-key-check', client_id: k.clientId,
      client_secret: k.clientSecret, redirect_uri: callbackUrl('google'), grant_type: 'authorization_code' }));
    if (r.error === 'invalid_client' || r.error === 'unauthorized_client') {
      throw new Error(/not found/i.test(r.error_description || '')
        ? 'Google does not know that Client ID. Check it was copied whole.'
        : 'Google did not accept that Client secret. Copy it again (or make a new one) in the Google Cloud console.');
    }
    if (r.error !== 'invalid_grant') throw new Error(`Google answered unexpectedly (${r.error || 'no error'}). Please try again.`);
    return { app: '' };
  },
  async facebook(k) {
    const r = await ask(`${endpoint('facebook', 'token')}?${new URLSearchParams({
      client_id: k.appId, client_secret: k.appSecret, grant_type: 'client_credentials' })}`);
    if (!r.access_token) throw new Error('Facebook did not accept that App ID and App secret together. Copy both again from App settings › Basic.');
    const app = await ask(`${endpoint('facebook', 'graph')}/${k.appId}?${new URLSearchParams({ fields: 'name', access_token: r.access_token })}`)
      .catch(() => ({}));
    return { app: app.name || '' };
  },
  async apple(k) {
    /* Apple looks at the code's shape before the keys (a code like "x" is
       "bad code" even for keys it has never seen), so the made-up code is
       shaped like a real one; then unknown keys are invalid_client */
    const code = `c${randomBytes(16).toString('hex')}.0.tbro.${randomBytes(16).toString('base64url')}`;
    const r = await ask(endpoint('apple', 'token'), form({ client_id: k.clientId, client_secret: appleSecret(k),
      code, grant_type: 'authorization_code', redirect_uri: callbackUrl('apple') }));
    if (r.error === 'invalid_client') throw new Error('Apple did not accept these together. Check the Services ID, Team ID and Key ID belong to the same account as the .p8 key, and that the key has Sign in with Apple ticked.');
    if (r.error !== 'invalid_grant') throw new Error(`Apple answered unexpectedly (${r.error || 'no error'}). Please try again.`);
    return { app: '' };
  },
};

export async function saveProvider(p, body) {
  if (!FIELDS[p]) throw new Error('Unknown provider');
  const k = tidy(p, body || {});
  const { app } = await CHECK[p](k);
  const s = read();
  s[p] = { ...k, app, checkedAt: new Date().toISOString() };
  write(s);
  return signinSettings();
}

export function forgetProvider(p) {
  const s = read();
  delete s[p];
  write(s);
  return signinSettings();
}

/* ---------------------------------------------------------------- admin */
export const signinAdminRouter = Router();
signinAdminRouter.use(requireAdmin);
signinAdminRouter.get('/', (req, res) => { res.set('Cache-Control', 'no-store'); res.json(signinSettings()); });
signinAdminRouter.put('/:provider', async (req, res) => {
  try { res.json(await saveProvider(req.params.provider, req.body)); }
  catch (err) { res.status(400).json({ error: err.message }); }
});
signinAdminRouter.delete('/:provider', (req, res) => {
  if (!FIELDS[req.params.provider]) return res.status(404).json({ error: 'Unknown provider' });
  res.json(forgetProvider(req.params.provider));
});
