'use client';

import { useState } from 'react';
import Icon from '../../../components/Icon';
import { price, formatDate } from '../../../lib/format';

const STEPS = ['pending', 'processing', 'shipped', 'completed'];

export default function OrderTrackingPage() {
  const [reference, setReference] = useState('');
  const [email, setEmail] = useState('');
  const [order, setOrder] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function onSubmit(e) {
    e.preventDefault();
    setBusy(true); setError(''); setOrder(null);
    try {
      const res = await fetch(
        `/api/orders/${encodeURIComponent(reference.trim())}?email=${encodeURIComponent(email.trim())}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'We could not find that order.');
      setOrder(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const stepIndex = order ? STEPS.indexOf(order.status) : -1;

  return (
    <section className="section" data-clarity-mask="true">
      <div className="wrap wrap--narrow">
        <div className="section-head"><h1 className="h-section">Track your order</h1></div>
        <p className="lead" style={{ marginBottom: 28 }}>
          Enter the reference from your confirmation email, along with the email address you ordered with.
        </p>

        <form onSubmit={onSubmit} className="form-grid" noValidate>
          <label className="field">
            <span>Order reference</span>
            <input value={reference} onChange={e => setReference(e.target.value)} placeholder="TBXXXXXXXX" required />
          </label>
          <label className="field">
            <span>Email address</span>
            <input type="email" value={email} onChange={e => setEmail(e.target.value)} autoComplete="email" required />
          </label>
          <div className="field--full">
            <button type="submit" className="btn" disabled={busy}>
              {busy ? 'Looking…' : 'Find my order'}<Icon name="arrow" size={16} />
            </button>
          </div>
        </form>

        {error && <div className="notice notice--error" role="alert" style={{ marginTop: 26 }}>{error}</div>}

        {order && (
          <div className="summary" style={{ marginTop: 34, position: 'static' }}>
            <h2 className="h-card">{order.reference}</h2>
            <p className="fineprint" style={{ marginTop: -10, marginBottom: 20 }}>
              Placed {formatDate(order.placedAt)} · {order.name}
            </p>

            {order.status === 'cancelled' ? (
              <div className="notice notice--error">This order was cancelled.</div>
            ) : (
              <ol className="stack" style={{ '--gap': '10px', listStyle: 'none', margin: '0 0 22px', padding: 0 }}>
                {STEPS.map((step, i) => (
                  <li key={step} className="row" style={{ gap: 10, opacity: i <= stepIndex ? 1 : 0.4 }}>
                    <Icon name={i <= stepIndex ? 'check' : 'chevron'} size={16}
                          style={{ color: i <= stepIndex ? 'var(--primary)' : 'var(--text-light)' }} />
                    <span style={{ textTransform: 'capitalize' }}>{step}</span>
                  </li>
                ))}
              </ol>
            )}

            <div className="summary__row summary__row--total"><span>Total</span><span>{price(order.total)}</span></div>
            <p className="fineprint" style={{ marginTop: 16 }}>Shipping to {order.address}</p>
          </div>
        )}
      </div>
    </section>
  );
}
