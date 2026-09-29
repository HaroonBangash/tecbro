'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import Icon from './Icon';
import { useCart } from '../lib/cart';
import { useShortlist } from '../lib/shortlist';

function Announcements({ items }) {
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused || items.length < 2) return;
    const t = setInterval(() => setI(n => (n + 1) % items.length), 5000);
    return () => clearInterval(t);
  }, [items.length, paused]);

  if (!items.length) return null;
  const step = dir => setI(n => (n + dir + items.length) % items.length);
  const current = items[i];

  return (
    <div
      className="announce"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <div className="wrap announce__inner">
        <button type="button" onClick={() => step(-1)} aria-label="Previous announcement">
          <Icon name="chevron" size={16} style={{ transform: 'rotate(180deg)' }} />
        </button>
        <p aria-live="polite">
          {current.text}{' '}
          {current.linkText && <Link href={current.href || '/shop'}>{current.linkText}</Link>}
        </p>
        <button type="button" onClick={() => step(1)} aria-label="Next announcement">
          <Icon name="chevron" size={16} />
        </button>
      </div>
    </div>
  );
}

export default function Header({ announcements = [], nav = [], site = {} }) {
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState(null);
  const [shrunk, setShrunk] = useState(false);
  const pathname = usePathname();
  const { count } = useCart();
  const { wishlist, compare } = useShortlist();

  useEffect(() => { setOpen(false); setExpanded(null); }, [pathname]);

  useEffect(() => {
    const onScroll = () => setShrunk(window.scrollY > 40);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // lock the page behind the drawer, and let Escape close it
  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = e => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => { document.body.style.overflow = previous; window.removeEventListener('keydown', onKey); };
  }, [open]);

  /** A nav item is current when the path matches it or any of its children. */
  const isCurrent = item => {
    const paths = [item.href, ...(item.children || []).map(c => c.href)];
    return paths.some(href => href !== '/' && pathname.startsWith(href)) || pathname === item.href;
  };

  const logo = (
    <Link href="/" className="masthead__logo" aria-label={`${site.name || 'Tecbro'} home`}>
      <Image src="/img/brand/tecbro-logo.png" alt={site.name || 'Tecbro'} width={330} height={94} priority />
    </Link>
  );

  return (
    <>
      <Announcements items={announcements} />

      <header className={`masthead${shrunk ? ' is-shrunk' : ''}`}>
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
                <li key={item.label} className={item.children?.length ? 'has-children' : ''}>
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

          <div className="masthead__tools">
            <Link href="/shop" className="masthead__tool masthead__tool--wide">
              <Icon name="search" size={19} /><span>Search</span>
            </Link>
            <Link href="/order-tracking" className="masthead__tool masthead__tool--wide">
              <Icon name="account" size={19} /><span>Orders</span>
            </Link>
            <Link href="/compare" className="masthead__tool masthead__tool--wide">
              <Icon name="compare" size={19} /><span>Compare</span>
              {compare.length > 0 && <b className="masthead__count">{compare.length}</b>}
            </Link>
            <Link href="/wishlist" className="masthead__tool masthead__tool--wide">
              <Icon name="heart" size={19} filled={wishlist.length > 0} /><span>Wishlist</span>
              {wishlist.length > 0 && <b className="masthead__count">{wishlist.length}</b>}
            </Link>
            <Link href="/cart" className="masthead__tool">
              <Icon name="cart" size={19} /><span>Cart</span>
              {count > 0 && <b className="masthead__count">{count}</b>}
            </Link>
          </div>
        </div>
      </header>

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
