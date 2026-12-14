'use client';

/**
 * Notifications: who is emailed when something happens on the shop
 * (server/src/alerts.js). A new order (once paid) and a new review (waiting
 * for approval, photos attached) each send an email within a minute or two
 * to every address here, so the owner knows even on a day nobody opens the
 * admin.
 */
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { api } from '../../../lib/admin';
import { useFlash } from '../../../components/admin/Flash';

const ago = iso => {
  if (!iso) return '';
  const d = new Date(iso);
  return Number.isNaN(+d) ? '' : d.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
};

export default function AdminNotifications() {
  const [s, setS] = useState(null);
  const [emails, setEmails] = useState('');
  const [orders, setOrders] = useState(true);
  const [reviews, setReviews] = useState(true);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [dirty, setDirty] = useState(false);
  const [flashNode, say] = useFlash();

  const take = x => { setS(x); setEmails((x.emails || []).join('\n')); setOrders(x.orders !== false); setReviews(x.reviews !== false); setDirty(false); };
  useEffect(() => { api.alerts().then(take).catch(err => setError(err.message)); }, []);

  async function save() {
    setBusy('save');
    try {
      take(await api.saveAlerts({ emails: emails.split(/[\s,;]+/).filter(Boolean), orders, reviews }));
      say('Saved');
    } catch (err) { say(err.message, true); }
    finally { setBusy(''); }
  }
  async function test() {
    setBusy('test');
    try {
      const r = await api.testAlert();
      say(`Test sent to ${r.to.join(', ')}. Check the inbox (and the spam folder) in a minute.`);
      api.alerts().then(x => setS(x)).catch(() => {});
    } catch (err) {
      say(err.message, true);
      api.alerts().then(x => setS(x)).catch(() => {});
    } finally { setBusy(''); }
  }

  if (error) return <div className="notice notice--error">{error}</div>;
  if (!s) return <p className="adm-muted">Loading…</p>;
  const count = emails.split(/[\s,;]+/).filter(Boolean).length;

  return (
    <>
      {flashNode}
      <div className="adm-head">
        <div>
          <h1>Notifications</h1>
          <p className="adm-muted adm-justify">
            Who gets an email when something happens on the shop, so a new order is seen within minutes even on a
            day nobody opens the admin.
          </p>
        </div>
      </div>

      {/* a test copy of the site (ALERT_OUTBOX): emails are kept in a file, never sent */}
      {s.testMode && (
        <div className="notice notice--error" style={{ marginBottom: 18 }}>
          <strong>This is a test copy of the site: nothing here is emailed.</strong> Alerts and test emails are saved
          to a file on this computer instead. Set who gets alerts on the live site, at tecbro.co/admin/notifications.
        </div>
      )}
      {!s.emails.length && (
        <div className="notice notice--warn" style={{ marginBottom: 18 }}>
          Nobody is told yet. Add the owner&apos;s email address below and save.
        </div>
      )}
      {s.lastError && (
        <div className="notice notice--error" style={{ marginBottom: 18 }}>
          The last alert could not be sent ({ago(s.lastErrorAt)}): {s.lastError}
        </div>
      )}

      <div className="adm-panel">
        <h2>Send alerts to</h2>
        <label className="adm-field">
          <span className="adm-label">Email addresses (one per line, up to 5)</span>
          <textarea className="adm-input adm-textarea" rows={4} value={emails} placeholder={'owner@example.com'}
                    onChange={e => { setEmails(e.target.value); setDirty(true); }} aria-label="Email addresses to alert" />
        </label>

        <h2 style={{ marginTop: 8 }}>What to send</h2>
        <label className="alert-opt">
          <input type="checkbox" checked={orders} onChange={e => { setOrders(e.target.checked); setDirty(true); }} />
          <span>
            <strong>Every new order</strong>
            <em className="adm-justify">
              As soon as the payment goes through: the customer&apos;s name, email, phone and address, each product
              with its size, colour, quantity and price, the totals, and a button that opens the order here.
              Replying to the email writes to the customer.
            </em>
          </span>
        </label>
        <label className="alert-opt">
          <input type="checkbox" checked={reviews} onChange={e => { setReviews(e.target.checked); setDirty(true); }} />
          <span>
            <strong>Every new review</strong>
            <em className="adm-justify">
              The stars, the words and any photos the customer added. The review stays off the shop until you
              approve it under <Link href="/admin/reviews">Reviews</Link>.
            </em>
          </span>
        </label>

        <div className="adm-row" style={{ marginTop: 16 }}>
          <button type="button" className="adm-btn" onClick={save} disabled={!!busy || !dirty}>{busy === 'save' ? 'Saving…' : 'Save'}</button>
          <button type="button" className="adm-btn adm-btn--ghost" onClick={test} disabled={!!busy || dirty || !s.emails.length}
                  title={dirty ? 'Save first' : undefined}>
            {busy === 'test' ? 'Sending…' : 'Send a test email'}
          </button>
          <span className="adm-muted">{count > 5 ? 'Up to 5 addresses.' : ''}</span>
        </div>

        <p className="adm-muted adm-justify" style={{ marginTop: 16 }}>
          {s.canSend
            ? <>Alerts go from <strong>{s.from || 'the order mailbox'}</strong>, the mailbox order emails go from.</>
            : <>No mailbox is connected to send from yet: connect orders@tecbro.co under <Link href="/admin/outreach">Outreach › Settings</Link>.</>}
          {s.lastSent && <> Last alert sent {ago(s.lastSent)}.</>}
          {' '}Orders that are never paid (the customer leaves the card page) send nothing.
        </p>
      </div>
    </>
  );
}
