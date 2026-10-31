'use client';

import { useCallback, useEffect, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import Icon from './Icon';
import { useCart } from '../lib/cart';
import { useShortlist } from '../lib/shortlist';
import { lockScroll, unlockScroll } from '../lib/scroll-lock';
import { useHeaderTheme } from '../lib/header-theme';
import CurrencySwitcher from './CurrencySwitcher';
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
/** How long each slot holds the strip. The number for the phone was asked for. */
const CONTACT_MS = 15000;
const MESSAGE_MS = 6000;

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
function AnnounceStrip({ site, items = [], inBar = false }) {
  const phone = site.phone || '';
  const messages = items.filter(m => m && m.text);

  const slots = [
    ...(phone ? [{ kind: 'contact' }] : []),
    ...messages.map(m => ({ kind: 'message', ...m })),
  ];

  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);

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
      className={inBar ? 'masthead__stepped' : 'announce'}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <div className={`${inBar ? '' : 'wrap '}announce__inner`}>
        {slots.length > 1 && (
          <button type="button" className="announce__step" onClick={() => step(-1)}
                  aria-label="Previous message">
            <Icon name="chevron" size={15} style={{ transform: 'rotate(180deg)' }} />
          </button>
        )}

        <p className="announce__slot">
          {now.kind === 'contact' ? (
            <>
              <span className="announce__label">Contact us</span>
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
                  aria-label="Next message">
            <Icon name="chevron" size={15} />
          </button>
        )}
      </div>
    </div>
  );
}

/**
 * The same number and messages running across the gap in the white bar, on
 * their own: two identical sets side by side, moved left by one set's width and
 * round again, so there is no seam. The second set is only there for that, so
 * it is hidden from screen readers and the keyboard. It stops under the pointer
 * or keyboard focus so a link can be used, and its pace follows the length of
 * the text. With reduced motion it is not shown; the stepped strip is.
 */
function AnnounceTicker({ site, items = [] }) {
  const phone = site.phone || '';
  const messages = items.filter(m => m && m.text);
  const letters = phone.length + messages.reduce((n, m) => n + m.text.length + (m.linkText || '').length, 0);
  const seconds = Math.max(18, Math.round(letters * 0.2));
  if (!letters) return null;

  return (
    <div className="ticker">
      <div className="ticker__track" style={{ '--ticker-s': `${seconds}s` }}>
        {[0, 1].map(copy => (
          <ul key={copy} className="ticker__set" aria-hidden={copy ? 'true' : undefined}>
            {phone && (
              <li>
                <span>Contact us</span>
                <a href={site.phoneHref || `tel:${phone.replace(/[^+\d]/g, '')}`} tabIndex={copy ? -1 : undefined}>
                  <Icon name="phone" size={15} />{phone}
                </a>
              </li>
            )}
            {messages.map(m => (
              <li key={m.text}>
                <span>{m.text}</span>
                {m.linkText && <Link href={m.href || '/shop'} tabIndex={copy ? -1 : undefined}>{m.linkText}</Link>}
              </li>
            ))}
          </ul>
        ))}
      </div>
    </div>
  );
}

export default function Header({ announcements = [], nav = [], site = {} }) {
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

  /* on a computer the sale closes the bar as its button, in place of its link */
  const saleLink = nav.find(item => item.accent === 'sale');

  /* What is under the header decides whether its text can be read, since the
     bar itself is translucent. Keyed on the path so the bands are re-observed
     after a route change -- the header itself never unmounts. */
  const theme = useHeaderTheme(pathname);

  useEffect(() => { setOpen(false); setExpanded(null); }, [pathname]);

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

  const logo = (
    <Link href="/" className="masthead__logo" aria-label={`${site.name || 'Tecbro'} home`}>
      <Image src="/img/brand/tecbro-logo-bar.png" alt={site.name || 'Tecbro'}
             width={994} height={258} priority className="masthead__logo-dark" />
    </Link>
  );

  return (
    <>
      <AnnounceStrip site={site} items={announcements} />

      <header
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
            aria-label={open ? 'Close menu' : 'Open menu'}
            aria-expanded={open}
          >
            <Icon name={open ? 'close' : 'menu'} size={22} />
          </button>

          <nav className="masthead__nav" aria-label="Main">
            <ul>
              {nav.map(item => (
                <li key={item.label} className={`${item.children?.length ? 'has-children' : ''}${item.accent ? ` is-${item.accent}` : ''}`}>
                  <Link href={item.href} aria-current={isCurrent(item) ? 'page' : undefined}>
                    {item.label}
                    {!!item.children?.length && <Icon name="chevron" size={14} style={{ transform: 'rotate(90deg)' }} />}
                  </Link>
                  {!!item.children?.length && (
                    <div className="submenu">
                      <ul>
                        {item.children.map(child => (
                          <li key={child.href}><Link href={child.href}>{child.label}</Link></li>
                        ))}
                      </ul>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </nav>

          {/* The strip's messages: running along the bar on a computer, as the
              orange strip over it on anything narrower. All are always rendered
              and CSS shows the right one, as with the dock. */}
          <div className="masthead__news">
            <AnnounceTicker site={site} items={announcements} />
            <AnnounceStrip site={site} items={announcements} inBar />
          </div>

          {logo}

          {/* Three controls, as symbols. Orders, Compare and Wishlist came out
              of the bar -- Orders and Compare live under Explore, and the
              wishlist is still on its own page and in the phone dock.

              On a phone only two of the three survive, and they are pulled to
              opposite ends of the bar: account at the left, basket at the
              right. Search goes on a phone: the dock's Shop is the way in
              there. On a computer it opens the search bar over this row. That split is done in CSS, so the markup stays
              one list and the handlers stay shared with the desktop bar. */}
          <div className="masthead__tools">
            {/* the currency prices are shown in (charged in US dollars) */}
            <CurrencySwitcher className="masthead__currency" />

            <button type="button" className="masthead__tool masthead__tool--btn masthead__tool--search"
                    onClick={() => setSearching(true)} aria-label="Search" aria-expanded={searching}>
              <Icon name="search" size={21} />
            </button>

            {/* Opens the drawer rather than navigating: seeing the basket
                without losing your place is the point of it. /cart is still
                reachable from inside the drawer and by direct link. */}
            <button
              type="button"
              className="masthead__tool masthead__tool--btn masthead__tool--cart"
              onClick={openDrawer}
              aria-label={`Open basket${count > 0 ? `, ${count} items` : ''}`}
            >
              <Icon name="cart" size={21} />
              {count > 0 && <b className="masthead__count" key={count}>{count}</b>}
            </button>

            {/* a page now, not a pop-up: /login and /signup, or /account */}
            <Link
              href={accountHref}
              className="masthead__tool masthead__tool--btn masthead__tool--account"
              aria-label={customer ? 'Your account' : 'Log in or create an account'}
              aria-current={onAccount ? 'page' : undefined}
            >
              <Icon name="account" size={21} />
            </Link>

            {saleLink && <Link href={saleLink.href} className="masthead__cta">{saleLink.label}</Link>}
          </div>
          <SearchBar open={searching} onClose={closeSearch} />
        </div>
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
      <nav className={`dock${compact && !open ? ' is-compact' : ''}`} aria-label="Primary">
        <Link href="/shop" className="dock__item" aria-current={pathname.startsWith('/shop') ? 'page' : undefined}>
          <Icon name="grid" size={21} /><span className="dock__label">Shop</span>
        </Link>

        <Link href="/order-tracking" className="dock__item" aria-current={pathname.startsWith('/order') ? 'page' : undefined}>
          <Icon name="account" size={21} /><span className="dock__label">Orders</span>
        </Link>

        <Link href="/wishlist" className="dock__item" aria-current={pathname.startsWith('/wishlist') ? 'page' : undefined}>
          <Icon name="heart" size={21} filled={wishlist.length > 0} /><span className="dock__label">Wishlist</span>
          {wishlist.length > 0 && <b className="dock__count">{wishlist.length}</b>}
        </Link>

        {/* Fourth, beside Top: Shop, Orders, Wishlist, Account, Top is the
            order asked for. The account was a row inside the menu for a while,
            which is not where anyone looks for it. */}
        <Link href={accountHref} className="dock__item" aria-current={onAccount ? 'page' : undefined}
              aria-label={customer ? 'Your account' : 'Log in or create an account'}>
          <Icon name="account" size={21} /><span className="dock__label">Account</span>
        </Link>

        {/* The basket moved up to the top bar, so this slot is the way back
            to the top -- and the ring around it is how far down the page you
            are, which a phone has no scrollbar to tell you. */}
        <button
          type="button"
          className="dock__item dock__item--top"
          onClick={toTop}
          aria-label="Back to the top of the page"
        >
          <ScrollRing progress={progress} size={24} /><span className="dock__label">Top</span>
        </button>
      </nav>

      {/* The desktop counterpart of the dock's Top slot. */}
      <ScrollTopFab />

      <div className={`drawer${open ? ' is-open' : ''}`} role="dialog" aria-modal="true" aria-label="Menu" hidden={!open}>
        <div className="drawer__scrim" onClick={() => setOpen(false)} />
        <div className="drawer__panel">
          <div className="drawer__top">
            {logo}
            <button type="button" onClick={() => setOpen(false)} aria-label="Close menu">
              <Icon name="close" size={22} />
            </button>
          </div>
          <nav aria-label="Mobile">
            <ul className="drawer__list">
              {nav.map(item => (
                <li key={item.label} className={item.accent ? `is-${item.accent}` : undefined}>
                  <div className="drawer__row">
                    <Link href={item.href}>{item.label}</Link>
                    {!!item.children?.length && (
                      <button
                        type="button"
                        onClick={() => setExpanded(e => (e === item.label ? null : item.label))}
                        aria-label={`Show ${item.label} categories`}
                        aria-expanded={expanded === item.label}
                      >
                        <Icon name="chevron" size={18} style={{ transform: expanded === item.label ? 'rotate(90deg)' : 'none' }} />
                      </button>
                    )}
                  </div>
                  {expanded === item.label && (
                    <ul className="drawer__sub">
                      {item.children.map(child => (
                        <li key={child.href}><Link href={child.href}>{child.label}</Link></li>
                      ))}
                    </ul>
                  )}
                </li>
              ))}
            </ul>
          </nav>
          <div className="drawer__foot">
            {site.email && <a href={`mailto:${site.email}`}>{site.email}</a>}
            {site.phone && <a href={site.phoneHref || `tel:${site.phone}`}>{site.phone}</a>}
          </div>
        </div>
      </div>
    </>
  );
}
