'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { usePath as usePathname, useT } from '../lib/i18n/client';
import Image from 'next/image';
import Link from '../lib/i18n/Link';
import Icon from './Icon';
import { imageUrl } from '../lib/format';
import { lockScroll, unlockScroll } from '../lib/scroll-lock';
import { saleSummary } from '../lib/sale';

/**
 * The sale pop-up: a portrait card with the offer over a photograph.
 *
 * The offer is the sale itself, not copy: the percentage and the number of
 * products come from `shop.sale`, the same definition the basket prices
 * against, so the pop-up cannot promise more than the checkout gives. With no
 * sale running it never appears. Everything else -- the photograph, the
 * wording, the delay, how long a dismissal lasts -- is `home.salePopup`.
 *
 * Shown on every visit (Nov 2026, at the shop's request: a client on a phone
 * saw it once and then not for a week), a few seconds after the visitor
 * arrives. Once closed it stays closed for the rest of that visit -- until
 * they have been away for `quietMinutes` (30) -- so it does not come back
 * on every page they open. Never on the basket, checkout or order pages,
 * where it would interrupt someone already buying.
 *
 * Headless browsers (the site's own automated tests) never see it: a dialog
 * appearing over every page partway through a test would block it.
 */

/* { closed: when it was closed, seen: the visitor's last page } */
const KEY = 'tecbro.salePopup.visit';
const QUIET = /^\/(cart|checkout|order)/;

export default function SalePopup({ block = {}, sale = {} }) {
  const t = useT();
  const pathname = usePathname() || '/';
  const [open, setOpen] = useState(false);
  const closeRef = useRef(null);
  const panelRef = useRef(null);
  const returnTo = useRef(null);

  /* each product can have its own discount: the biggest, and "up to" when they differ */
  const { percent, count, uniform } = saleSummary(sale);
  const live = block.enabled !== false && percent > 0 && count > 0;

  useEffect(() => {
    if (!live || QUIET.test(pathname)) return;
    if (/HeadlessChrome/.test(navigator.userAgent)) return;
    try {
      const v = JSON.parse(localStorage.getItem(KEY) || '{}');
      const now = Date.now();
      const sameVisit = v.seen && now - v.seen < (block.quietMinutes ?? 30) * 6e4;
      localStorage.setItem(KEY, JSON.stringify({ closed: sameVisit ? v.closed || 0 : 0, seen: now }));
      if (sameVisit && v.closed) return;
    } catch { /* storage blocked: show it, it can still be closed */ }
    /* The delay counts from the visitor's first move -- the mouse, a scroll,
       a touch or a key -- not from the page opening. Shown while the page was
       still arriving, it covered it as it loaded; and the speed tests (which
       never move) recorded it as part of the page loading, a large part of
       their "Speed Index". Anyone who is reading moves within a second. */
    let t = 0;
    const EVENTS = ['pointermove', 'pointerdown', 'scroll', 'wheel', 'keydown', 'touchstart'];
    const start = () => {
      EVENTS.forEach(e => window.removeEventListener(e, start, true));
      t = setTimeout(() => {
        returnTo.current = document.activeElement;
        setOpen(true);
      }, block.delayMs ?? 3500);
    };
    EVENTS.forEach(e => window.addEventListener(e, start, { capture: true, passive: true }));
    return () => { clearTimeout(t); EVENTS.forEach(e => window.removeEventListener(e, start, true)); };
    // once per page load, on the page it was loaded on
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [live]);

  const close = useCallback(() => {
    setOpen(false);
    try { localStorage.setItem(KEY, JSON.stringify({ closed: Date.now(), seen: Date.now() })); } catch { /* ignore */ }
    returnTo.current?.focus?.();
  }, []);

  useEffect(() => {
    if (!open) return;
    lockScroll();
    closeRef.current?.focus();
    const onKey = e => {
      if (e.key === 'Escape') { e.preventDefault(); close(); return; }
      if (e.key !== 'Tab') return;
      // keep the keyboard inside the dialog
      const items = panelRef.current?.querySelectorAll('a[href], button');
      if (!items?.length) return;
      const first = items[0], last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('keydown', onKey); unlockScroll(); };
  }, [open, close]);

  if (!open) return null;

  const what = block.what || t('coveralls, parkas and gloves');

  return createPortal(
    <div className="spop" role="presentation" onMouseDown={e => { if (e.target === e.currentTarget) close(); }}>
      <div ref={panelRef} className="spop__card" role="dialog" aria-modal="true" aria-labelledby="spop-title" aria-describedby="spop-sub">
        <div className="spop__bg" aria-hidden="true">
          <Image
            src={imageUrl(block.image || 'art/sale-popup-c0ccc684.webp')}
            alt=""
            fill
            priority
            sizes="(max-width: 767px) 92vw, 460px"
            style={{ objectPosition: block.focus || '50% 30%' }}
          />
        </div>

        <button ref={closeRef} type="button" className="spop__close" onClick={close} aria-label={t('Close the sale offer')}>
          <Icon name="close" size={18} />
        </button>

        <div className="spop__body">
          <p className="spop__eyebrow">{block.eyebrow || sale.title || t('Winter sale')}</p>
          <h2 className="spop__title" id="spop-title">{uniform ? t('{percent}% off', { percent }) : t('Up to {percent}% off', { percent })}</h2>
          <p className="spop__sub" id="spop-sub">{t('on {count} {what}', { count, what })}</p>

          <Link href={block.ctaHref || '/shop?sale=1'} className="spop__cta" onClick={close}>
            {block.ctaText || t('Shop the sale')}<Icon name="arrow" size={16} />
          </Link>
          {block.note && <p className="spop__note">{block.note}</p>}
        </div>
      </div>
    </div>,
    document.body,
  );
}
