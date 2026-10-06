'use client';

import { useState } from 'react';
import Icon from './Icon';

/**
 * A bulk order enquiry.
 *
 * It goes through /api/messages, the same inbox the contact form fills, so the
 * enquiry lands where someone is already looking rather than in a second place
 * nobody has been told to check. The fields are flattened into the message
 * body, which is what makes that possible without a new table.
 *
 * It is an enquiry, not a checkout. Twenty coveralls for a crew is a
 * conversation about sizes, lead time and price, and pretending otherwise
 * would put someone through a card form for a number we have not quoted yet.
 */

const EMPTY = {
  name: '', company: '', email: '', phone: '',
  products: '', quantity: '', needBy: '', notes: '',
};

export default function BulkOrderForm({ products = [] }) {
  const [v, setV] = useState(EMPTY);
  const [state, setState] = useState('idle');
  const [message, setMessage] = useState('');

  const set = (k, val) => setV(prev => ({ ...prev, [k]: val }));

  async function onSubmit(e) {
    e.preventDefault();
    if (state === 'sending') return;
    setState('sending');
    try {
      const body = [
        `Company: ${v.company || '—'}`,
        `Phone: ${v.phone || '—'}`,
        `Products: ${v.products || '—'}`,
        `Quantity: ${v.quantity || '—'}`,
        `Needed by: ${v.needBy || '—'}`,
        '',
        v.notes || '(no further notes)',
      ].join('\n');

      const res = await fetch('/api/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: v.name,
          email: v.email,
          subject: `Bulk order enquiry — ${v.company || v.name}`,
          body,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'That did not send. Try again, or call us.');
      setState('done');
      setMessage('Thank you — we have it. Someone will come back with sizes, lead time and a price, usually the same business day.');
      setV(EMPTY);
    } catch (err) {
      setState('error');
      setMessage(err.message);
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate>
      {message && (
        <div className={`notice notice--${state === 'error' ? 'error' : 'success'}`} role="status" style={{ marginBottom: 22 }}>
          {message}
        </div>
      )}

      <div className="form-grid">
        <label className="field">
          <span>Your name *</span>
          <input value={v.name} onChange={e => set('name', e.target.value)} autoComplete="name" required />
        </label>
        <label className="field">
          <span>Company or crew</span>
          <input value={v.company} onChange={e => set('company', e.target.value)} autoComplete="organization" />
        </label>
        <label className="field">
          <span>Email address *</span>
          <input type="email" value={v.email} onChange={e => set('email', e.target.value)} autoComplete="email" required />
        </label>
        <label className="field">
          <span>Phone</span>
          <input type="tel" value={v.phone} onChange={e => set('phone', e.target.value)} autoComplete="tel" />
        </label>

        <label className="field field--full">
          <span>What do you need?</span>
          {/* A list, not a picker: a bulk order is usually several products in
              several sizes, which a single select cannot express. */}
          <input
            value={v.products}
            onChange={e => set('products', e.target.value)}
            list="bulk-products"
            placeholder="e.g. CHILL-BLOC® Coveralls with Hood, Coldshield Gloves"
          />
          <datalist id="bulk-products">
            {products.map(p => <option key={p.slug} value={p.title} />)}
          </datalist>
        </label>

        <label className="field">
          <span>Roughly how many?</span>
          <input
            value={v.quantity}
            onChange={e => set('quantity', e.target.value)}
            inputMode="numeric"
            placeholder="e.g. 25"
          />
        </label>
        <label className="field">
          <span>Needed by</span>
          <input type="date" value={v.needBy} onChange={e => set('needBy', e.target.value)} />
        </label>

        <label className="field field--full">
          <span>Anything else</span>
          <textarea
            value={v.notes}
            onChange={e => set('notes', e.target.value)}
            placeholder="Sizes if you have them, logo or embroidery, delivery address, purchase order process…"
          />
        </label>
      </div>

      <button type="submit" className="btn" style={{ marginTop: 22 }} disabled={state === 'sending'}>
        {state === 'sending' ? 'Sending…' : 'Send the enquiry'}<Icon name="arrow" size={16} />
      </button>
    </form>
  );
}
