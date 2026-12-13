'use client';

import { useEffect, useState } from 'react';
import Link from '../../../lib/i18n/Link';
import Icon from '../../../components/Icon';
import ShipmentCard from '../../../components/ShipmentCard';
import { CARRIERS, cleanNumber, guessCarrier } from '../../../lib/carriers';
import { price, formatDate } from '../../../lib/format';
import { useT, useLocale } from '../../../lib/i18n/client';
import { serverText } from '../../../lib/i18n/config';

/**
 * Track your order: the customer types the order reference and the email they
 * ordered with -- never the carrier, which the shop chose and shows them here.
 *
 * The answer: where the order is (received, being prepared, on its way,
 * delivered) and, once it has shipped, the carrier, the tracking number and a
 * button to the carrier's own tracking page (components/ShipmentCard.jsx).
 *
 * `?ref=` fills in the reference: the emails link here with it.
 *
 * Under it, "track with the courier" (owner, Dec 2026): for a customer who
 * has the courier and tracking number from our email, a button for each
 * courier straight to its tracking page -- with the number filled in when
 * they type it here, otherwise the courier's page asks for it. Only the
 * customer's own courier is ever offered once we know it (owner, Dec 2026):
 * the section goes away when their order is found (the result shows their
 * courier alone), and a number we recognise leaves just its courier.
 */
const STEPS = ['pending', 'processing', 'shipped', 'delivered'];

export default function OrderTrackingPage() {
  const t = useT();
  const locale = useLocale();
  const [reference, setReference] = useState('');
  const [email, setEmail] = useState('');
  const [order, setOrder] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const ref = new URLSearchParams(window.location.search).get('ref');
    if (ref) setReference(ref.slice(0, 40));
  }, []);

  async function onSubmit(e) {
    e.preventDefault();
    setBusy(true); setError(''); setOrder(null);
    try {
      const res = await fetch(
        `/api/orders/${encodeURIComponent(reference.trim())}?email=${encodeURIComponent(email.trim())}`);
      const data = await res.json();
      if (!res.ok) throw new Error(serverText(t, data.error) || t('We could not find that order.'));
      setOrder(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const stepIndex = order ? STEPS.indexOf(order.status) : -1;
  const ship = order?.shipment;
  const label = {
    pending: t('Order received'),
    processing: t('Being prepared'),
    shipped: ship ? t('On its way with {carrier}', { carrier: ship.carrierName }) : t('On its way'),
    delivered: t('Delivered'),
  };
  const when = {
    pending: order?.placedAt,
    shipped: ship?.shippedAt,
  };

  return (
    <section className="section" data-clarity-mask="true">
      <div className="wrap wrap--narrow">
        <div className="section-head"><h1 className="h-section">{t('Track your order')}</h1></div>
        <p className="lead" style={{ marginBottom: 28 }}>
          {t('Enter the reference from your confirmation email, along with the email address you ordered with.')}
        </p>

        <form onSubmit={onSubmit} className="form-grid" noValidate>
          <label className="field">
            <span>{t('Order reference')}</span>
            <input value={reference} onChange={e => setReference(e.target.value)} placeholder="TBXXXXXXXX" required autoComplete="off" />
          </label>
          <label className="field">
            <span>{t('Email address')}</span>
            <input type="email" value={email} onChange={e => setEmail(e.target.value)} autoComplete="email" required />
          </label>
          <div className="field--full">
            <button type="submit" className="btn" disabled={busy}>
              {busy ? t('Looking…') : t('Find my order')}<Icon name="arrow" size={16} />
            </button>
          </div>
        </form>

        {error && <div className="notice notice--error" role="alert" style={{ marginTop: 26 }}>{error}</div>}

        {order && (
          <div className="summary track-result" style={{ marginTop: 34, position: 'static' }}>
            <h2 className="h-card">{order.reference}</h2>
            <p className="fineprint" style={{ marginTop: -10, marginBottom: 20 }}>
              {t('Placed {date}', { date: formatDate(order.placedAt, locale) })} · {order.name}
            </p>

            {order.status === 'cancelled' ? (
              <div className="notice notice--error">{t('This order was cancelled.')}</div>
            ) : (
              <>
                <ol className="track-steps">
                  {STEPS.map((step, i) => (
                    <li key={step} className={i < stepIndex ? 'is-done' : i === stepIndex ? 'is-now' : ''} aria-current={i === stepIndex ? 'step' : undefined}>
                      <span className="track-steps__dot">{i <= stepIndex ? <Icon name="check" size={13} /> : null}</span>
                      <span className="track-steps__text">
                        <b>{label[step]}</b>
                        {i <= stepIndex && when[step] && <small>{formatDate(when[step], locale)}</small>}
                      </span>
                    </li>
                  ))}
                </ol>

                {ship ? <ShipmentCard shipment={ship} status={order.status} /> : (
                  <p className="track-wait">
                    {['shipped', 'delivered'].includes(order.status)
                      ? t('Your order has left our warehouse. The carrier and tracking number are in your shipping email.')
                      : t('When your order ships, we will email you the carrier and the tracking number. They will show here too.')}
                  </p>
                )}
              </>
            )}

            <div className="summary__row summary__row--total" style={{ marginTop: 22 }}><span>{t('Total')}</span><span>{price(order.total)}</span></div>
            <p className="fineprint" style={{ marginTop: 16 }}>{t('Shipping to {address}', { address: order.address })}</p>
            <p className="fineprint" style={{ marginTop: 8 }}>
              <Link href={`/order/${order.reference}`}>{t('See everything in this order')}</Link>
              {' · '}
              <Link href="/contact">{t('Questions? Contact us')}</Link>
            </p>
          </div>
        )}

        {/* their order is on screen, with their own courier: nothing else to choose */}
        {!order && <CourierShortcut />}
      </div>
    </section>
  );
}

function CourierShortcut() {
  const t = useT();
  const [number, setNumber] = useState('');
  const n = cleanNumber(number);
  const known = guessCarrier(n);
  /* a number we recognise: only its courier */
  const shown = Object.entries(CARRIERS).filter(([id]) => !known || id === known);
  return (
    <div className="courier-go">
      <h2 className="h-card">{t('Track with the courier')}</h2>
      <p className="courier-go__lead">{t('Already have your tracking number? Choose the courier named in your shipping email to see live updates on its website.')}</p>
      <label className="field courier-go__field">
        <span>{t('Tracking number (optional)')}</span>
        <input value={number} onChange={e => setNumber(e.target.value)} placeholder={t('From your shipping email')} autoComplete="off" spellCheck={false} maxLength={60} />
      </label>
      {known && <p className="courier-go__match"><Icon name="check" size={14} />{t('This is a {carrier} tracking number.', { carrier: CARRIERS[known].name })}</p>}
      <div className={`courier-go__list${known ? ' courier-go__list--one' : ''}`}>
        {shown.map(([id, c]) => (
          <a key={id} className="courier-go__btn" data-carrier={id} href={n ? c.url(n) : c.home} target="_blank" rel="noopener noreferrer">
            <b>{c.name}</b>
            <span>{n ? t('Track this number') : t('Open tracking')}<Icon name="arrow" size={14} /></span>
          </a>
        ))}
      </div>
      <p className="courier-go__note">{t('Opens the courier\u2019s own website in a new tab. Not sure which courier it was? Look your order up above: we show it there.')}</p>
    </div>
  );
}
