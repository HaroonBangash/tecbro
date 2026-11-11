/**
 * Shoppers' accounts over HTTP (logic in customers.js):
 *
 *   POST /api/account/register   { name, email, password }
 *   POST /api/account/login      { email, password }
 *   POST /api/account/logout
 *   GET  /api/account/me         { customer } -- null when signed out
 *   GET  /api/account/orders
 *
 * and signing in through Google, Facebook or Apple with OAuth 2.0 / OpenID
 * Connect (authorization-code flow, done here on the server, so no secret
 * reaches the browser):
 *
 *   GET  /api/auth/providers            which of the three are set up
 *   GET  /api/auth/:provider?next=/...  off to the provider
 *   GET|POST /api/auth/:provider/callback   back again (Apple POSTs)
 *
 * Each provider is switched on by its keys in the server's environment:
 *   GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET
 *   FACEBOOK_APP_ID, FACEBOOK_APP_SECRET
 *   APPLE_CLIENT_ID (the Services ID), APPLE_TEAM_ID, APPLE_KEY_ID,
 *   APPLE_PRIVATE_KEY (the .p8 key's contents; "\n" for line breaks)
 * and each provider is given this redirect address:
 *   <PUBLIC_WEB_URL>/api/auth/<google|facebook|apple>/callback
 */
import { Router, urlencoded } from 'express';
import { createPrivateKey, randomBytes, sign } from 'node:crypto';
import {
  CUSTOMER_COOKIE, PROVIDERS, checkPassword, cookieOptions, customerFor, endSession, isEmail,
  noteFailure, normalEmail, ordersFor, register, socialLogin, startSession, tooManyTries,
} from '../customers.js';

export const accountRouter = Router();

const site = () => (process.env.PUBLIC_WEB_URL || process.env.WEB_ORIGIN || 'http://127.0.0.1:3000').replace(/\/$/, '');
const ipOf = req => String(req.headers['x-forwarded-for'] || req.ip || '').split(',')[0].trim();
const signIn = (res, customer) => res.cookie(CUSTOMER_COOKIE, startSession(customer.id), cookieOptions());
/* only somewhere on this site, never an address elsewhere */
const safeNext = n => (typeof n === 'string' && /^\/(?!\/)[\w\-./?=&%]*$/.test(n) ? n : '/account');

/* ------------------------------------------------------------ password */
accountRouter.post('/account/register', (req, res) => {
  const { name, email, password } = req.body || {};
  const errors = {};
  if (!String(name || '').trim()) errors.name = 'Please enter your name.';
  if (!isEmail(normalEmail(email))) errors.email = 'Please enter a valid email address.';
  if (String(password || '').length < 8) errors.password = 'Use at least 8 characters.';
  else if (String(password).length > 200) errors.password = 'That password is too long.';
  if (Object.keys(errors).length) return res.status(400).json({ errors });

  const out = register({ name, email, password });
  if (out.error) return res.status(409).json({ errors: { email: out.error } });
  signIn(res, out.customer).status(201).json({ customer: out.customer });
});

accountRouter.post('/account/login', (req, res) => {
  const { email, password } = req.body || {};
  const keys = [[`e:${normalEmail(email)}`, 10], [`ip:${ipOf(req)}`, 30]];
  if (tooManyTries(keys)) {
    return res.status(429).json({ errors: { form: 'Too many attempts. Please wait 15 minutes and try again.' } });
  }
  const customer = checkPassword(email, password);
  if (!customer) {
    noteFailure(keys);
    return res.status(401).json({ errors: { form: 'That email and password do not match an account.' } });
  }
  signIn(res, customer).json({ customer });
});

accountRouter.post('/account/logout', (req, res) => {
  endSession(req.cookies?.[CUSTOMER_COOKIE]);
  res.clearCookie(CUSTOMER_COOKIE, { ...cookieOptions(), maxAge: undefined }).json({ ok: true });
});

accountRouter.get('/account/me', (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json({ customer: customerFor(req.cookies?.[CUSTOMER_COOKIE]) });
});

accountRouter.get('/account/orders', (req, res) => {
  res.set('Cache-Control', 'no-store');
  const customer = customerFor(req.cookies?.[CUSTOMER_COOKIE]);
  if (!customer) return res.status(401).json({ error: 'Not signed in' });
  res.json({ orders: ordersFor(customer) });
});

/* ------------------------------------------------------------- providers */
const env = k => process.env[k] || '';
const CONFIG = {
  google: () => env('GOOGLE_CLIENT_ID') && env('GOOGLE_CLIENT_SECRET'),
  facebook: () => env('FACEBOOK_APP_ID') && env('FACEBOOK_APP_SECRET'),
  apple: () => env('APPLE_CLIENT_ID') && env('APPLE_TEAM_ID') && env('APPLE_KEY_ID') && env('APPLE_PRIVATE_KEY'),
};
const callbackUrl = p => `${site()}/api/auth/${p}/callback`;

accountRouter.get('/auth/providers', (req, res) => {
  res.json(Object.fromEntries(PROVIDERS.map(p => [p, !!CONFIG[p]()])));
});

/* The state ties the callback to the browser that started it (a forged
   callback has no matching cookie). SameSite=None so it comes back on
   Apple's cross-site POST; Lax locally, where there is no https. */
const STATE = 'tecbro_oauth';
const stateCookie = () => process.env.NODE_ENV === 'production'
  ? { httpOnly: true, secure: true, sameSite: 'none', maxAge: 10 * 60 * 1000, path: '/api/auth' }
  : { httpOnly: true, sameSite: 'lax', maxAge: 10 * 60 * 1000, path: '/api/auth' };

accountRouter.get('/auth/:provider', (req, res) => {
  const p = req.params.provider;
  if (!PROVIDERS.includes(p)) return res.status(404).json({ error: 'Unknown provider' });
  const next = safeNext(req.query.next);
  /* back to the log-in page in the language the visitor came from */
  const back = `${next === '/es' || next.startsWith('/es/') ? '/es' : ''}/login?next=${encodeURIComponent(next)}`;
  if (!CONFIG[p]()) return res.redirect(303, `${back}&error=${p}-off`);

  const state = randomBytes(24).toString('hex');
  res.cookie(STATE, `${p}.${state}.${encodeURIComponent(next)}`, stateCookie());
  const q = u => new URLSearchParams(u).toString();
  const to = {
    google: () => `https://accounts.google.com/o/oauth2/v2/auth?${q({
      client_id: env('GOOGLE_CLIENT_ID'), redirect_uri: callbackUrl(p), response_type: 'code',
      scope: 'openid email profile', state, prompt: 'select_account' })}`,
    facebook: () => `https://www.facebook.com/v19.0/dialog/oauth?${q({
      client_id: env('FACEBOOK_APP_ID'), redirect_uri: callbackUrl(p), response_type: 'code',
      scope: 'email,public_profile', state })}`,
    apple: () => `https://appleid.apple.com/auth/authorize?${q({
      client_id: env('APPLE_CLIENT_ID'), redirect_uri: callbackUrl(p), response_type: 'code',
      scope: 'name email', response_mode: 'form_post', state })}`,
  }[p]();
  res.redirect(303, to);
});

/* the payload of a JWT that came straight from the provider's token endpoint
   over TLS, which is what OpenID Connect allows in place of checking its
   signature; its audience and issuer are still checked */
const claims = jwt => JSON.parse(Buffer.from(String(jwt).split('.')[1] || '', 'base64url').toString('utf8'));

/* Apple's client secret: a JWT signed with the private key from the Apple
   developer account, valid for five minutes */
function appleSecret() {
  const now = Math.floor(Date.now() / 1000);
  const enc = o => Buffer.from(JSON.stringify(o)).toString('base64url');
  const head = enc({ alg: 'ES256', kid: env('APPLE_KEY_ID') });
  const body = enc({ iss: env('APPLE_TEAM_ID'), iat: now, exp: now + 300, aud: 'https://appleid.apple.com', sub: env('APPLE_CLIENT_ID') });
  const key = createPrivateKey(env('APPLE_PRIVATE_KEY').replace(/\\n/g, '\n'));
  const sig = sign('sha256', Buffer.from(`${head}.${body}`), { key, dsaEncoding: 'ieee-p1363' }).toString('base64url');
  return `${head}.${body}.${sig}`;
}

const form = o => ({ method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(o), signal: AbortSignal.timeout(10000) });

/** who the provider says this is: { id, email, name, verified } */
const IDENTIFY = {
  async google(code) {
    const t = await (await fetch('https://oauth2.googleapis.com/token', form({
      code, client_id: env('GOOGLE_CLIENT_ID'), client_secret: env('GOOGLE_CLIENT_SECRET'),
      redirect_uri: callbackUrl('google'), grant_type: 'authorization_code' }))).json();
    const c = claims(t.id_token);
    if (c.aud !== env('GOOGLE_CLIENT_ID') || !/accounts\.google\.com$/.test(c.iss)) throw new Error('bad token');
    return { id: c.sub, email: c.email, name: c.name, verified: c.email_verified === true || c.email_verified === 'true' };
  },
  async facebook(code) {
    const t = await (await fetch(`https://graph.facebook.com/v19.0/oauth/access_token?${new URLSearchParams({
      client_id: env('FACEBOOK_APP_ID'), client_secret: env('FACEBOOK_APP_SECRET'),
      redirect_uri: callbackUrl('facebook'), code })}`, { signal: AbortSignal.timeout(10000) })).json();
    if (!t.access_token) throw new Error('no token');
    const me = await (await fetch(`https://graph.facebook.com/me?fields=id,name,email&access_token=${encodeURIComponent(t.access_token)}`,
      { signal: AbortSignal.timeout(10000) })).json();
    // Facebook only ever returns an email address its owner has confirmed
    return { id: me.id, email: me.email, name: me.name, verified: !!me.email };
  },
  async apple(code, body) {
    const t = await (await fetch('https://appleid.apple.com/auth/token', form({
      client_id: env('APPLE_CLIENT_ID'), client_secret: appleSecret(), code,
      grant_type: 'authorization_code', redirect_uri: callbackUrl('apple') }))).json();
    const c = claims(t.id_token);
    if (c.aud !== env('APPLE_CLIENT_ID') || c.iss !== 'https://appleid.apple.com') throw new Error('bad token');
    // Apple sends the name once, on the first sign-in, in the form it posts back
    let name = '';
    try { const u = JSON.parse(body.user || '{}'); name = [u.name?.firstName, u.name?.lastName].filter(Boolean).join(' '); } catch { /* none */ }
    return { id: c.sub, email: c.email, name, verified: c.email_verified === true || c.email_verified === 'true' };
  },
};

async function callback(req, res) {
  const p = req.params.provider;
  if (!PROVIDERS.includes(p)) return res.status(404).json({ error: 'Unknown provider' });
  const input = req.method === 'POST' ? req.body || {} : req.query;
  const [cp, cstate, cnext] = String(req.cookies?.[STATE] || '').split('.');
  const next = safeNext(decodeURIComponent(cnext || ''));
  res.clearCookie(STATE, { ...stateCookie(), maxAge: undefined });
  const fail = why => res.redirect(303, `${next === '/es' || next.startsWith('/es/') ? '/es' : ''}/login?next=${encodeURIComponent(next)}&error=${why}`);

  if (input.error) return fail('cancelled');                       // the shopper said no
  if (!input.code || !input.state || cp !== p || input.state !== cstate) return fail('expired');
  try {
    const who = await IDENTIFY[p](String(input.code), input);
    if (!who.id) return fail('failed');
    if (!who.email) return fail(`${p}-no-email`);
    const customer = socialLogin(p, who);
    if (!customer) return fail(`${p}-unverified`);
    signIn(res, customer);
    res.redirect(303, next);
  } catch (err) {
    console.warn(`${p} sign-in failed:`, err.message);
    fail('failed');
  }
}
accountRouter.get('/auth/:provider/callback', callback);
accountRouter.post('/auth/:provider/callback', urlencoded({ extended: false }), callback);
