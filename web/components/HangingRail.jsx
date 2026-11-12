'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import Link from '../lib/i18n/Link';
import Icon from './Icon';
import { Money, useCurrency } from '../lib/currency';
import { useT } from '../lib/i18n/client';

/**
 * The hanging rail: garments on hangers along a steel bar, every one facing
 * the shopper (Nov 2026, after the shop's reference -- a shop window rail;
 * it used to show one garment from the front and the rest side-on).
 *
 * Geometry (rail height H = the photo height; photos are 4:5 cut-outs with
 * the hanger in them, hook at the top centre): the bar runs through the hooks
 * 2% down, and every garment has the same spot (SPOT), the garment
 * at the middle of the screen being the "current" one. With enough garments
 * the row goes round (the one leaving one end comes back at the other, out
 * of sight), so the rail is always full; with a few, it simply stops.
 *
 *   Computer: each hanger carries a price tag; resting the mouse on a garment
 *             darkens its tag, swings it a little and shows its name under
 *             the dots; a click opens it. Square arrows over the ends of the
 *             rail, dots under it.
 *   Phone:    three in view: the current garment large in the middle, its neighbours
 *             either side; swipe, or tap a neighbour, to move; tap the middle
 *             one to open it. The big word above, and name, price, sizes and
 *             "03 / 09" below, as before.
 *   Keyboard: Tab to a garment brings it to the middle; arrow keys step;
 *             Enter opens.
 *
 * The admin still keeps a side photo for each garment (Homepage rail); the
 * rail shows only the fronts now.
 */

const SWIPE = 40;
/* a garment's spot: on a phone 0.45 of H, so three are in view (the one in
   the middle whole, most of each neighbour); on a computer a sixth of the
   width, so the garments at the ends are cut in half by the screen's edges,
   kept between 0.44 and 0.56 of H (closer, they overlap; further, gaps) */
const SPOT = { phone: 0.45, deskMin: 0.44, deskMax: 0.56 };

export default function HangingRail({ items = [], heading = '' }) {
  const t = useT();
  const { format } = useCurrency();
  const n = items.length;
  const [active, setActive] = useState(() => Math.floor((n - 1) / 2));
  const [hot, setHot] = useState(-1);                     // the garment the mouse is on
  const [box, setBox] = useState(null);                   // { w, h, phone }
  const trackRef = useRef(null);
  const spotRefs = useRef([]);
  const hangerRefs = useRef([]);
  const lastX = useRef([]);
  const swipe = useRef(null);
  const swiped = useRef(false);
  const reduced = useRef(false);

  const spotW = !box ? 0 : box.phone ? SPOT.phone * box.h
    : Math.max(SPOT.deskMin * box.h, Math.min(box.w / 6, SPOT.deskMax * box.h));
  /* go round only when there are garments enough to hide the one that jumps
     from one end to the other: it must be out of sight before and after */
  const loop = !!box && n * spotW >= box.w + 3 * spotW;

  const go = useCallback(i => {
    setActive(loop ? ((i % n) + n) % n : Math.max(0, Math.min(n - 1, i)));
  }, [n, loop]);

  // the track's size drives every position
  useLayoutEffect(() => {
    const el = trackRef.current;
    if (!el) return;
    const measure = () => setBox({
      w: el.clientWidth, h: el.clientHeight,
      phone: window.matchMedia('(max-width: 767px)').matches,
    });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    reduced.current = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    return () => ro.disconnect();
  }, []);

  /* how many spots garment i is from the middle: -2, -1, 0, 1, 2 ... going
     round when the rail loops */
  const offsetOf = i => {
    let d = i - active;
    if (loop) {
      d = ((d % n) + n) % n;
      if (d >= n / 2) d -= n;
    }
    return d;
  };
  const leftOf = i => (box ? box.w / 2 + offsetOf(i) * spotW - spotW / 2 : 0);

  /* the one that went round from one end to the other jumps there unseen
     (no slide); it was out of sight before and is after */
  const jumped = new Set();
  if (box) items.forEach((_, i) => {
    const before = lastX.current[i];
    if (before !== undefined && Math.abs(leftOf(i) - before) > spotW * 1.5) jumped.add(i);
  });

  // the hangers that moved swing on their hooks
  useEffect(() => {
    if (!box) return;
    items.forEach((_, i) => {
      const x = leftOf(i);
      const before = lastX.current[i];
      lastX.current[i] = x;
      if (before === undefined || reduced.current) return;
      const moved = x - before;
      if (Math.abs(moved) < 2 || Math.abs(moved) > spotW * 1.5) return;
      const a = Math.max(-6, Math.min(6, (moved / spotW) * 4));   // degrees
      hangerRefs.current[i]?.animate(
        [0, a, -a * 0.55, a * 0.3, -a * 0.16, a * 0.07, 0].map(d => ({ transform: `rotate(${d}deg)` })),
        { duration: 1600, easing: 'cubic-bezier(.25,.6,.3,1)' },
      );
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, box]);

  /* computer: the mouse on a garment darkens its tag and sets it swaying */
  const onEnter = (e, i) => {
    if (e.pointerType !== 'mouse') return;
    setHot(i);
    if (!reduced.current) {
      hangerRefs.current[i]?.animate(
        [0, 1.6, -1.1, 0.6, -0.3, 0].map(d => ({ transform: `rotate(${d}deg)` })),
        { duration: 1400, easing: 'ease-out' },
      );
    }
  };
  const onLeave = (e, i) => { if (e.pointerType === 'mouse') setHot(h => (h === i ? -1 : h)); };

  /* a click opens the garment; on a phone a tap on a neighbour brings it to
     the middle first */
  const onClick = (e, i) => {
    if (swiped.current) { e.preventDefault(); return; }
    if (box?.phone && i !== active) { e.preventDefault(); go(i); }
  };
  /* only keyboard focus moves the rail: a tap focuses before it clicks */
  const onFocus = (e, i) => { if (e.currentTarget.matches(':focus-visible')) go(i); };

  const onKeyDown = e => {
    const to = { ArrowLeft: active - 1, ArrowRight: active + 1, Home: 0, End: n - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    const i = loop ? ((to % n) + n) % n : Math.max(0, Math.min(n - 1, to));
    go(i);
    spotRefs.current[i]?.focus();
  };

  /* touch: swipe sideways; the page still scrolls up and down (touch-action: pan-y) */
  const onPointerDown = e => {
    if (e.pointerType === 'mouse') return;
    swipe.current = { x: e.clientX, y: e.clientY };
  };
  const onPointerUp = e => {
    const s = swipe.current;
    swipe.current = null;
    if (!s) return;
    const dx = e.clientX - s.x, dy = e.clientY - s.y;
    if (Math.abs(dx) > SWIPE && Math.abs(dx) > Math.abs(dy)) {
      go(active + (dx < 0 ? 1 : -1));
      swiped.current = true;
      setTimeout(() => { swiped.current = false; }, 350);
    }
  };

  /* "$264.00" on a tag is "$264" */
  const tag = p => format(p.salePercent ? p.saleMinPrice : p.minPrice).replace(/[.,]00(?=\D*$)/, '');
  const shown = hot >= 0 && !box?.phone ? hot : active;
  const current = items[active];
  const atStart = !loop && active === 0, atEnd = !loop && active === n - 1;

  return (
    <section className="section hrail" aria-roledescription={t('carousel')} aria-label={heading || t('Garments on the rail')}>
      <div className="wrap">
        {/* computer: a line over the rail, the admin's heading when it has one */}
        <p className="hrail__eyebrow">
          {heading || (<>{t('New collection')}<span aria-hidden="true" className="hrail__pipe" />{t('Insulated workwear')}</>)}
        </p>

        {/* phone only: the current garment's big word over the rail ("Big
            word" on the Homepage rail admin page), cross-fading as it moves */}
        <div className="hrail__words" aria-hidden="true">
          {items.map((it, i) => (
            <span key={it.id} className={`hrail__word${i === active ? ' is-on' : ''}`} style={{ '--chars': Math.max(4, (it.word || '').length) }}>
              {it.word}
            </span>
          ))}
        </div>

        <div className="hrail__stage">
          <div className="hrail__rig" aria-hidden="true">
            <span className="hrail__bar" />
          </div>

          <div
            ref={trackRef}
            className={`hrail__track${box ? ' is-ready' : ''}`}
            onKeyDown={onKeyDown}
            onPointerDown={onPointerDown}
            onPointerUp={onPointerUp}
            onPointerCancel={() => { swipe.current = null; }}
          >
            {items.map((it, i) => {
              const front = i === active;
              const p = it.product;
              return (
                <Link
                  key={it.id}
                  ref={el => { spotRefs.current[i] = el; }}
                  href={`/product/${p.slug}`}
                  className={`hrail__spot${front ? ' is-front' : ''}${i === shown ? ' is-hot' : ''}${jumped.has(i) ? ' is-jump' : ''}`}
                  style={{ transform: `translateX(${leftOf(i)}px)`, width: spotW }}
                  aria-label={front || !box?.phone ? p.title : t('{name} (show this garment)', { name: p.title })}
                  aria-current={front ? 'true' : undefined}
                  data-i={i}
                  onClick={e => onClick(e, i)}
                  onFocus={e => onFocus(e, i)}
                  onPointerEnter={e => onEnter(e, i)}
                  onPointerLeave={e => onLeave(e, i)}
                  draggable={false}
                >
                  <span className="hrail__shadow" aria-hidden="true" />
                  <span className="hrail__hanger" ref={el => { hangerRefs.current[i] = el; }}>
                    <img className="hrail__img" src={it.front} alt="" loading="lazy" decoding="async" draggable={false} />
                    <span className="hrail__tag" aria-hidden="true">{tag(p)}</span>
                  </span>
                </Link>
              );
            })}
          </div>

          {/* computer: square arrows over the ends of the rail */}
          <button type="button" className="hrail__arrow hrail__arrow--prev" onClick={() => go(active - 1)} disabled={atStart} aria-label={t('Previous garment')}>
            <Icon name="back" size={22} stroke={1.5} />
          </button>
          <button type="button" className="hrail__arrow hrail__arrow--next" onClick={() => go(active + 1)} disabled={atEnd} aria-label={t('Next garment')}>
            <Icon name="forward" size={22} stroke={1.5} />
          </button>
        </div>

        <div className="hrail__below">
          {/* computer: a dot for each garment, the current one long */}
          <div className="hrail__dots">
            {items.map((it, i) => (
              <button key={it.id} type="button" className={`hrail__dot${i === active ? ' is-on' : ''}`} onClick={() => go(i)}
                      aria-label={t('{n} of {total}', { n: i + 1, total: n }) + ': ' + it.product.title}
                      aria-current={i === active ? 'true' : undefined} />
            ))}
          </div>

          {/* the details of the garment in the middle (on a computer, the one
              under the mouse), cross-fading */}
          <div className="hrail__info">
            {items.map((it, i) => {
              const p = it.product;
              const on = i === shown;
              return (
                <div key={it.id} className={`hrail__details${on ? ' is-on' : ''}`} aria-hidden={on ? undefined : 'true'}>
                  <p className="hrail__name">{p.title}{it.color ? <span className="hrail__color"> · {t(it.color)}</span> : null}</p>
                  {/* phone only: the price, live from the product, and its
                      sizes, each opening the product with it chosen */}
                  <p className="hrail__price">
                    {p.salePercent ? (
                      <>
                        <span className="hrail__now"><Money usd={p.saleMinPrice} /></span>
                        <span className="hrail__was"><Money usd={p.minPrice} /></span>
                        <span className="hrail__off">−{p.salePercent}%</span>
                      </>
                    ) : <span className="hrail__now"><Money usd={p.minPrice} /></span>}
                  </p>
                  {p.sizes?.length > 0 && (
                    <ul className="hrail__sizes" aria-label={t('Sizes')}>
                      {p.sizes.map(s => (
                        <li key={s.size}>
                          <Link href={`/product/${p.slug}?size=${encodeURIComponent(s.size)}`}
                                className={`hrail__size${s.inStock ? '' : ' is-out'}`}
                                aria-label={s.inStock ? t('{name}, size {size}', { name: p.title, size: s.size }) : t('{name}, size {size} (sold out)', { name: p.title, size: s.size })}>
                            {s.size}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              );
            })}
          </div>

          {/* phone: long arrows either side of "03 / 09" */}
          <div className="hrail__controls">
            <button type="button" className="hrail__btn" onClick={() => go(active - 1)} disabled={atStart} aria-label={t('Previous garment')}>
              <Icon name="back" size={30} stroke={1.3} />
            </button>
            <span className="hrail__count" aria-hidden="true">
              {String(active + 1).padStart(2, '0')} / {String(n).padStart(2, '0')}
            </span>
            <button type="button" className="hrail__btn" onClick={() => go(active + 1)} disabled={atEnd} aria-label={t('Next garment')}>
              <Icon name="forward" size={30} stroke={1.3} />
            </button>
          </div>
        </div>

        <p className="sr-only" aria-live="polite">
          {current ? current.product.title : ''}
        </p>
      </div>
    </section>
  );
}
