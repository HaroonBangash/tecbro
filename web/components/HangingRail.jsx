'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import Link from '../lib/i18n/Link';
import Icon from './Icon';
import { Money } from '../lib/currency';
import { useT } from '../lib/i18n/client';

/**
 * The hanging rail: garments on hangers along a metal bar, one facing the
 * shopper, the rest side-on.
 *
 * Geometry (rail height H = the photo height; photos are 4:5, hook at the
 * top centre): the bar runs through the hooks 2% down; the front garment's
 * spot is 0.8H wide, a side garment's 40% of that (on a phone 0.62H, and the sides spaced for three in view). The front garment is
 * centred and the others line up either side of it -- except one turned by
 * resting the mouse on it, which turns where it hangs, under the mouse, the
 * others making room either side; sliding it to the centre took it out from
 * under the cursor.
 *
 * Turning a garment to the front is a fake 3D quarter turn: its side photo
 * rotates away (rotateY), then its front photo rotates in. Everything slides
 * to its new spot, each hanger that moved swings on its hook like a damped
 * pendulum, and the details cross-fade.
 *
 *   Desktop: hover a garment (after ~220 ms) to turn it; click the front one
 *            to open it.
 *   Phone:   swipe, or tap a side garment, to turn; tap the front one to open.
 *   Keyboard: Tab to a garment turns it; arrow keys step; Enter opens.
 *
 * Name only on a computer (prices were taken off the rail on request, Nov
 * 2026); on a phone the name, price, sizes and an "03 / 09" count, as in
 * the shop's reference.
 *
 * Phone: a narrower front spot (0.62H) and side garments spaced so exactly
 * three are in view, large; the front garment's big word sits over the rail.
 */

const HOVER_DELAY = 220;
const SWIPE = 40;

export default function HangingRail({ items = [], heading = '' }) {
  const t = useT();
  const n = items.length;
  const [active, setActive] = useState(() => Math.floor((n - 1) / 2));
  const [shift, setShift] = useState(0);                  // px the row is moved off centre (see turnUnder)
  const [box, setBox] = useState(null);                   // { w, h } of the track
  const trackRef = useRef(null);
  const spotRefs = useRef([]);
  const hangerRefs = useRef([]);
  const lastLeft = useRef([]);
  const hoverTimer = useRef(0);
  const hoverOn = useRef(-1);                 // the garment the mouse is resting on
  const mouseAt = useRef(null);               // where the mouse is
  const mouseAtTurn = useRef(null);           // where it was when the last turn began
  const swipe = useRef(null);
  const swiped = useRef(false);
  const reduced = useRef(false);

  const go = useCallback(i => {
    clearTimeout(hoverTimer.current);     // a click or key wins over a hover still waiting
    setShift(0);
    setActive(Math.max(0, Math.min(n - 1, i)));
  }, [n]);

  // the track's size drives every position
  useLayoutEffect(() => {
    const el = trackRef.current;
    if (!el) return;
    const measure = () => {
      /* spot widths as shares of the rail height: the front garment's, and
         each side one's. On a phone, three garments in view (Nov 2026): the
         front one, and one either side reaching to the screen's edge, spaced
         so the next ones out (whose side views are about 0.15 of the rail
         height either side of their centres) hang just off the screen. */
      const phone = window.matchMedia('(max-width: 767px)').matches;
      const w = el.clientWidth, h = el.clientHeight;
      const side = phone ? Math.max(0.26, (w / 2 - 0.31 * h + 0.15 * h) / (1.5 * h)) : 0.32;
      setBox({ w, h, front: phone ? 0.62 : 0.8, side });
      setShift(0);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    reduced.current = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    return () => ro.disconnect();
  }, []);

  const layoutFor = (i, a, sh) => {
    if (!box) return { left: 0, width: 0 };
    const fw = box.front * box.h, sw = box.side * box.h, mid = box.w / 2 + sh;
    if (i === a) return { left: mid - fw / 2, width: fw };
    if (i < a) return { left: mid - fw / 2 - (a - i) * sw, width: sw };
    return { left: mid + fw / 2 + (i - a - 1) * sw, width: sw };
  };
  const layout = i => layoutFor(i, active, shift);

  /* turn a garment the mouse rests on where it hangs: its centre stays put
     (kept far enough in that the whole front view is on the rail) and the row
     moves round it. Read from a ref, as the timer that calls it is set a
     render earlier. */
  const now = useRef({});
  now.current = { active, shift, box };
  const turnUnder = i => {
    const { active: a, shift: sh, box: b } = now.current;
    if (!b) return go(i);
    const fw = b.front * b.h;
    const { left, width } = layoutFor(i, a, sh);
    const centre = Math.max(fw / 2, Math.min(b.w - fw / 2, left + width / 2));
    setShift(centre - b.w / 2);
    setActive(i);
  };

  // the hangers that moved swing on their hooks, harder the further they went
  useEffect(() => {
    if (!box) return;
    const fw = box.front * box.h;
    items.forEach((_, i) => {
      const { left, width } = layout(i);
      const centre = left + width / 2;
      const before = lastLeft.current[i];
      lastLeft.current[i] = centre;
      if (before === undefined || reduced.current) return;
      const moved = centre - before;
      if (Math.abs(moved) < 2) return;
      const a = Math.max(-9, Math.min(9, (moved / fw) * 7));   // degrees
      hangerRefs.current[i]?.animate(
        [0, a, -a * 0.55, a * 0.3, -a * 0.16, a * 0.07, 0].map(d => ({ transform: `rotate(${d}deg)` })),
        { duration: 1700, easing: 'cubic-bezier(.25,.6,.3,1)' },
      );
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, shift, box]);

  /* Desktop: rest the mouse on a garment to turn it, after a short pause so
     sweeping across does not flick through them. Only a mouse that has really
     moved counts: as the row makes room, another garment can slide in under
     a still cursor, and that must not turn as well (and the next, and...). */
  useEffect(() => { mouseAtTurn.current = mouseAt.current; }, [active]);
  const onMouseMove = e => {
    if (e.pointerType !== 'mouse') return;
    mouseAt.current = { x: e.clientX, y: e.clientY };
    const spot = e.target.closest?.('.hrail__spot');
    const i = spot ? Number(spot.dataset.i) : -1;
    if (i === hoverOn.current) return;
    hoverOn.current = i;
    clearTimeout(hoverTimer.current);
    const was = mouseAtTurn.current;
    const moved = !was || Math.hypot(e.clientX - was.x, e.clientY - was.y) > 4;
    if (i >= 0 && i !== active && moved) hoverTimer.current = setTimeout(() => turnUnder(i), HOVER_DELAY);
  };
  const onMouseLeaveTrack = () => { clearTimeout(hoverTimer.current); hoverOn.current = -1; };

  /* a click (or tap) on a side garment turns it; on the front one it opens it */
  const onClick = (e, i) => {
    if (swiped.current) { e.preventDefault(); return; }
    if (i !== active) { e.preventDefault(); go(i); }
  };
  /* only keyboard focus turns a garment: a tap focuses before it clicks, and
     turning on that focus would make the click open the side garment */
  const onFocus = (e, i) => { if (e.currentTarget.matches(':focus-visible')) go(i); };

  const onKeyDown = e => {
    const to = { ArrowLeft: active - 1, ArrowRight: active + 1, Home: 0, End: n - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    const i = Math.max(0, Math.min(n - 1, to));
    go(i);
    spotRefs.current[i]?.focus();
  };

  /* phone: swipe sideways; the page still scrolls up and down (touch-action: pan-y) */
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

  const current = items[active];

  return (
    <section className="section hrail" aria-roledescription={t('carousel')} aria-label={heading || t('Garments on the rail')}>
      <div className="wrap">
        {heading && <h2 className="h-section hrail__heading">{heading}</h2>}

        {/* phone only: the front garment's big word over the rail ("Big
            word" on the Homepage rail admin page), cross-fading as it turns */}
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
            onPointerMove={onMouseMove}
            onPointerLeave={onMouseLeaveTrack}
            onPointerCancel={() => { swipe.current = null; }}
          >
            {items.map((it, i) => {
              const { left, width } = layout(i);
              const front = i === active;
              return (
                <Link
                  key={it.id}
                  ref={el => { spotRefs.current[i] = el; }}
                  href={`/product/${it.product.slug}`}
                  className={`hrail__spot${front ? ' is-front' : ''}`}
                  style={{ transform: `translateX(${left}px)`, width, '--dir': i <= active ? 1 : -1 }}
                  aria-label={front ? it.product.title : t('{name} (show this garment)', { name: it.product.title })}
                  aria-current={front ? 'true' : undefined}
                  data-i={i}
                  onClick={e => onClick(e, i)}
                  onFocus={e => onFocus(e, i)}
                  draggable={false}
                >
                  <span className="hrail__hanger" ref={el => { hangerRefs.current[i] = el; }}>
                    <img className="hrail__img hrail__img--side" src={it.side} alt="" loading="lazy" decoding="async" draggable={false} />
                    <img className="hrail__img hrail__img--front" src={it.front} alt="" loading="lazy" decoding="async" draggable={false} />
                  </span>
                </Link>
              );
            })}
          </div>
        </div>

        <div className="hrail__below">
          {/* the details of the garment at the front, cross-fading */}
          <div className="hrail__info">
            {items.map((it, i) => {
              const p = it.product;
              const on = i === active;
              return (
                <div key={it.id} className={`hrail__details${on ? ' is-on' : ''}`} aria-hidden={on ? undefined : 'true'}>
                  <p className="hrail__name">{p.title}{it.color ? <span className="hrail__color"> · {t(it.color)}</span> : null}</p>
                  {/* phone only (Nov 2026): the price, live from the product,
                      and its sizes, each opening the product with it chosen */}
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

          <div className="hrail__controls">
            <button type="button" className="hrail__btn" onClick={() => go(active - 1)} disabled={active === 0} aria-label={t('Previous garment')}>
              <Icon name="chevron" size={18} className="hrail__chev" style={{ transform: 'rotate(180deg)' }} />
              <Icon name="back" size={30} stroke={1.3} className="hrail__long" />
            </button>
            {/* phone: "03 / 09" in place of the bar */}
            <span className="hrail__count" aria-hidden="true">
              {String(active + 1).padStart(2, '0')} / {String(n).padStart(2, '0')}
            </span>
            <div className="hrail__progress" role="progressbar" aria-label={t('Garment')} aria-valuemin={1} aria-valuemax={n} aria-valuenow={active + 1}
                 aria-valuetext={t('{n} of {total}', { n: active + 1, total: n })}>
              <span style={{ width: `${100 / n}%`, transform: `translateX(${active * 100}%)` }} />
            </div>
            <button type="button" className="hrail__btn" onClick={() => go(active + 1)} disabled={active === n - 1} aria-label={t('Next garment')}>
              <Icon name="chevron" size={18} className="hrail__chev" />
              <Icon name="forward" size={30} stroke={1.3} className="hrail__long" />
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
