'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import Link from '../../../lib/i18n/Link';
import { useRouter } from '../../../lib/i18n/client';
import Icon from '../../../components/Icon';
import { useCart } from '../../../lib/cart';
import { imageUrl, customSummary } from '../../../lib/format';
import { ChargedInUsd, Money } from '../../../lib/currency';
import { useAccount } from '../../../lib/account';
import { track, gaItem, CURRENCY } from '../../../lib/analytics';

const FIELDS = [
  ['firstName', 'First name', 'given-name', true, false],
  ['lastName', 'Last name', 'family-name', true, false],
  ['email', 'Email address', 'email', true, true],
  ['phone', 'Phone (optional)', 'tel', false, true],
  ['address1', 'Address', 'address-line1', true, true],
  ['address2', 'Apartment, suite (optional)', 'address-line2', false, true],
  ['city', 'City', 'address-level2', true, false],
  ['region', 'State', 'address-level1', false, false],
  ['postcode', 'ZIP / postcode', 'postal-code', true, false],
  ['country', 'Country', 'country-name', false, false],
];

export default function CheckoutPage() {
  const router = useRouter();
  const { items, lines, subtotal, discount, shipping, total, loading,
          shippingMethod, setShippingMethod, clear } = useCart();

  const [values, setValues] = useState({ country: 'United States' });
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  // analytics: checkout reached, once, as soon as the basket has been priced
  const [checkoutSent, setCheckoutSent] = useState(false);
  useEffect(() => {
    if (checkoutSent || loading || !items.length) return;
    track('begin_checkout', { currency: CURRENCY, value: total, items: items.map(i => gaItem(i)) });
    setCheckoutSent(true);
  }, [checkoutSent, loading, items, total]);

  /* signed in: the account's email and name to start from, never over
     anything already typed; the order is also saved to the account */
  const { customer, ready } = useAccount();
  useEffect(() => {
    if (!customer) return;
    const [first, ...rest] = (customer.name || '').trim().split(/\s+/);
    setValues(v => ({ ...v, email: v.email || customer.email,
      firstName: v.firstName || first || '', lastName: v.lastName || rest.join(' ') }));
  }, [customer]);

  const set = (name, value) => {
    setValues(v => ({ ...v, [name]: value }));
    setErrors(e => (e[name] ? { ...e, [name]: undefined } : e));
  };

  async function onSubmit(e) {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setErrors({});
    try {
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...values, items: lines, shippingMethod }),
      });
      const data = await res.json();
      if (!res.ok) { setErrors(data.errors || { form: 'Something went wrong.' }); return; }
      if (data.redirectUrl) { window.location.assign(data.redirectUrl); return; }
      clear();
      router.push(`/order/${data.reference}`);
    } catch {
      setErrors({ form: 'We could not reach the server. Check your connection and try again.' });
    } finally {
      setSubmitting(false);
    }
  }

  if (!loading && !items.length) {
    return (
      <section className="section">
        <div className="wrap empty">
          <h1 className="h-panel">Your basket is empty</h1>
          <p className="lead" style={{ margin: '14px 0 26px' }}>Add something before checking out.</p>
          <Link href="/shop" className="btn">Browse the range<Icon name="arrow" size={16} /></Link>
        </div>
      </section>
    );
  }

  return (
    <section className="section">
      <div className="wrap">
        <div className="section-head"><h1 className="h-section">Checkout</h1></div>

        {errors.form && <div className="notice notice--error" role="alert" style={{ marginBottom: 24 }}>{errors.form}</div>}
        {errors.items && <div className="notice notice--error" role="alert" style={{ marginBottom: 24 }}>{errors.items}</div>}
        {errors.payment && <div className="notice notice--error" role="alert" style={{ marginBottom: 24 }}>{errors.payment}</div>}

        {/* data-clarity-mask: the shopper's details stay out of Clarity's recordings */}
        <form className="checkout-layout" onSubmit={onSubmit} noValidate data-clarity-mask="true">
          <div>
            <h2 className="h-card" style={{ marginBottom: 20 }}>Delivery details</h2>
            {ready && (customer
              ? <p className="checkout__who">Signed in as <strong>{customer.email}</strong>. This order will be saved to your account.</p>
              : <p className="checkout__who">Have an account? <Link href="/login?next=/checkout">Log in</Link> to check out faster and keep this order in it.</p>)}
            <div className="form-grid">
              {FIELDS.map(([name, label, autoComplete, required, full]) => (
                <label key={name} className={`field${full ? ' field--full' : ''}${errors[name] ? ' field--error' : ''}`}>
                  <span>{label}{required && ' *'}</span>
                  <input
                    name={name}
                    type={name === 'email' ? 'email' : name === 'phone' ? 'tel' : 'text'}
                    autoComplete={autoComplete}
                    value={values[name] || ''}
                    onChange={e => set(name, e.target.value)}
                    aria-invalid={errors[name] ? 'true' : undefined}
                    aria-describedby={errors[name] ? `${name}-error` : undefined}
                  />
                  {errors[name] && <span className="field__error" id={`${name}-error`}>{errors[name]}</span>}
                </label>
              ))}

              <label className="field field--full">
                <span>Order notes (optional)</span>
                <textarea
                  name="notes"
                  value={values.notes || ''}
                  onChange={e => set('notes', e.target.value)}
                  placeholder="Delivery instructions, PO number, anything we should know."
                />
              </label>
            </div>

            <h2 className="h-card" style={{ margin: '36px 0 16px' }}>Shipping</h2>
            <div className="stack" style={{ '--gap': '12px' }}>
              <label className="shipping-option">
                <input type="radio" name="shippingMethod" value="standard"
                  checked={shippingMethod === 'standard'} onChange={() => setShippingMethod('standard')} />
                <span><b>Standard — free</b><span>5 to 7 business days, continental US</span></span>
              </label>
              <label className="shipping-option">
                <input type="radio" name="shippingMethod" value="expedited"
                  checked={shippingMethod === 'expedited'} onChange={() => setShippingMethod('expedited')} />
                <span><b>Expedited</b><span>3 to 4 business days in total</span></span>
              </label>
            </div>
          </div>

          <aside className="summary">
            <h2 className="h-card">Your order</h2>
            <div className="stack" style={{ '--gap': '14px', marginBottom: 20 }}>
              {items.map(item => (
                <div className="row" key={item.key} style={{ gap: 12 }}>
                  <Image src={imageUrl(item.image)} alt="" width={52} height={52} style={{ background: '#fff', borderRadius: 6, objectFit: 'contain' }} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <p style={{ margin: 0, fontSize: 'calc(14px * var(--fs))', fontWeight: 600 }}>{item.title}</p>
                    {item.sku && <span className="sku">SKU {item.sku}</span>}
                    <p style={{ margin: 0, fontSize: 'calc(13px * var(--fs))', color: 'var(--text-light)' }}>
                      {[item.size, item.color].filter(Boolean).join(' / ')} × {item.quantity}
                    </p>
                    {item.custom && <p className="line-custom">Made to measure: {customSummary(item.custom)} · not returnable</p>}
                  </div>
                  <span style={{ fontSize: 'calc(14px * var(--fs))' }}><Money usd={item.lineTotal} /></span>
                </div>
              ))}
            </div>
            <div className="summary__row"><span>Subtotal</span><span><Money usd={subtotal} /></span></div>
            {discount > 0 && (
              <div className="summary__row summary__row--save">
                <span>Savings</span><span>−<Money usd={discount} /></span>
              </div>
            )}
            <div className="summary__row"><span>Shipping</span><span>{shipping > 0 ? <Money usd={shipping} /> : 'Free'}</span></div>
            <div className="summary__row summary__row--total"><span>Total</span><span><Money usd={total} /></span></div>
            <ChargedInUsd total={total} />

            <button type="submit" className="btn btn--block" disabled={submitting}>
              {submitting ? 'Placing order…' : 'Place order'}<Icon name="arrow" size={16} />
            </button>
            <p className="fineprint" style={{ marginTop: 14 }}>
              This store is running a demo payment provider: your order is recorded and no card is taken.
            </p>
            {/* moved here from the product page: it reassures at the moment
                of paying, rather than beside the size buttons */}
            <div className="pdp__secure checkout__secure">
              <h2>Guarantee safe &amp; secure checkout</h2>
              <ul>
                <li>Visa</li><li>Mastercard</li><li>Amex</li><li>PayPal</li><li>Google&nbsp;Pay</li><li>Stripe</li>
              </ul>
            </div>
          </aside>
        </form>
      </div>
    </section>
  );
}
