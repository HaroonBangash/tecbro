'use client';

import { useEffect, useState } from 'react';
import { api } from '../../../lib/admin';
import { useFlash } from '../../../components/admin/Flash';

/**
 * Payments (Nov 2026): connecting Stripe and switching it on at checkout.
 * The secret key goes to the server (server/data/payments.json, never git)
 * and is never shown again -- only its last four characters. Connecting also
 * points a Stripe webhook at this site, so paid orders turn paid by themselves.
 */
export default function AdminPayments() {
  const [s, setS] = useState(null);
  const [error, setError] = useState('');
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [flashNode, say] = useFlash();

  useEffect(() => { api.payments().then(setS).catch(err => setError(err.message)); }, []);

  async function connect(e) {
    e.preventDefault();
    if (!key.trim()) return;
    setBusy(true);
    try { setS(await api.savePayments({ secretKey: key.trim() })); setKey(''); say('Stripe connected'); }
    catch (err) { say(err.message, true); }
    finally { setBusy(false); }
  }
  async function toggle(enabled) {
    setBusy(true);
    try { setS(await api.savePayments({ enabled })); say(enabled ? 'Stripe is taking payments at checkout' : 'Stripe switched off: checkout is back to the demo'); }
    catch (err) { say(err.message, true); }
    finally { setBusy(false); }
  }
  async function disconnect() {
    if (!window.confirm('Disconnect Stripe? Checkout goes back to the demo (no payment taken) until a key is connected again.')) return;
    setBusy(true);
    try { setS(await api.disconnectPayments()); say('Stripe disconnected'); }
    catch (err) { say(err.message, true); }
    finally { setBusy(false); }
  }

  if (error) return <div className="notice notice--error">{error}</div>;
  if (!s) return <p className="adm-muted">Loading…</p>;

  const live = s.mode === 'live';
  return (
    <>
      {flashNode}
      <div className="adm-head">
        <div>
          <h1>Payments</h1>
          <p className="adm-muted">
            Card, Apple Pay, Google Pay and more, through Stripe. Shoppers pay on Stripe&rsquo;s own secure page;
            no card ever reaches this website.
          </p>
        </div>
      </div>

      <div className="adm-panel">
        <h2>Status</h2>
        {!s.connected ? (
          <p style={{ margin: 0 }}>
            <span className="adm-pill adm-pill--draft">Not connected</span>{' '}
            Checkout runs in <b>demo</b> mode: orders are recorded and no payment is taken.
          </p>
        ) : (
          <>
            <p style={{ margin: '0 0 10px' }}>
              <span className={`adm-pill adm-pill--${live ? 'completed' : 'processing'}`}>{live ? 'Live mode' : 'Test mode'}</span>{' '}
              Connected to <b>{s.account?.name || 'your Stripe account'}</b>
              {s.account?.country ? ` (${s.account.country})` : ''} with the key ending <code>{s.keyEnd}</code>.
            </p>
            {s.account && !s.account.chargesEnabled && (
              <p className="notice notice--error" style={{ margin: '0 0 10px' }}>
                Stripe has not enabled payments on this account yet: finish its sign-up (business and bank details) in the Stripe dashboard.
              </p>
            )}
            <p style={{ margin: '0 0 14px' }}>
              {s.enabled
                ? <><span className="adm-pill adm-pill--completed">On</span> Checkout takes payments with Stripe{live ? '' : ' (test mode: use Stripe test cards, no real money moves)'}.</>
                : <><span className="adm-pill adm-pill--draft">Off</span> Connected but not switched on: checkout still runs in demo mode.</>}
            </p>
            <div className="adm-row">
              {s.enabled
                ? <button type="button" className="adm-btn adm-btn--ghost" disabled={busy} onClick={() => toggle(false)}>Switch off</button>
                : <button type="button" className="adm-btn" disabled={busy} onClick={() => toggle(true)}>Take payments with Stripe</button>}
              <button type="button" className="adm-btn adm-btn--danger" disabled={busy} onClick={disconnect}>Disconnect</button>
            </div>
            {s.webhook && (
              <p className="adm-muted" style={{ margin: '14px 0 0' }}>
                Stripe tells the site when an order is paid (webhook, set up automatically): <code>{s.webhook.url}</code>
              </p>
            )}
          </>
        )}
      </div>

      <form className="adm-panel" onSubmit={connect}>
        <h2>{s.connected ? 'Change the key' : 'Connect Stripe'}</h2>
        <p className="adm-muted" style={{ marginTop: 0 }}>
          In the Stripe dashboard: <b>Developers &rsaquo; API keys &rsaquo; Secret key</b>. A key starting <code>sk_test_</code> tries
          everything with test cards and no real money; <code>sk_live_</code> takes real payments.
        </p>
        <div className="adm-row" style={{ flexWrap: 'nowrap', maxWidth: 640 }}>
          <input className="adm-input" type="password" autoComplete="off" spellCheck={false} placeholder="sk_test_… or sk_live_…"
                 value={key} onChange={e => setKey(e.target.value)} aria-label="Stripe secret key" />
          <button type="submit" className="adm-btn" disabled={busy || !key.trim()}>{busy ? 'Checking…' : 'Connect'}</button>
        </div>
      </form>

      <div className="adm-panel">
        <h2>Apple Pay, Google Pay and the rest</h2>
        <p style={{ marginTop: 0 }}>
          Which ways to pay appear is chosen in the Stripe dashboard, not here: <b>Settings &rsaquo; Payment methods</b>.
          Cards, Apple Pay, Google Pay and Link are usually on already; Klarna, Afterpay, Affirm, Cash App Pay and others
          can be switched on there. Stripe&rsquo;s page shows each shopper the ones their device and country support.
        </p>
        <p className="adm-muted" style={{ margin: 0 }}>
          Testing: with a test key, pay with card <code>4242 4242 4242 4242</code>, any future date and any 3-digit code.
          Refunds are made in the Stripe dashboard (Payments &rsaquo; the payment &rsaquo; Refund).
        </p>
      </div>
    </>
  );
}
