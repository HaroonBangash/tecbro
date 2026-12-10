'use client';

import { useEffect, useState } from 'react';
import { api } from '../../../lib/admin';
import { formatDate, price } from '../../../lib/format';
import { useFlash } from '../../../components/admin/Flash';

/**
 * Return requests from customers' accounts (server/src/returns.js), the open
 * ones first. Each step emails the customer: Approve (then email them the
 * prepaid label from the Mail page), Received when it is back, Refunded once
 * the money is sent back in Stripe (Payments) -- this page records the
 * refund, it does not send it. "Not accepted" with a note says why.
 */
const STEPS = [
  ['requested', 'Requested', 'pending'],
  ['approved', 'Approved', 'processing'],
  ['received', 'Received', 'shipped'],
  ['refunded', 'Refunded', 'delivered'],
  ['rejected', 'Not accepted', 'cancelled'],
];
const PILL = Object.fromEntries(STEPS.map(([k, , p]) => [k, p]));
const LABEL = Object.fromEntries(STEPS.map(([k, l]) => [k, l]));
const REASON = {
  'too-small': 'Too small', 'too-large': 'Too large', 'not-as-described': 'Not as described',
  damaged: 'Arrived damaged or faulty', 'wrong-item': 'Wrong item sent', 'not-warm-enough': 'Not warm enough',
  'changed-mind': 'Changed my mind', other: 'Other',
};

export default function AdminReturns() {
  const [list, setList] = useState(null);
  const [error, setError] = useState('');
  const [edit, setEdit] = useState(null);      // { id, status, note, refundAmount, email }
  const [saving, setSaving] = useState(false);
  const [show, setShow] = useState('open');
  const [flashNode, say] = useFlash();

  const load = () => api.returns().then(setList).catch(err => setError(err.message));
  useEffect(() => { load(); }, []);
  /* the form sits under the list: bring it into view when a return is picked */
  useEffect(() => { if (edit?.id) document.getElementById('return-edit')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, [edit?.id]);

  async function save(e) {
    e.preventDefault();
    setSaving(true);
    try {
      await api.saveReturn(edit.id, { status: edit.status, note: edit.note, refundAmount: edit.refundAmount, email: edit.email });
      say(edit.email && edit.status !== edit.was ? 'Saved, and the customer has been emailed.' : 'Saved.');
      setEdit(null);
      load();
    } catch (err) {
      say(err.message, true);
    } finally {
      setSaving(false);
    }
  }

  if (error) return <div className="notice notice--error">{error}</div>;
  const open = (list || []).filter(r => ['requested', 'approved', 'received'].includes(r.status));
  const shown = show === 'open' ? open : list || [];

  return (
    <>
      {flashNode}
      <div className="adm-head">
        <div>
          <h1>Returns</h1>
          <p className="adm-muted">
            {list ? `${open.length} open · ${list.length} in all` : 'Loading…'} · Customers ask for these from their account (Returns).
            Each change of status emails them.
          </p>
        </div>
        <div className="adm-row" style={{ gap: 8 }}>
          <button type="button" className={`adm-btn${show === 'open' ? '' : ' adm-btn--ghost'}`} onClick={() => setShow('open')}>Open</button>
          <button type="button" className={`adm-btn${show === 'all' ? '' : ' adm-btn--ghost'}`} onClick={() => setShow('all')}>All</button>
        </div>
      </div>

      <div className="adm-panel">
        <p className="adm-muted" style={{ marginTop: 0 }}>
          The steps: <b>Approve</b> it, then email the customer a prepaid return label (Mail) ·
          mark it <b>Received</b> when it is back and checked · refund the payment in Stripe (Payments), then mark it <b>Refunded</b> with the amount.
          <b> Not accepted</b> needs a note saying why: the customer sees it.
        </p>
        {!list ? <p className="adm-muted">Loading…</p> : !shown.length ? (
          <p className="adm-empty">{show === 'open' ? 'No open return requests.' : 'No return requests yet.'}</p>
        ) : (
          <div className="adm-scroll">
            <table className="adm-table">
              <thead><tr><th>Return</th><th>Customer</th><th>Items</th><th>Reason</th><th>Status</th><th></th></tr></thead>
              <tbody>
                {shown.map(r => (
                  <tr key={r.id}>
                    <td>
                      <strong>{r.reference}</strong>
                      <div className="adm-muted">Order {r.order}</div>
                      <div className="adm-muted">{formatDate(r.createdAt)}</div>
                    </td>
                    <td>
                      {r.name}
                      <div className="adm-muted"><a href={`mailto:${r.email}?subject=${encodeURIComponent(`Your return ${r.reference}`)}`}>{r.email}</a></div>
                    </td>
                    <td style={{ minWidth: 220 }}>
                      {r.items.map(i => (
                        <div key={i.line}>
                          {i.quantity} × {i.title}
                          <div className="adm-muted">{[i.size, i.color, i.sku].filter(Boolean).join(' · ')} · {price(i.price)} each</div>
                        </div>
                      ))}
                    </td>
                    <td style={{ maxWidth: 320, whiteSpace: 'pre-wrap' }}>
                      <strong>{REASON[r.reason] || r.reason}</strong>
                      {r.details && <div className="adm-muted" style={{ marginTop: 4 }}>“{r.details}”</div>}
                    </td>
                    <td>
                      <span className={`adm-pill adm-pill--${PILL[r.status] || 'draft'}`}>{LABEL[r.status] || r.status}</span>
                      {r.status === 'refunded' && r.refundAmount != null && <div className="adm-muted">{price(r.refundAmount)}</div>}
                      {r.note && <div className="adm-muted" style={{ marginTop: 4, maxWidth: 220 }}>Note: {r.note}</div>}
                    </td>
                    <td>
                      <button type="button" className="adm-btn adm-btn--ghost"
                              onClick={() => setEdit({ id: r.id, ref: r.reference, was: r.status, status: r.status, note: r.note || '',
                                                       refundAmount: r.refundAmount ?? r.suggestedRefund, suggested: r.suggestedRefund, email: true })}>
                        Update
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {edit && (
        <div className="adm-panel" id="return-edit">
          <h2 style={{ marginTop: 0 }}>Update return {edit.ref}</h2>
          <form onSubmit={save}>
            <div className="adm-field">
              <span className="adm-label">Status</span>
              <div className="adm-row" style={{ gap: 8, flexWrap: 'wrap' }}>
                {STEPS.map(([k, l]) => (
                  <button key={k} type="button" className={`adm-btn${edit.status === k ? '' : ' adm-btn--ghost'}`}
                          onClick={() => setEdit(x => ({ ...x, status: k }))}>{l}</button>
                ))}
              </div>
            </div>
            {edit.status === 'refunded' && (
              <div className="adm-field">
                <label className="adm-label" htmlFor="r-amount">Amount refunded ($)</label>
                <input id="r-amount" className="adm-input" type="number" min="0" step="0.01" style={{ maxWidth: 180 }}
                       value={edit.refundAmount ?? ''} onChange={e => setEdit(x => ({ ...x, refundAmount: e.target.value }))} />
                <p className="adm-muted">The items come to {price(edit.suggested)} after the order’s savings. Send the refund in Stripe first: this only records it.</p>
              </div>
            )}
            <div className="adm-field">
              <label className="adm-label" htmlFor="r-note">Note to the customer {edit.status === 'rejected' ? '(say why)' : '(optional)'}</label>
              <textarea id="r-note" className="adm-input" rows={3} value={edit.note}
                        onChange={e => setEdit(x => ({ ...x, note: e.target.value }))}
                        placeholder={edit.status === 'approved' ? 'e.g. Your prepaid label is attached to the email we just sent.' : ''} />
              <p className="adm-muted">Shown in their account and in the email.</p>
            </div>
            <label className="adm-row" style={{ gap: 8, margin: '4px 0 16px' }}>
              <input type="checkbox" checked={edit.email} onChange={e => setEdit(x => ({ ...x, email: e.target.checked }))} />
              Email the customer about the new status
            </label>
            <div className="adm-row">
              <button type="submit" className="adm-btn" disabled={saving || (edit.status === 'rejected' && !edit.note.trim())}>
                {saving ? 'Saving…' : 'Save'}
              </button>
              <button type="button" className="adm-btn adm-btn--ghost" onClick={() => setEdit(null)}>Cancel</button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
