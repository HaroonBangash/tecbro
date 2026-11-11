'use client';

/**
 * The reviews as a fanned deck of cards (ReviewCards.jsx builds the cards).
 *
 * Closed, the cards sit in a stack with the one in front square and the rest
 * peeking out behind it at a slight tilt. Pointed at or reached by keyboard,
 * the deck springs open into a fan; the card under the pointer comes to the
 * front and lifts, keeping its tilt. Left and right arrows walk the deck.
 *
 * Where nothing can hover -- a phone, a tablet -- the deck stays open, packed
 * tighter, and a swipe, a tap on a card or the arrows under it bring the next
 * one forward. The positions are all CSS (components.css, REVIEWS FAN); this
 * only says which card is in front and whether the deck is open.
 */
import { useCallback, useRef, useState } from 'react';
import Image from 'next/image';
import Link from '../lib/i18n/Link';
import Icon from './Icon';
import { imageUrl } from '../lib/format';
import { useT } from '../lib/i18n/client';

export function Stars({ value = 5, size = 13, label = true }) {
  const t = useT();
  const n = Math.max(0, Math.min(5, Math.round(value)));
  return (
    <span className="rvstars" role={label ? 'img' : undefined}
          aria-label={label ? t('{n} out of 5 stars', { n }) : undefined} aria-hidden={label ? undefined : true}>
      {Array.from({ length: 5 }, (_, i) => (
        <svg key={i} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className={i < n ? 'rvstars__on' : 'rvstars__off'}>
          <path d="m12 2.6 2.86 5.8 6.4.93-4.63 4.51 1.09 6.37L12 17.2l-5.72 3.01 1.09-6.37L2.74 9.33l6.4-.93L12 2.6Z" />
        </svg>
      ))}
    </span>
  );
}

export default function ReviewFan({ cards, defaultActive }) {
  const t = useT();
  const n = cards.length;
  const [active, setActive] = useState(Math.min(n - 1, Math.max(0, defaultActive ?? Math.floor((n - 1) / 2))));
  const [open, setOpen] = useState(false);
  const cardRefs = useRef([]);
  const swipe = useRef(null);

  // closing the deck when the keyboard leaves it, not when focus moves inside
  const onBlur = e => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); };

  const go = useCallback((i, focus = false) => {
    const next = (i + n) % n;
    setActive(next);
    if (focus) cardRefs.current[next]?.focus({ preventScroll: true });
  }, [n]);

  const onKeyDown = e => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    setOpen(true);
    go(active + (e.key === 'ArrowRight' ? 1 : -1), true);
  };

  // a sideways swipe on a touch screen moves the deck on by one
  const onPointerDown = e => { if (e.pointerType !== 'mouse') swipe.current = { x: e.clientX, y: e.clientY }; };
  const onPointerUp = e => {
    const s = swipe.current;
    swipe.current = null;
    if (!s) return;
    const dx = e.clientX - s.x, dy = e.clientY - s.y;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.2) go(active + (dx < 0 ? 1 : -1));
  };

  // a card behind the front one comes forward before anything on it answers a tap
  const onCardClick = i => e => {
    if (i === active) return;
    e.preventDefault();
    e.stopPropagation();
    setActive(i);
  };

  const mid = (n - 1) / 2;

  return (
    <div className="rvfan-wrap">
      <div
        className={`rvfan${open ? ' is-open' : ''}`}
        style={{ '--n': n }}
        role="group"
        aria-roledescription={t('card deck')}
        aria-label={t('Customer reviews. Use the left and right arrow keys to move between them.')}
        onPointerLeave={e => { if (e.pointerType === 'mouse') setOpen(false); }}
        onFocus={() => setOpen(true)}
        onBlur={onBlur}
        onKeyDown={onKeyDown}
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerCancel={() => { swipe.current = null; }}
      >
        {cards.map((c, i) => {
          const d = i - active;
          return (
            <article
              key={i}
              ref={el => { cardRefs.current[i] = el; }}
              className="rvfan__card"
              data-active={i === active ? 'true' : undefined}
              style={{ '--c': (i - mid).toFixed(2), '--d': d, '--ad': Math.abs(d) }}
              tabIndex={i === active ? 0 : -1}
              aria-label={t('{name} on the {product}', { name: c.name, product: c.productName })}
              aria-current={i === active ? 'true' : undefined}
              onPointerEnter={e => { if (e.pointerType === 'mouse') { setOpen(true); setActive(i); } }}
              onFocus={() => setActive(i)}
              onClickCapture={onCardClick(i)}
            >
              <div className="rvfan__photo" style={{ '--zoom': c.picture.zoom.toFixed(3) }}>
                <div className="rvfan__frame">
                  <Image
                    className="rvfan__img"
                    src={imageUrl(c.picture.src)}
                    alt={c.productName}
                    fill
                    sizes="(max-width: 767px) 72vw, 320px"
                    loading="lazy"
                  />
                </div>
                <p className="rvfan__tag">
                  <span className="rvfan__name">{c.name}</span>
                  <span aria-hidden="true">·</span>
                  <Stars value={c.rating} />
                </p>
              </div>
              <p className="rvfan__product">
                <span>{t('Product:')}</span> <Link href={c.productUrl} tabIndex={i === active ? 0 : -1}>{c.productName}</Link>
              </p>
              <p className="rvfan__quote">{c.quote}</p>
              {c.date && <time className="rvfan__date" dateTime={c.date.iso}>{c.date.text}</time>}
            </article>
          );
        })}
      </div>

      {/* where nothing can hover: the way to the next card besides a swipe */}
      <div className="rvfan__nav">
        <button type="button" onClick={() => go(active - 1)} aria-label={t('Previous review')}>
          <Icon name="back" size={18} />
        </button>
        <span aria-live="polite">{active + 1} / {n}</span>
        <button type="button" onClick={() => go(active + 1)} aria-label={t('Next review')}>
          <Icon name="forward" size={18} />
        </button>
      </div>
    </div>
  );
}
