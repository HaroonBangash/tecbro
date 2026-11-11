'use client';

import { useEffect, useRef, useState } from 'react';
import Link from '../lib/i18n/Link';
import { useRouter, useT, useLocale } from '../lib/i18n/client';
import Icon from './Icon';
import { useAccount } from '../lib/account';
import { formatDate, price } from '../lib/format';

/**
 * A signed-in shopper's page: who they are, how they sign in, and their
 * orders. Signed out, it sends them to log in and back here after.
 *
 * Order totals are in US dollars, whatever currency the shop is showing:
 * they are the amounts that were charged.
 */
const PROVIDER = { google: 'Google', facebook: 'Facebook', apple: 'Apple' };

export default function AccountView() {
  const router = useRouter();
  const t = useT();
  const locale = useLocale();
  const { customer, ready, logout } = useAccount();
  const [orders, setOrders] = useState(null);
  const leaving = useRef(false);      // logging out goes home, not to the log-in page

  useEffect(() => {
    if (ready && !customer && !leaving.current) router.replace('/login?next=/account');
  }, [ready, customer, router]);

  useEffect(() => {
    if (!customer) return;
    fetch('/api/account/orders', { cache: 'no-store', credentials: 'same-origin' })
      .then(r => r.json()).then(d => setOrders(d.orders || [])).catch(() => setOrders([]));
  }, [customer]);

  if (!ready || !customer) {
    return <section className="section"><div className="wrap"><p className="muted">{t('Loading your account…')}</p></div></section>;
  }

  const first = (customer.name || '').split(/\s+/)[0];
  const ways = [customer.hasPassword && t('Email and password'), ...customer.linked.map(p => PROVIDER[p])].filter(Boolean);

  return (
    <section className="section account" data-clarity-mask="true">
      <div className="wrap">
        <div className="account__head">
          <h1 className="h-hero">{first ? t('Hello, {name}', { name: first }) : t('Your account')}</h1>
          <button type="button" className="btn btn--ghost" onClick={async () => { leaving.current = true; await logout(); router.push('/'); }}>
            {t('Log out')}<Icon name="arrow" size={15} />
          </button>
        </div>

        <div className="account__grid">
          <div className="account__box">
            <h2 className="eyebrow">{t('Your details')}</h2>
            <dl>
              {customer.name && <><dt>{t('Name')}</dt><dd>{customer.name}</dd></>}
              <dt>{t('Email')}</dt><dd>{customer.email}</dd>
              <dt>{t('Signs in with')}</dt><dd>{ways.join(', ')}</dd>
            </dl>
          </div>

          <div className="account__box account__orders">
            <h2 className="eyebrow">{t('Your orders')}</h2>
            {orders === null ? <p className="muted">{t('Loading…')}</p> : orders.length === 0 ? (
              <div>
                <p>{t('No orders yet. Orders you place while logged in will appear here.')}</p>
                <Link href="/shop" className="btn btn--sm">{t('Start shopping')}<Icon name="arrow" size={15} /></Link>
              </div>
            ) : (
              <ul>
                {orders.map(o => (
                  <li key={o.reference}>
                    <Link href={`/order/${o.reference}`}>
                      <b>{o.reference}</b>
                      <span>{formatDate(o.createdAt, locale)} · {o.count === 1 ? t('1 item') : t('{count} items', { count: o.count })}</span>
                      <span className={`account__status account__status--${o.status}`}>{t(o.status)}</span>
                      <strong>{price(o.total)}</strong>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            {!customer.verified && (
              <p className="fineprint">{t('Placed an order before you had an account?')} <Link href="/order-tracking">{t('Track it')}</Link> {t('with its reference and email.')}</p>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
