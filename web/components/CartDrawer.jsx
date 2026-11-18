'use client';

/**
 * The basket, as a drawer.
 *
 * This is the single biggest piece of feedback the site was missing. Adding to
 * the basket used to produce a small toast in the corner and nothing else, so
 * there was no moment of "yes, that worked, here is what you have". The drawer
 * opens on add, shows the line that was just added, and lets the quantity be
 * changed without leaving the page.
 *
 * It does not replace /cart -- that page still exists and is still where
 * checkout starts from. The drawer is the quick look.
 *
 * Portalled to <body> so it is never clipped by a carousel's overflow, and it
 * holds focus while open: Escape closes, Tab cycles inside, and focus returns
 * to whatever opened it.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Image from 'next/image';
import Link from '../lib/i18n/Link';
import Icon from './Icon';
import { useCart } from '../lib/cart';
import { lockScroll, unlockScroll } from '../lib/scroll-lock';
import { imageUrl, customSummary } from '../lib/format';
import { Money } from '../lib/currency';
import { UrgentToggle, useShortMoney } from './DeliveryChoice';
import { shippingRules } from '../lib/shipping';
import { useT } from '../lib/i18n/client';

export default function CartDrawer() {
  const t = useT();
  const { items, subtotal, discount, count, setQuantity, remove, loading, drawerOpen, closeDrawer,
          rules: priced, setUrgent } = useCart();
  const rules = shippingRules(priced);
  const format = useShortMoney();
  const panelRef = useRef(null);
  const returnTo = useRef(null);

  /**
   * The drawer is mounted by the layout, so it renders during SSR too -- and a
   * portal cannot exist on the server. Returning null on the server and a
   * portal on the client is a hydration mismatch (React #418), so the first
   * client render matches the server's nothing, and the portal appears after.
   */
  const [mounted, setMounted] = useState(false);
  useEffect(() => { setMounted(true); }, []);

  useEffect(() => {
    if (!drawerOpen) return;
    returnTo.current = document.activeElement;
    lockScroll();

    const onKey = e => {
      if (e.key === 'Escape') { closeDrawer(); return; }
      if (e.key !== 'Tab') return;

      // keep Tab inside the drawer while it is open
      const focusable = panelRef.current?.querySelectorAll(
        'a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex="-1"])');
      if (!focusable?.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };

    document.addEventListener('keydown', onKey);
    const t = setTimeout(() => panelRef.current?.focus(), 30);

    return () => {
      document.removeEventListener('keydown', onKey);
      clearTimeout(t);
      unlockScroll();
      // put focus back where it came from, so the keyboard does not jump to the top
      if (returnTo.current instanceof HTMLElement) returnTo.current.focus();
    };
  }, [drawerOpen, closeDrawer]);

  const onScrim = useCallback(e => {
    if (e.target === e.currentTarget) closeDrawer();
  }, [closeDrawer]);

  if (!mounted) return null;

  return createPortal(
    <div className={`cdraw${drawerOpen ? ' is-open' : ''}`} aria-hidden={!drawerOpen}>
      <div className="cdraw__scrim" onMouseDown={onScrim} />
      <aside
        ref={panelRef}
        className="cdraw__panel"
        role="dialog"
        aria-modal="true"
        aria-label={t('Your basket')}
        tabIndex={-1}
      >
        <header className="cdraw__head">
          <h2>{t('Your basket')} {count > 0 && <span className="cdraw__count">{count}</span>}</h2>
          <button type="button" onClick={closeDrawer} aria-label={t('Close basket')} className="cdraw__close">
            <Icon name="close" size={18} />
          </button>
        </header>

        {loading && !items.length ? (
          <div className="cdraw__body">
            {[0, 1].map(i => (
              <div className="cdraw__line" key={i} aria-hidden="true">
                <div className="skeleton" style={{ width: 72, height: 72 }} />
                <div style={{ flex: 1 }}>
                  <div className="skeleton" style={{ height: 14, marginBottom: 8 }} />
                  <div className="skeleton" style={{ height: 12, width: '60%' }} />
                </div>
              </div>
            ))}
          </div>
        ) : !items.length ? (
          <div className="cdraw__empty">
            <Icon name="cart" size={38} />
            <p>{t('Your basket is empty.')}</p>
            <Link href="/shop" className="btn" onClick={closeDrawer}>
              {t('Browse the shop')}<Icon name="arrow" size={16} />
            </Link>
          </div>
        ) : (
          <>
            <div className="cdraw__body">
              {items.map(item => (
                <div className="cdraw__line" key={item.key}>
                  <Link href={`/product/${item.productSlug}`} onClick={closeDrawer} className="cdraw__media">
                    <Image src={imageUrl(item.image)} alt="" width={72} height={72} />
                  </Link>
                  <div className="cdraw__info">
                    <Link href={`/product/${item.productSlug}`} onClick={closeDrawer} className="cdraw__title">
                      {item.title}
                    </Link>
                    {item.sku && <span className="sku">{t('SKU {sku}', { sku: item.sku })}</span>}
                    <p className="cdraw__opt">
                      {[item.size, item.color && t(item.color)].filter(Boolean).join(' / ')}
                    </p>
                    {item.custom && <p className="line-custom">{t('Made to measure: {summary} · not returnable', { summary: customSummary(item.custom, t) })}</p>}
                    <UrgentToggle item={item} rules={rules} onChange={setUrgent} className="urgent-toggle--sm" />
                    <div className="cdraw__row">
                      <div className="qty qty--sm">
                        <button
                          type="button"
                          onClick={() => setQuantity(item.key, item.quantity - 1)}
                          aria-label={t('Decrease quantity of {name}', { name: item.title })}
                        ><Icon name="minus" size={13} /></button>
                        <span aria-live="polite">{item.quantity}</span>
                        <button
                          type="button"
                          onClick={() => setQuantity(item.key, item.quantity + 1)}
                          aria-label={t('Increase quantity of {name}', { name: item.title })}
                        ><Icon name="plus" size={13} /></button>
                      </div>
                      <b className="cdraw__price"><Money usd={item.lineTotal} /></b>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="cdraw__remove"
                    onClick={() => remove(item.key)}
                    aria-label={t('Remove {name}', { name: item.title })}
                  ><Icon name="close" size={14} /></button>
                </div>
              ))}
            </div>

            <footer className="cdraw__foot">
              <div className="cdraw__sub">
                <span>{t('Subtotal')}</span>
                <b><Money usd={subtotal} /></b>
              </div>
              {discount > 0 && (
                <div className="cdraw__sub summary__row--save">
                  <span>{t('Savings')}</span>
                  <b>−<Money usd={discount} /></b>
                </div>
              )}
              <p className="cdraw__note">{t('Free shipping on orders of {amount} or more. Delivery and coupons at checkout.', { amount: format(rules.freeThreshold) })}</p>
              <Link href="/checkout" className="btn cdraw__cta" onClick={closeDrawer}>
                {t('Checkout')}<Icon name="arrow" size={16} />
              </Link>
              <Link href="/cart" className="linkish cdraw__view" onClick={closeDrawer}>
                {t('View full basket')}
              </Link>
            </footer>
          </>
        )}
      </aside>
    </div>,
    document.body
  );
}
