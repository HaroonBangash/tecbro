'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import Link from '../lib/i18n/Link';
import { usePath as usePathname, useT } from '../lib/i18n/client';
import Icon from './Icon';
import { useCart } from '../lib/cart';
import { useShortlist } from '../lib/shortlist';
import { lockScroll, unlockScroll } from '../lib/scroll-lock';
import { useHeaderTheme } from '../lib/header-theme';
import CurrencySwitcher from './CurrencySwitcher';
import LanguageSwitcher from './LanguageSwitcher';
import ThemeToggle from './ThemeToggle';
import { useAccount } from '../lib/account';
import SearchBar from './SearchBar';
import ScrollTopFab, { ScrollRing, useScrollProgress, toTop } from './ScrollTop';

/**
 * The strip above the header.
 *
 * It used to rotate three marketing lines. It carries the contact details
 * instead -- the number and the address -- because that is what someone scans
 * the top of a page for, and a rotating claim is not something anyone waits
 * out to read.
 */
/** How long each slot holds the strip. The number held for fifteen seconds at
    first, which read as a strip that never changed; it moves on sooner now. */
const CONTACT_MS = 6000;
const MESSAGE_MS = 5000;

/**
 * The orange strip: the phone number, then the standing messages, on a loop.
 *
 * It was three rotating messages, then only the contact details. It is both
 * now -- the number first and held for fifteen seconds, which is long enough
 * to read and dial, then each message in turn before it comes back round.
 *
 * The email came out. The number is the one worth putting in front of someone
 * who is deciding, and two addresses in a strip this size left neither of them
 * room to breathe.
 *
 * A timeout per slot rather than one interval, because the slots are not all
 * the same length.
 *
 * No aria-live: content that changes on its own every few seconds should not
 * interrupt a screen reader mid-sentence, and the arrows are there for anyone
 * who wants to move through it deliberately.
 */
function AnnounceStrip({ site, items = [] }) {
  const t = useT();
  const phone = site.phone || '';
  const messages = items.filter(m => m && m.text);

  const slots = [
    ...(phone ? [{ kind: 'contact' }] : []),
    ...messages.map(m => ({ kind: 'message', ...m })),
  ];

  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  /* paused while a mouse is over it, to read or click. Not on a touch: a tap
     sends "enter" and never "leave", which stopped the strip for good. */
  const hover = on => e => { if (e.pointerType === 'mouse') setPaused(on); };

  useEffect(() => {
    if (paused || slots.length < 2) return;
    const ms = slots[i]?.kind === 'contact' ? CONTACT_MS : MESSAGE_MS;
    const t = setTimeout(() => setI(n => (n + 1) % slots.length), ms);
    return () => clearTimeout(t);
  }, [i, paused, slots.length]);

  if (!slots.length) return null;
  const step = d => setI(n => (n + d + slots.length) % slots.length);
  const now = slots[Math.min(i, slots.length - 1)];

  return (
    <div
      className="announce"
      onPointerEnter={hover(true)}
      onPointerLeave={hover(false)}
    >
      <div className="wrap announce__inner">
        {slots.length > 1 && (
          <button type="button" className="announce__step" onClick={() => step(-1)}
                  aria-label={t('Previous message')}>
            <Icon name="chevron" size={15} style={{ transform: 'rotate(180deg)' }} />
          </button>
        )}

        {/* keyed on the slot, so each one slides in rather than swapping */}
        <p className="announce__slot" key={i}>
          {now.kind === 'contact' ? (
            <>
              <span className="announce__label">{t('Contact us')}</span>
              <a href={site.phoneHref || `tel:${phone.replace(/[^+\d]/g, '')}`} className="announce__link">
                <Icon name="phone" size={15} />
                <span>{phone}</span>
              </a>
            </>
          ) : (
            <>
              {now.text}{' '}
              {now.linkText && <Link href={now.href || '/shop'} className="announce__cta">{now.linkText}</Link>}
            </>
          )}
        </p>

        {slots.length > 1 && (
          <button type="button" className="announce__step" onClick={() => step(1)}
                  aria-label={t('Next message')}>
            <Icon name="chevron" size={15} />
          </button>
        )}
      </div>
    </div>
  );
}

export default function Header({ announcements = [], nav = [], site = {}, darkMode = true }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [searching, setSearching] = useState(false);
  const closeSearch = useCallback(() => setSearching(false), []);
  const [expanded, setExpanded] = useState(null);
  const [shrunk, setShrunk] = useState(false);
  const [compact, setCompact] = useState(false);   // the phone dock, tucked in while scrolling down

  const pathname = usePathname();
  const { count, openDrawer } = useCart();
  const progress = useScrollProgress();
  const { wishlist, compare } = useShortlist();
  /* the account symbol goes to your account when signed in, to log in when not */
  const { customer } = useAccount();
  const accountHref = customer ? '/account' : '/login';
  const onAccount = /^\/(account|login|signup)(\/|$)/.test(pathname);

  /* What is under the header decides whether its text can be read, since the
     bar itself is translucent. Keyed on the path so the bands are re-observed
     after a route change -- the header itself never unmounts. */
  const theme = useHeaderTheme(pathname);

  useEffect(() => { setOpen(false); setExpanded(null); }, [pathname]);

  /* the bar's height as it is now (it shrinks on scroll, and differs by
     screen), as --masthead-now, for what sticks under it: the promotion
     strip on the listing pages (SubpageHead) */
  const bar = useRef(null);
  useEffect(() => {
    const el = bar.current;
    if (!el) return;
    /* the size from the observer itself (it reports once on observing), not
       measured as React starts -- that forced a restyle of the whole page
       (speed) -- and set only when it changes: a property on <html> restyles
       everything under it */
    let last = '';
    const ro = new ResizeObserver(([entry]) => {
      const h = entry.borderBoxSize?.[0]?.blockSize ?? entry.target.getBoundingClientRect().height;
      const v = `${h}px`;
      if (v !== last) { last = v; document.documentElement.style.setProperty('--masthead-now', v); }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  /**
   * Header state from scroll position.
   *
   * Only `shrunk` now. The bar used to slide away while scrolling down and
   * return on the way up; it is wanted in place at all times instead, so the
   * bar stays and merely gets shorter past the fold.
   */
  useEffect(() => {
    let ticking = false;
    /* The phone dock tucks into a small capsule while you scroll down, the way
       Instagram's tab bar does, and opens again as soon as you scroll back up
       or reach the top. A little travel is needed either way, so the small
       wobble of a resting thumb does not flick it. */
    let lastY = window.scrollY, turnY = lastY, dir = 0;

    const update = () => {
      ticking = false;
      const y = window.scrollY;
      setShrunk(y > 40);
      const d = y > lastY ? 1 : y < lastY ? -1 : 0;
      if (d && d !== dir) { dir = d; turnY = lastY; }
      lastY = y;
      if (y < 80) setCompact(false);
      else if (dir === 1 && y - turnY > 24) setCompact(true);
      else if (dir === -1 && turnY - y > 16) setCompact(false);
    };

    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(update);
    };

    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // lock the page behind the drawer, and let Escape close it. lockScroll also
  // stops Lenis; hiding body overflow alone leaves it gliding underneath.
  useEffect(() => {
    if (!open) return;
    lockScroll();
    const onKey = e => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => { unlockScroll(); window.removeEventListener('keydown', onKey); };
  }, [open]);

  /** A nav item is current when the path matches it or any of its children. */
  const isCurrent = item => {
    const paths = [item.href, ...(item.children || []).map(c => c.href)];
    return paths.some(href => href !== '/' && pathname.startsWith(href)) || pathname === item.href;
  };

  /* The brand's logo in the bar, the menu and the phone's bar: the shop's
     artwork of 25 Nov 2026 without the tagline (tecbro-logo-bar-v2.png,
     scripts/clean-logo.mjs), so the name reads larger in the bar's small
     space. The footer keeps the version with "Safety Supplies & Tactical
     Gear" under it. The bar is white on
     every page (HEADER, SOLID in components.css), so there is no reversed
     version to swap to. */
  const logo = () => (
    <Link href="/" className="masthead__logo" aria-label={t('{name} home', { name: site.name || 'Tecbro' })}>
      <Image src="/img/brand/tecbro-logo-bar-v2.png" alt={site.name || 'Tecbro'}
             width={1740} height={438} priority sizes="220px" className="masthead__logo-dark" />
      {/* the dark theme's: blue and black, with clean edges, on the orange bar;
          light blue and white in the dark menu (scripts/clean-logo.mjs). CSS shows one. */}
      <Image src="/img/brand/tecbro-logo-bar-v2.png" alt=""
             width={1740} height={438} sizes="220px" className="masthead__logo-ink" />
      <Image src="/img/brand/tecbro-logo-bar-v2-night.png" alt=""
             width={1740} height={438} sizes="220px" className="masthead__logo-night" />
    </Link>
  );

  return (
    <>
      <AnnounceStrip site={site} items={announcements} />

      <header
        ref={bar}
        className={`masthead masthead--${theme}${shrunk ? ' is-shrunk' : ''}`}
        data-theme={theme}
      >
        <div className="wrap masthead__inner">
          {/* On a phone this is the left-hand control, in the corner the
              account used to hold. The account went into the menu: one way in
              is easier to find than two, and the basket is the other thing
              worth a permanent corner. */}
          <button
            type="button"
            className="masthead__burger"
            onClick={() => setOpen(o => !o)}
            aria-label={open ? t('Close menu') : t('Open menu')}
            aria-expanded={open}
          >
            <Icon name={open ? 'close' : 'menu'} size={22} />
          </button>

          <nav className="masthead__nav" aria-label={t('Main')}>
            <ul>
              {nav.map(item => (
                <li key={item.label} className={`${item.children?.length ? 'has-children' : ''}${item.accent ? ` is-${item.accent}` : ''}`}>
                  <Link href={item.href} aria-current={isCurrent(item) ? 'page' : undefined}>
                    {item.label}
                    {!!item.children?.length && <Icon name="chevron" size={14} className="masthead__chev" />}
                  </Link>
                  {/* the section's name over its links, which hang off a line;
                      Shop ends with a way to everything */}
                  {!!item.children?.length && (
                    <div className="submenu">
                      <p className="submenu__title">{item.label}</p>
                      <ul>
                        {item.children.map(child => (
                          <li key={child.href}><Link href={child.href}>{child.label}</Link></li>
                        ))}
                        {item.href === '/shop' && !item.children.some(c => c.href === '/shop') && (
                          <li className="submenu__all"><Link href="/shop">{t('View All Products')}</Link></li>
                        )}
                      </ul>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </nav>

          {logo()}

          {/* Three controls, as symbols. Orders, Compare and Wishlist came out
              of the bar -- Orders and Compare live under Explore, and the
              wishlist is still on its own page and in the phone dock.

              On a phone only two of the three survive, and they are pulled to
              opposite ends of the bar: account at the left, basket at the
              right. Search goes on a phone: the dock's Shop is the way in
              there. On a computer it opens the search bar over this row. That split is done in CSS, so the markup stays
              one list and the handlers stay shared with the desktop bar. */}
          <div className="masthead__tools">
            {/* English or Spanish, then the currency prices are shown in
                (charged in US dollars) */}
            <LanguageSwitcher className="masthead__langs" dropdown />
            <CurrencySwitcher className="masthead__currency" />

            <button type="button" className="masthead__tool masthead__tool--btn masthead__tool--search"
                    onClick={() => setSearching(true)} aria-label={t('Search')} aria-expanded={searching}>
              <Icon name="search" size={21} />
            </button>

            {/* Opens the drawer rather than navigating: seeing the basket
                without losing your place is the point of it. /cart is still
                reachable from inside the drawer and by direct link. */}
            <button
              type="button"
              className="masthead__tool masthead__tool--btn masthead__tool--cart"
              onClick={openDrawer}
              aria-label={count > 0 ? (count === 1 ? t('Open basket, 1 item') : t('Open basket, {count} items', { count })) : t('Open basket')}
            >
              <Icon name="cart" size={21} />
              {count > 0 && <b className="masthead__count" key={count}>{count}</b>}
            </button>

            {/* a page now, not a pop-up: /login and /signup, or /account */}
            <Link
              href={accountHref}
              className="masthead__tool masthead__tool--btn masthead__tool--account"
              aria-label={customer ? t('Your account') : t('Log in or create an account')}
              aria-current={onAccount ? 'page' : undefined}
            >
              <Icon name="account" size={21} />
            </Link>
          </div>
        </div>
        <SearchBar open={searching} onClose={closeSearch} />
      </header>

      {/* The phone dock.
          Rendered always and shown by CSS below 768px rather than mounted
          conditionally, so there is no hydration mismatch and no flash of the
          wrong navigation on first paint. Every control here is the same
          component and handler as its counterpart in the top bar.

          Menu sits in the dock rather than staying as a burger at the top:
          the point of moving navigation down is that it is reachable with one
          thumb, and leaving the way into the rest of the site at the far top
          corner would have defeated that. */}
      <nav className={`dock${compact && !open ? ' is-compact' : ''}`} aria-label={t('Primary')}>
        <Link href="/shop" className="dock__item" aria-current={pathname.startsWith('/shop') ? 'page' : undefined}>
          <Icon name="grid" size={21} /><span className="dock__label">{t('Shop')}</span>
        </Link>

        <Link href="/order-tracking" className="dock__item" aria-current={pathname.startsWith('/order') ? 'page' : undefined}>
          <Icon name="account" size={21} /><span className="dock__label">{t('Orders')}</span>
        </Link>

        <Link href="/wishlist" className="dock__item" aria-current={pathname.startsWith('/wishlist') ? 'page' : undefined}>
          <Icon name="heart" size={21} filled={wishlist.length > 0} /><span className="dock__label">{t.lang === 'en' ? 'Wishlist' : t('Wishlist (dock)')}</span>
          {wishlist.length > 0 && <b className="dock__count">{wishlist.length}</b>}
        </Link>

        {/* Fourth, beside Top: Shop, Orders, Wishlist, Account, Top is the
            order asked for. The account was a row inside the menu for a while,
            which is not where anyone looks for it. */}
        <Link href={accountHref} className="dock__item" aria-current={onAccount ? 'page' : undefined}
              aria-label={customer ? t('Your account') : t('Log in or create an account')}>
          <Icon name="account" size={21} /><span className="dock__label">{t('Account')}</span>
        </Link>

        {/* The basket moved up to the top bar, so this slot is the way back
            to the top -- and the ring around it is how far down the page you
            are, which a phone has no scrollbar to tell you. */}
        <button
          type="button"
          className="dock__item dock__item--top"
          onClick={toTop}
          aria-label={t('Back to the top of the page')}
        >
          <ScrollRing progress={progress} size={24} /><span className="dock__label">{t('Top')}</span>
        </button>
      </nav>

      {/* The desktop counterpart of the dock's Top slot. */}
      <ScrollTopFab />

      <div className={`drawer${open ? ' is-open' : ''}`} role="dialog" aria-modal="true" aria-label={t('Menu')} hidden={!open}>
        <div className="drawer__scrim" onClick={() => setOpen(false)} />
        {/* built when opened: hidden, it was 70 elements on every page of
            every visit, mostly on screens where it never opens (speed) */}
        {open && <div className="drawer__panel">
          <div className="drawer__top">
            {logo()}
            <button type="button" onClick={() => setOpen(false)} aria-label={t('Close menu')}>
              <Icon name="close" size={22} />
            </button>
          </div>
          <nav aria-label={t('Mobile')}>
            <ul className="drawer__list">
              {nav.map(item => (
                <li key={item.label} className={[item.accent && `is-${item.accent}`, expanded === item.label && 'is-open'].filter(Boolean).join(' ') || undefined}>
                  <div className="drawer__row">
                    <Link href={item.href}>{item.label}</Link>
                    {!!item.children?.length && (
                      <button
                        type="button"
                        onClick={() => setExpanded(e => (e === item.label ? null : item.label))}
                        aria-label={t('Show {name} categories', { name: item.label })}
                        aria-expanded={expanded === item.label}
                      >
                        <Icon name="chevron" size={18} style={{ transform: expanded === item.label ? 'rotate(-90deg)' : 'none' }} />
                      </button>
                    )}
                  </div>
                  {/* as the desktop's panel: the section's name, then its links
                      down a thin line, Shop ending with a way to everything */}
                  {expanded === item.label && (
                    <div className="drawer__sub">
                      <p className="drawer__subtitle">{item.label}</p>
                      <ul>
                        {item.children.map(child => (
                          <li key={child.href}><Link href={child.href}>{child.label}</Link></li>
                        ))}
                        {item.href === '/shop' && !item.children.some(c => c.href === '/shop') && (
                          <li className="drawer__all"><Link href="/shop">{t('View All Products')}</Link></li>
                        )}
                      </ul>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </nav>
          <div className="drawer__foot">
            <div className="drawer__contact">
              {site.email && <a href={`mailto:${site.email}`}>{site.email}</a>}
              {site.phone && <a href={site.phoneHref || `tel:${site.phone}`}>{site.phone}</a>}
            </div>
            {/* on a phone the currency lives here, beside the contact details,
                which leaves the bar to the menu, the logo and the basket */}
            <div className="drawer__prefs">
              {/* only while the admin offers dark mode (layout.jsx) */}
              {darkMode && <ThemeToggle className="drawer__theme" />}
              <LanguageSwitcher className="drawer__langs" />
              <CurrencySwitcher className="drawer__currency" />
            </div>
          </div>
        </div>}
      </div>
    </>
  );
}
