'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import Link from '../../../lib/i18n/Link';
import { useRouter, useT, useLang } from '../../../lib/i18n/client';
import { serverText, serverErrors } from '../../../lib/i18n/config';
import Icon from '../../../components/Icon';
import { useCart } from '../../../lib/cart';
import { imageUrl, customSummary } from '../../../lib/format';
import { ChargedInUsd, Money } from '../../../lib/currency';
import { shippingRules } from '../../../lib/shipping';
import DeliveryChoice, { useShortMoney } from '../../../components/DeliveryChoice';
import { useAccount, accountApi } from '../../../lib/account';
import { track, gaItem, CURRENCY } from '../../../lib/analytics';
import { checkPhone, cleanPhoneInput } from '../../../lib/phone';

const FIELDS = [
  ['firstName', 'First name', 'given-name', true, false],
  ['lastName', 'Last name', 'family-name', true, false],
  ['email', 'Email address', 'email', true, true],
  ['phone', 'Phone', 'tel', true, true],   // required, a real number (lib/phone.js)
  ['address1', 'Address', 'address-line1', true, true],
  ['address2', 'Apartment, suite (optional)', 'address-line2', false, true],
  ['city', 'City', 'address-level2', true, false],
  ['region', 'State', 'address-level1', false, false],
  ['postcode', 'ZIP / postcode', 'postal-code', true, false],
  ['country', 'Country', 'country-name', false, false],
];

/** the delivery fields of a saved address (or of the form, to save it) */
const addressValues = a => ({
  firstName: a.firstName || '', lastName: a.lastName || '', phone: a.phone || '',
  address1: a.address1 || '', address2: a.address2 || '', city: a.city || '',
  region: a.region || '', postcode: a.postcode || '', country: a.country || 'United States',
});

export default function CheckoutPage() {
  const router = useRouter();
  const t = useT();
  const lang = useLang();
  const { items, lines, subtotal, discount, shipping, total, loading, rules: priced,
          urgentFee, urgentCount, setUrgent, coupon, couponCode, couponMessage,
          applyCoupon, removeCoupon, clear, paymentProvider } = useCart();
  /* Stripe on (admin, Payments): the order is paid on Stripe's own page */
  const stripe = paymentProvider === 'stripe';
  /* back from Stripe without paying: the basket is still here */
  const [cancelled, setCancelled] = useState(false);
  useEffect(() => { setCancelled(new URLSearchParams(window.location.search).has('cancelled')); }, []);
  const format = useShortMoney();
  const rules = shippingRules(priced);

  /* delivery for the whole order: urgent when every line that can be is,
     regular when none is, neither ticked when only some are (set on the
     product page) -- ticking one then applies it to everything */
  const canRush = items.filter(i => !i.custom);
  const rushed = canRush.filter(i => i.urgent);
  const speed = !canRush.length || !rushed.length ? false : rushed.length === canRush.length ? true : null;
  const goods = Math.round((subtotal - discount - (coupon?.amount || 0)) * 100) / 100;
  const freeHere = !rules.standard || (rules.freeThreshold > 0 && goods >= rules.freeThreshold);
  const toFree = !freeHere && rules.freeThreshold ? Math.round((rules.freeThreshold - goods) * 100) / 100 : 0;

  /* the coupon box: what is typed, and whether it is open */
  const [code, setCode] = useState('');
  const [couponOpen, setCouponOpen] = useState(false);
  const submitCoupon = () => { if (code.trim()) { applyCoupon(code); setCode(''); } };

  const [values, setValues] = useState({ country: 'United States' });
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  /* after a refused order: the first field to fix, in view and ready to type in */
  const [focusError, setFocusError] = useState(false);
  useEffect(() => {
    if (!focusError) return;
    setFocusError(false);
    document.querySelector('.checkout-layout .field--error input')?.focus();
  }, [focusError, errors]);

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

  /* signed in: their saved addresses (account page, Addresses) -- the default
     one filled in to start with, any of them a click away -- and, for an
     address typed in, the offer to keep it for next time */
  const [addresses, setAddresses] = useState([]);
  const [saveAddress, setSaveAddress] = useState(true);
  useEffect(() => {
    if (!customer) { setAddresses([]); return; }
    accountApi('addresses').then(r => {
      const list = r.ok ? r.data.addresses || [] : [];
      setAddresses(list);
      const first = list.find(a => a.isDefault) || list[0];
      if (first) setValues(v => (v.address1 ? v : { ...v, ...addressValues(first) }));
    });
  }, [customer]);
  const pickAddress = id => {
    const a = addresses.find(x => String(x.id) === String(id));
    if (a) { setValues(v => ({ ...v, ...addressValues(a) })); setErrors({}); }
  };
  const same = a => ['firstName', 'lastName', 'address1', 'address2', 'city', 'postcode']
    .every(k => String(a[k] || '').trim().toLowerCase() === String(values[k] || '').trim().toLowerCase());
  const chosen = addresses.find(same);

  async function onSubmit(e) {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setErrors({});
    try {
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...values, items: lines, coupon: coupon?.code || '', lang }),
      });
      const data = await res.json();
      if (!res.ok) {
        /* a coupon that turned out not to apply (once per customer, now the
           email is known): taken off, with the reason beside its box */
        if (data.errors?.coupon) removeCoupon();
        setErrors(serverErrors(t, data.errors) || { form: t('Something went wrong.') });
        setFocusError(true);
        return;
      }
      /* kept with the account, if asked (the server ignores an address it already has) */
      if (customer && !chosen && saveAddress) await accountApi('addresses', { method: 'POST', body: addressValues(values) });
      if (data.redirectUrl) { window.location.assign(data.redirectUrl); return; }
      clear();
      router.push(`/order/${data.reference}`);
    } catch {
      setErrors({ form: t('We could not reach the server. Check your connection and try again.') });
    } finally {
      setSubmitting(false);
    }
  }

  if (!loading && !items.length) {
    return (
      <section className="section">
        <div className="wrap empty">
          <h1 className="h-panel">{t('Your basket is empty')}</h1>
          <p className="lead" style={{ margin: '14px 0 26px' }}>{t('Add something before checking out.')}</p>
          <Link href="/shop" className="btn">{t('Browse the range')}<Icon name="arrow" size={16} /></Link>
        </div>
      </section>
    );
  }

  return (
    <section className="section">
      <div className="wrap">
        <div className="section-head"><h1 className="h-section">{t('Checkout')}</h1></div>

        {cancelled && !errors.form && (
          <div className="notice" role="status" style={{ marginBottom: 24 }}>{t('Payment cancelled: nothing was charged. Your basket is still here when you are ready.')}</div>
        )}
        {errors.form && <div className="notice notice--error" role="alert" style={{ marginBottom: 24 }}>{errors.form}</div>}
        {errors.items && <div className="notice notice--error" role="alert" style={{ marginBottom: 24 }}>{errors.items}</div>}
        {errors.payment && <div className="notice notice--error" role="alert" style={{ marginBottom: 24 }}>{errors.payment}</div>}

        {/* data-clarity-mask: the shopper's details stay out of Clarity's recordings */}
        <form className="checkout-layout" onSubmit={onSubmit} noValidate data-clarity-mask="true">
          <div>
            <h2 className="h-card" style={{ marginBottom: 20 }}>{t('Delivery details')}</h2>
            {ready && (customer
              ? <p className="checkout__who">{t('Signed in as')} <strong>{customer.email}</strong>. {t('This order will be saved to your account.')}</p>
              : <p className="checkout__who">{t('Have an account?')} <Link href="/login?next=/checkout">{t('Log in')}</Link> {t('to check out faster and keep this order in it.')}</p>)}
            {addresses.length > 0 && (
              <label className="field checkout__saved">
                <span>{t('Ship to a saved address')}</span>
                <select value={chosen ? chosen.id : ''} onChange={e => pickAddress(e.target.value)}>
                  {!chosen && <option value="">{t('A new address')}</option>}
                  {addresses.map(a => (
                    <option key={a.id} value={a.id}>
                      {[a.label, `${a.firstName} ${a.lastName}`, a.address1, a.city].filter(Boolean).join(' · ')}{a.isDefault ? ` (${t('default')})` : ''}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <div className="form-grid">
              {FIELDS.map(([name, label, autoComplete, required, full]) => (
                <label key={name} className={`field${full ? ' field--full' : ''}${errors[name] ? ' field--error' : ''}`}>
                  <span>{t(label)}{required && ' *'}</span>
                  <input
                    name={name}
                    type={name === 'email' ? 'email' : name === 'phone' ? 'tel' : 'text'}
                    autoComplete={autoComplete}
                    value={values[name] || ''}
                    onChange={e => set(name, name === 'phone' ? cleanPhoneInput(e.target.value) : e.target.value)}
                    {...(name === 'phone' ? {
                      inputMode: 'tel', placeholder: '(212) 555-0147', required: true,
                      /* checked when they move on, so a mistake shows before Pay */
                      onBlur: e => { const p = checkPhone(e.target.value, values.country); if (e.target.value.trim() && !p.ok) setErrors(x => ({ ...x, phone: t(p.error) })); },
                    } : {})}
                    aria-invalid={errors[name] ? 'true' : undefined}
                    aria-describedby={errors[name] ? `${name}-error` : undefined}
                  />
                  {errors[name] && <span className="field__error" id={`${name}-error`}>{errors[name]}</span>}
                  {name === 'phone' && !errors.phone && <span className="field__hint">{t('Only to reach you about your order, if email does not get through.')}</span>}
                </label>
              ))}

              {customer && !chosen && (
                <label className="field--full checkout__keep">
                  <input type="checkbox" checked={saveAddress} onChange={e => setSaveAddress(e.target.checked)} />
                  <span>{t('Save this address to my account for next time')}</span>
                </label>
              )}

              <label className="field field--full">
                <span>{t('Order notes (optional)')}</span>
                <textarea
                  name="notes"
                  value={values.notes || ''}
                  onChange={e => set('notes', e.target.value)}
                  placeholder={t('Delivery instructions, PO number, anything we should know.')}
                />
              </label>
            </div>

            <h2 className="h-card" style={{ margin: '36px 0 16px' }}>{t('Delivery')}</h2>
            {canRush.length > 0 ? (
              <DeliveryChoice
                rules={rules} urgent={speed} onChange={on => setUrgent(null, on)} name="delivery"
                regularText={freeHere ? t('Free on this order') : undefined}
                urgentText={t('+{amount} per item', { amount: format(rules.urgentPerItem) })
                  + ` (+${format(rules.urgentPerItem * canRush.reduce((n, i) => n + i.quantity, 0))} ${t('for this order')})`}
              />
            ) : (
              /* only made-to-measure items: regular delivery, nothing to choose */
              <div className="delivery">
                <div className="shipping-option">
                  <span>
                    <b>{t('Regular delivery')}</b>
                    <span>{freeHere ? t('Free on this order') : t('{cost}, free on orders of {amount} or more', { cost: format(rules.standard), amount: format(rules.freeThreshold) })}</span>
                  </span>
                </div>
              </div>
            )}
            {speed === null && (
              <p className="delivery__note">
                {t('Urgent delivery is on for {n} of {total} items, as chosen on their pages. Choose one above to use it for the whole order.',
                  { n: rushed.reduce((n, i) => n + i.quantity, 0), total: canRush.reduce((n, i) => n + i.quantity, 0) })}
              </p>
            )}
            {items.some(i => i.custom) && (
              <p className="delivery__note">
                {t('Made-to-measure items are made for you and sent in about 3 weeks, so urgent delivery does not apply to them.')}
              </p>
            )}
          </div>

          <aside className="summary">
            <h2 className="h-card">{t('Your order')}</h2>
            <div className="stack" style={{ '--gap': '14px', marginBottom: 20 }}>
              {items.map(item => (
                <div className="row" key={item.key} style={{ gap: 12 }}>
                  <Image src={imageUrl(item.image)} alt="" width={52} height={52} style={{ background: '#fff', borderRadius: 6, objectFit: 'contain' }} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <p style={{ margin: 0, fontSize: 'calc(14px * var(--fs))', fontWeight: 600 }}>{item.title}</p>
                    {item.sku && <span className="sku">SKU {item.sku}</span>}
                    <p style={{ margin: 0, fontSize: 'calc(13px * var(--fs))', color: 'var(--text-light)' }}>
                      {[item.size, item.color && t(item.color)].filter(Boolean).join(' / ')} × {item.quantity}
                    </p>
                    {item.custom && <p className="line-custom">{t('Made to measure: {sizes} · not returnable', { sizes: customSummary(item.custom, t) })}</p>}
                    {item.urgent && <p className="line-urgent">{t('Urgent delivery')}</p>}
                  </div>
                  <span style={{ fontSize: 'calc(14px * var(--fs))' }}><Money usd={item.lineTotal} /></span>
                </div>
              ))}
            </div>
            <div className="summary__row"><span>{t('Subtotal')}</span><span><Money usd={subtotal} /></span></div>
            {discount > 0 && (
              <div className="summary__row summary__row--save">
                <span>{t('Savings')}</span><span>−<Money usd={discount} /></span>
              </div>
            )}
            {coupon && (
              <div className="summary__row summary__row--save">
                <span>
                  {/* the sign-up offer (welcome.js) by its name; applied by itself it has
                      nothing to remove -- typing another code replaces it */}
                  {coupon.signup
                    ? t('Sign-up offer ({offer})', { offer: coupon.kind === 'percent' ? `${coupon.value}%` : `$${coupon.value}` })
                    : <>{t('Coupon')} <code className="coupon__code">{coupon.code}</code></>}
                  {!coupon.auto && <>{' '}<button type="button" className="coupon__remove" onClick={removeCoupon}>{t('Remove')}</button></>}
                </span>
                <span>−<Money usd={coupon.amount} /></span>
              </div>
            )}
            <div className="summary__row"><span>{t('Shipping')}</span><span>{shipping > 0 ? <Money usd={shipping} /> : t('Free')}</span></div>
            {urgentFee > 0 && (
              <div className="summary__row">
                <span>{(urgentCount === 1 ? t('Urgent delivery (1 item)') : t('Urgent delivery ({n} items)', { n: urgentCount }))}</span><span><Money usd={urgentFee} /></span>
              </div>
            )}
            <div className="summary__row summary__row--total"><span>{t('Total')}</span><span><Money usd={total} /></span></div>
            <ChargedInUsd total={total} />
            {toFree > 0 && (
              <p className="summary__hint">{t('Add {amount} more to get free shipping.', { amount: format(toFree) })}</p>
            )}

            {/* a coupon code, before paying; the server checks it and works out
                what it takes off */}
            {(!coupon || coupon.auto) && (
              <div className="coupon">
                {!couponOpen && !couponMessage && !errors.coupon ? (
                  <button type="button" className="linkish coupon__open" onClick={() => setCouponOpen(true)}>
                    {t('Have a coupon code?')}
                  </button>
                ) : (
                  <>
                    <label className="coupon__label" htmlFor="coupon-code">{t('Coupon code')}</label>
                    <div className="coupon__row">
                      <input
                        id="coupon-code" className="coupon__input" value={code} autoComplete="off" spellCheck={false}
                        onChange={e => setCode(e.target.value)}
                        onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); submitCoupon(); } }}
                        aria-invalid={couponMessage || errors.coupon ? 'true' : undefined}
                        aria-describedby={couponMessage || errors.coupon ? 'coupon-error' : undefined}
                      />
                      <button type="button" className="btn btn--ghost btn--sm coupon__apply" onClick={submitCoupon} disabled={!code.trim() || loading}>
                        {t('Apply')}
                      </button>
                    </div>
                    {(couponMessage || errors.coupon) && (
                      <p className="field__error" id="coupon-error" role="alert">{serverText(t, couponMessage || errors.coupon)}</p>
                    )}
                  </>
                )}
              </div>
            )}

            <button type="submit" className="btn btn--block" disabled={submitting}>
              {submitting ? t('Placing order…') : stripe ? t('Continue to payment') : t('Place order')}<Icon name="arrow" size={16} />
            </button>
            <p className="fineprint" style={{ marginTop: 14 }}>
              {stripe
                ? t('You pay on Stripe’s secure page: card, Apple Pay, Google Pay and more. Your card details never reach this website.')
                : t('This store is running a demo payment provider: your order is recorded and no card is taken.')}
            </p>
            {/* made to measure: final sale, and the shopper agreed to the terms on its form */}
            {items.some(i => i.custom) && (
              <p className="fineprint checkout__custom">
                {t('Made-to-measure items are final sale: they cannot be returned or exchanged. By placing this order you confirm the measurements you gave and agree to the made-to-measure terms, our')}
                {' '}<Link href="/returns-policy">{t('Returns Policy')}</Link> {t('and')} <Link href="/terms-conditions">{t('Terms & Conditions')}</Link>.
              </p>
            )}
            {/* moved here from the product page: it reassures at the moment
                of paying, rather than beside the size buttons */}
            <div className="pdp__secure checkout__secure">
              <h2>{t('Guarantee safe & secure checkout')}</h2>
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
