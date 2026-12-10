'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter, useT, useLang } from '../lib/i18n/client';
import { apiUrl } from '../lib/i18n/config';
import Icon from './Icon';
import { useAccount, accountApi } from '../lib/account';
import { useShortlist } from '../lib/shortlist';
import { useCart } from '../lib/cart';
import {
  Overview, Orders, Wishlist, Basket, Deals, Sizes, Addresses, Payments, Details,
} from './account/sections';
import { Returns } from './account/Returns';

/**
 * A signed-in shopper's page (Nov 2026): a menu down the side (along the top
 * on a phone) and one section at a time --
 *
 *   Overview         counts, the latest order, the default address, deals
 *   Orders           every order placed while signed in
 *   Returns          send items back from a shipped order; their requests
 *   Wishlist         saved products (kept with the account)
 *   Basket           what is in it now (kept with the account)
 *   Deals            the sale running now and the kit discounts, those in
 *                    their saved sizes first
 *   My sizes         a size for each kind of garment and their measurements;
 *                    the product pages choose that size for them
 *   Addresses        delivery addresses, one the default; the checkout offers them
 *   Payment methods  cards saved with the payment processor (none kept here)
 *   Account details  name, sign-in methods, password
 *
 * The section is in the address (?tab=sizes), so a link can open one and
 * Back steps between them. Signed out, it sends them to log in and back here.
 */
export const TABS = [
  ['overview', 'Overview', 'grid'],
  ['orders', 'Orders', 'package'],
  ['returns', 'Returns', 'return'],
  ['wishlist', 'Wishlist', 'heart'],
  ['basket', 'Basket', 'cart'],
  ['deals', 'Deals', 'tag'],
  ['sizes', 'My sizes', 'ruler'],
  ['addresses', 'Addresses', 'pin'],
  ['payments', 'Payment methods', 'card'],
  ['details', 'Account details', 'account'],
];
const ids = TABS.map(([id]) => id);
const tabFromUrl = () => {
  const v = new URLSearchParams(window.location.search).get('tab');
  return ids.includes(v) ? v : 'overview';
};

export default function AccountView() {
  const router = useRouter();
  const t = useT();
  const lang = useLang();
  const { customer, ready, logout } = useAccount();
  const { wishlist } = useShortlist();
  const cart = useCart();
  const leaving = useRef(false);      // logging out goes home, not to the log-in page
  const [tab, setTab] = useState('overview');

  const [orders, setOrders] = useState(null);
  const [addresses, setAddresses] = useState(null);
  const [shop, setShop] = useState({ products: null, sale: {}, bundles: [] });

  useEffect(() => {
    if (ready && !customer && !leaving.current) router.replace('/login?next=/account');
  }, [ready, customer, router]);

  /* the section in the address, and Back between sections */
  useEffect(() => {
    setTab(tabFromUrl());
    const back = () => setTab(tabFromUrl());
    window.addEventListener('popstate', back);
    return () => window.removeEventListener('popstate', back);
  }, []);
  /* on a phone the menu is a row that scrolls sideways: the open section's
     button is brought into view (sideways only -- the page does not move) */
  useEffect(() => {
    const ul = document.querySelector('.acct__nav ul');
    const on = ul?.querySelector('[aria-current="page"]')?.parentElement;
    if (!ul || !on || ul.scrollWidth <= ul.clientWidth) return;
    ul.scrollTo({ left: on.offsetLeft - (ul.clientWidth - on.offsetWidth) / 2, behavior: 'smooth' });
  }, [tab]);

  const go = useCallback(id => {
    setTab(id);
    const url = new URL(window.location.href);
    if (id === 'overview') url.searchParams.delete('tab'); else url.searchParams.set('tab', id);
    window.history.pushState(null, '', url);
    const main = document.querySelector('.acct__main');
    if (main && main.getBoundingClientRect().top < 0) main.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }, []);

  /* what the sections share: orders, addresses, and the shop's products and offers */
  const id = customer?.id;
  useEffect(() => {
    if (!id) return;
    fetch('/api/account/orders', { cache: 'no-store', credentials: 'same-origin' })
      .then(r => r.json()).then(d => setOrders(d.orders || [])).catch(() => setOrders([]));
    accountApi('addresses').then(r => setAddresses(r.ok ? r.data.addresses || [] : []));
  }, [id]);
  useEffect(() => {
    if (!id) return;
    const json = u => fetch(apiUrl(u, lang)).then(r => (r.ok ? r.json() : null)).catch(() => null);
    Promise.all([json('/api/products'), json('/api/content/shop.sale'), json('/api/content/home.bundles')])
      .then(([p, sale, bundles]) => setShop({
        products: p?.items || [], sale: sale || {},
        bundles: (bundles?.items || []).filter(b => (b.products || []).length >= 2),
      }));
  }, [id, lang]);

  if (!ready || !customer) {
    return <section className="section"><div className="wrap"><p className="muted">{t('Loading your account…')}</p></div></section>;
  }

  const first = (customer.name || '').split(/\s+/)[0];
  const counts = { orders: orders?.length, wishlist: wishlist.length, basket: cart.count };
  const shared = { orders, addresses, setAddresses, shop, go };
  const Section = { overview: Overview, orders: Orders, returns: Returns, wishlist: Wishlist, basket: Basket, deals: Deals,
    sizes: Sizes, addresses: Addresses, payments: Payments, details: Details }[tab];

  return (
    <section className="section acct" data-clarity-mask="true">
      <div className="wrap">
        <div className="acct__head">
          <div>
            <p className="eyebrow">{t('Your account')}</p>
            <h1 className="h-hero">{first ? t('Hello, {name}', { name: first }) : t('Your account')}</h1>
            <p className="acct__email">{customer.email}</p>
          </div>
          <button type="button" className="btn btn--ghost" onClick={async () => { leaving.current = true; await logout(); router.push('/'); }}>
            {t('Log out')}<Icon name="arrow" size={15} />
          </button>
        </div>

        <div className="acct__layout">
          <nav className="acct__nav" aria-label={t('Your account')}>
            <ul>
              {TABS.map(([key, label, icon]) => (
                <li key={key}>
                  <button type="button" className="acct__navlink" aria-current={tab === key ? 'page' : undefined} onClick={() => go(key)}>
                    <Icon name={icon} size={18} />
                    <span>{t(label)}</span>
                    {counts[key] > 0 && <em className="acct__count">{counts[key]}</em>}
                  </button>
                </li>
              ))}
            </ul>
          </nav>

          <div className="acct__main">
            <Section {...shared} />
          </div>
        </div>
      </div>
    </section>
  );
}
