'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from '../lib/i18n/Link';
import { usePath, useT } from '../lib/i18n/client';
import { useAccount } from '../lib/account';
import { Money } from '../lib/currency';
import Icon from './Icon';

/**
 * The sign-up offer's gift button (Dec 2026), stacked over the chat button in
 * the corner. A tap opens a small card: signed out, "Get 10% off -- sign up";
 * signed in and not used yet, "your 10% is ready, it comes off at checkout".
 * Once used (or with no offer switched on in admin › Coupons) there is no
 * button at all. The figures come from the server (GET /api/welcome), which
 * also applies the discount itself (welcome.js) -- nothing here sets a price.
 *
 * Someone who signs up from the card is shown it again once they are in, so
 * they see the offer waiting for them.
 */
const ASKED = 'tecbro.gift.asked';
/* pages where the card would be in the way or say nothing new */
const QUIET = /^\/(checkout|login|signup|order\/)/;

export default function SignupOffer() {
  const t = useT();
  const path = usePath();
  const { customer, ready } = useAccount();
  const [info, setInfo] = useState(null);
  const [open, setOpen] = useState(false);
  const boxRef = useRef(null);
  const btnRef = useRef(null);

  const id = customer?.id ?? null;
  useEffect(() => {
    if (!ready) return undefined;
    let gone = false;
    fetch('/api/welcome', { cache: 'no-store', credentials: 'same-origin' })
      .then(r => (r.ok ? r.json() : null))
      .then(d => {
        if (!gone && d) setInfo(d);
      })
      .catch(() => {});
    return () => { gone = true; };
  }, [ready, id]);

  const close = useCallback((focus = true) => {
    setOpen(false);
    if (focus) btnRef.current?.focus({ preventScroll: true });
  }, []);

  /* Escape, or a tap outside, closes it */
  useEffect(() => {
    if (!open) return undefined;
    const key = e => { if (e.key === 'Escape') close(); };
    const down = e => {
      if (boxRef.current?.contains(e.target) || btnRef.current?.contains(e.target)) return;
      close(false);
    };
    document.addEventListener('keydown', key);
    document.addEventListener('pointerdown', down);
    return () => { document.removeEventListener('keydown', key); document.removeEventListener('pointerdown', down); };
  }, [open, close]);
  useEffect(() => { if (open) boxRef.current?.querySelector('a, button:not(.gift__close)')?.focus({ preventScroll: true }); }, [open]);
  useEffect(() => { setOpen(false); }, [path]);   // a new page: the card closes
  /* just signed up or logged in from the card: once they are back on a page
     (not the sign-up page itself), show them it is waiting. After the effect
     above, so a page change does not close it straight away. */
  useEffect(() => {
    if (!info?.offer || !info.signedIn || info.used || QUIET.test(path)) return;
    try {
      if (sessionStorage.getItem(ASKED)) {
        sessionStorage.removeItem(ASKED);
        setOpen(true);
      }
    } catch { /* storage blocked */ }
  }, [info, path]);

  const offer = info?.offer;
  if (!offer || info.used || QUIET.test(path)) return null;

  const amount = offer.kind === 'percent' ? `${offer.value}%` : <Money usd={offer.value} />;
  const label = offer.kind === 'percent' ? `${offer.value}%` : `$${offer.value}`;
  const signedIn = info.signedIn;
  const next = encodeURIComponent(path || '/');   // without the language: the log-in page adds it back

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        className={`gift__launch${open ? ' is-open' : ''}`}
        onClick={() => (open ? close() : setOpen(true))}
        aria-expanded={open}
        aria-controls="gift-card"
        aria-label={signedIn ? t('Your {offer} sign-up offer', { offer: label }) : t('Get {offer} off when you sign up', { offer: label })}
      >
        <Icon name={open ? 'close' : 'gift'} size={22} stroke={1.9} />
        {!open && <span className="gift__badge" aria-hidden="true">{label}</span>}
      </button>

      <div ref={boxRef} id="gift-card" className={`gift${open ? ' is-open' : ''}`} role="dialog"
           aria-labelledby="gift-title" hidden={!open}>
        <button type="button" className="gift__close" onClick={() => close()} aria-label={t('Close')}>
          <Icon name="close" size={16} />
        </button>
        <span className="gift__icon" aria-hidden="true"><Icon name="gift" size={26} stroke={1.7} /></span>
        <p className="gift__eyebrow">{t('Sign-up offer')}</p>
        <h2 className="gift__title" id="gift-title">
          {signedIn ? <>{t('Your')} <em>{amount}</em> {t('off is ready')}</> : <>{t('Get')} <em>{amount}</em> {t('off your order')}</>}
        </h2>
        <p className="gift__text">
          {signedIn
            ? t('It comes off your next order at checkout by itself, on any product. One order per account.')
            : t('Create a free account and it comes off one order, on any product. No code to type: it is applied at checkout.')}
        </p>
        {offer.minOrder > 0 && (
          <p className="gift__fine">{t('On orders of {amount} or more.', { amount: `$${offer.minOrder}` })}</p>
        )}
        {signedIn ? (
          <Link href="/shop" className="btn btn--block gift__cta">{t('Shop now')}<Icon name="arrow" size={15} /></Link>
        ) : (
          <>
            <Link href={`/signup?next=${next}`} className="btn btn--block gift__cta"
                  onClick={() => { try { sessionStorage.setItem(ASKED, '1'); } catch { /* storage blocked */ } }}>
              {t('Sign up and save {offer}', { offer: label })}<Icon name="arrow" size={15} />
            </Link>
            <p className="gift__alt">
              {t('Already have an account?')}{' '}
              <Link href={`/login?next=${next}`} onClick={() => { try { sessionStorage.setItem(ASKED, '1'); } catch { /* storage blocked */ } }}>
                {t('Log in')}
              </Link>
            </p>
          </>
        )}
      </div>
    </>
  );
}
