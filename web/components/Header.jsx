'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import Icon from './Icon';
import { useCart } from '../lib/cart';
import { useShortlist } from '../lib/shortlist';
import { lockScroll, unlockScroll } from '../lib/scroll-lock';
import { useHeaderTheme } from '../lib/header-theme';
import AccountPanel from './AccountPanel';

/**
 * The strip above the header.
 *
 * It used to rotate three marketing lines. It carries the contact details
 * instead -- the number and the address -- because that is what someone scans
 * the top of a page for, and a rotating claim is not something anyone waits
 * out to read.
 */
function ContactStrip({ site }) {
  const phone = site.phone || '';
  const email = site.email || '';
  if (!phone && !email) return null;

  return (
    <div className="announce">
      <div className="wrap announce__inner">
        <span className="announce__label">Contact us</span>
        {phone && (
          <a href={site.phoneHref || `tel:${phone.replace(/[^+\d]/g, '')}`} className="announce__link">
            <Icon name="phone" size={15} />
            <span>{phone}</span>
          </a>
        )}
        {email && (
          <a href={`mailto:${email}`} className="announce__link">
            <Icon name="email" size={15} />
            <span>{email}</span>
          </a>
        )}
      </div>
    </div>
  );
}

export default function Header({ announcements = [], nav = [], site = {} }) {
  const [open, setOpen] = useState(false);
  const [acct, setAcct] = useState(false);
  const [expanded, setExpanded] = useState(null);
  const [shrunk, setShrunk] = useState(false);

  const pathname = usePathname();
  const { count, openDrawer } = useCart();
  const { wishlist, compare } = useShortlist();

  /* What is under the header decides whether its text can be read, since the
     bar itself is translucent. Keyed on the path so the bands are re-observed
     after a route change -- the header itself never unmounts. */
  const theme = useHeaderTheme(pathname);

  useEffect(() => { setOpen(false); setExpanded(null); setAcct(false); }, [pathname]);

  /**
   * Header state from scroll position.
   *
   * Only `shrunk` now. The bar used to slide away while scrolling down and
   * return on the way up; it is wanted in place at all times instead, so the
   * bar stays and merely gets shorter past the fold.
   */
  useEffect(() => {
    let ticking = false;

    const update = () => {
      ticking = false;
      setShrunk(window.scrollY > 40);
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

  /* The reversed logo already exists; this picks it rather than filtering the
     artwork. Both are rendered and swapped by CSS opacity so neither has to be
     fetched mid-scroll, which is what made the swap flash. */
  const logo = (
    <Link href="/" className="masthead__logo" aria-label={`${site.name || 'Tecbro'} home`}>
      <Image src="/img/brand/tecbro-logo.png" alt={site.name || 'Tecbro'}
             width={330} height={94} priority className="masthead__logo-dark" />
      <Image src="/img/brand/tecbro-logo-light.png" alt="" aria-hidden="true"
             width={330} height={94} priority className="masthead__logo-light" />
    </Link>
  );

  return (
    <>
      <ContactStrip site={site} />

      <header
        className={`masthead masthead--${theme}${shrunk ? ' is-shrunk' : ''}`}
        data-theme={theme}
      >
        <div className="wrap masthead__inner">
          <button
            type="button"
            className="masthead__burger"
            onClick={() => setOpen(true)}
            aria-label="Open menu"
            aria-expanded={open}
          >
            <Icon name="menu" size={22} />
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

          {logo}

          {/* Three controls, as symbols. Orders, Compare and Wishlist came out
              of the bar -- Orders and Compare live under Explore, and the
              wishlist is still on its own page and in the phone dock.

              On a phone only two of the three survive, and they are pulled to
              opposite ends of the bar: account at the left, basket at the
              right. Search goes, because it is a link to /shop and the dock
              already has one. That split is done in CSS, so the markup stays
              one list and the handlers stay shared with the desktop bar. */}
          <div className="masthead__tools">
            <Link href="/shop" className="masthead__tool masthead__tool--search" aria-label="Search">
              <Icon name="search" size={21} />
            </Link>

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

            <div className="acct">
              <button
                type="button"
                className="masthead__tool masthead__tool--btn"
                onClick={() => setAcct(a => !a)}
                aria-expanded={acct}
                aria-label="Log in or create an account"
              >
                <Icon name="account" size={21} />
              </button>
              {acct && <AccountPanel onClose={() => setAcct(false)} />}
            </div>
          </div>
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
      <nav className="dock" aria-label="Primary">
        <button
          type="button"
          className={`dock__item${open ? ' is-on' : ''}`}
          onClick={() => setOpen(o => !o)}
          aria-expanded={open}
          aria-label={open ? 'Close menu' : 'Open menu'}
        >
          <Icon name={open ? 'close' : 'menu'} size={21} />
          <span>Menu</span>
        </button>

        <Link href="/shop" className="dock__item" aria-current={pathname.startsWith('/shop') ? 'page' : undefined}>
          <Icon name="grid" size={21} /><span>Shop</span>
        </Link>

        <Link href="/order-tracking" className="dock__item" aria-current={pathname.startsWith('/order') ? 'page' : undefined}>
          <Icon name="account" size={21} /><span>Orders</span>
        </Link>

        <Link href="/wishlist" className="dock__item" aria-current={pathname.startsWith('/wishlist') ? 'page' : undefined}>
          <Icon name="heart" size={21} filled={wishlist.length > 0} /><span>Wishlist</span>
          {wishlist.length > 0 && <b className="dock__count">{wishlist.length}</b>}
        </Link>

        {/* The basket moved up to the top bar, so this slot is the way back
            to the top of the page -- the thing a long homepage most wants and
            the one journey the dock could not otherwise make. Native smooth
            scrolling, and an instant jump for anyone who has asked not to be
            moved around. */}
        <button
          type="button"
          className="dock__item"
          onClick={() => window.scrollTo({
            top: 0,
            behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
          })}
          aria-label="Back to the top of the page"
        >
          <Icon name="top" size={21} /><span>Top</span>
        </button>
      </nav>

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
                <li key={item.label}>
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
