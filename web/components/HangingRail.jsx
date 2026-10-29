'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import Link from 'next/link';
import Icon from './Icon';
import SizeChartModal from './SizeChartModal';
import { Money, useCurrency } from '../lib/currency';

/**
 * The hanging rail: garments on hangers along a metal bar, one facing the
 * shopper, the rest side-on.
 *
 * Geometry (rail height H = the photo height; photos are 4:5, hook at the
 * top centre): the bar runs through the hooks 2% down; the front garment's
 * spot is 0.8H wide, a side garment's 40% of that. The front garment is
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
 * Price and sizes come from the product, live, never from the rail.
 */

const HOVER_DELAY = 220;
const SWIPE = 40;

export default function HangingRail({ items = [], heading = '', sizeChart = null }) {
  const { format } = useCurrency();
  const n = items.length;
  /* the size chart (the same one the product page opens), for the garment
     at the front; only where there is a chart and a size run to look up */
  const [chartFor, setChartFor] = useState(null);
  const chartRows = !!sizeChart?.rows?.length;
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
    const measure = () => { setBox({ w: el.clientWidth, h: el.clientHeight }); setShift(0); };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    reduced.current = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    return () => ro.disconnect();
  }, []);

  const layoutFor = (i, a, sh) => {
    if (!box) return { left: 0, width: 0 };
    const fw = 0.8 * box.h, sw = 0.4 * fw, mid = box.w / 2 + sh;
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
    const fw = 0.8 * b.h;
    const { left, width } = layoutFor(i, a, sh);
    const centre = Math.max(fw / 2, Math.min(b.w - fw / 2, left + width / 2));
    setShift(centre - b.w / 2);
    setActive(i);
  };

  // the hangers that moved swing on their hooks, harder the further they went
  useEffect(() => {
    if (!box) return;
    const fw = 0.8 * box.h;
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
    <section className="section hrail" aria-roledescription="carousel" aria-label={heading || 'Garments on the rail'}>
      <div className="wrap">
        {heading && <h2 className="h-section hrail__heading">{heading}</h2>}

        <div className="hrail__stage">
          <div className="hrail__rig" aria-hidden="true">
            <span className="hrail__rod hrail__rod--l" />
            <span className="hrail__rod hrail__rod--r" />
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
                  aria-label={`${it.product.title}${front ? '' : ' (show this garment)'}`}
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
                  <p className="hrail__name">{p.title}{it.color ? <span className="hrail__color"> · {it.color}</span> : null}</p>
                  <p className="hrail__price">
                    {p.salePercent ? (
                      <>
                        <span className="hrail__was"><Money usd={p.minPrice} /></span>
                        <span className="hrail__now"><Money usd={p.saleMinPrice} /></span>
                        <span className="hrail__off">−{p.salePercent}%</span>
                      </>
                    ) : <Money usd={p.minPrice} />}
                  </p>
                  <div className="hrail__sizerow">
                    <ul className="hrail__sizes" aria-label="Sizes">
                      {p.sizes.map(s => (
                        <li key={s.size} className={s.inStock ? undefined : 'is-out'} aria-label={s.inStock ? s.size : `${s.size}, sold out`}>
                          {s.size === 'OS' ? 'One size' : s.size}
                        </li>
                      ))}
                    </ul>
                    {chartRows && p.sizes.length > 1 && (
                      <button type="button" className="pdp__chartlink hrail__chart" onClick={() => setChartFor(i)}
                              aria-haspopup="dialog" tabIndex={on ? 0 : -1}>
                        Size chart<Icon name="tape" size={22} stroke={1.5} />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {chartFor !== null && items[chartFor] && (
            <SizeChartModal
              product={{ ...items[chartFor].product, sizes: items[chartFor].product.sizes.map(z => z.size) }}
              chart={sizeChart}
              onClose={() => setChartFor(null)}
            />
          )}

          <div className="hrail__controls">
            <button type="button" className="hrail__btn" onClick={() => go(active - 1)} disabled={active === 0} aria-label="Previous garment">
              <Icon name="chevron" size={18} style={{ transform: 'rotate(180deg)' }} />
            </button>
            <div className="hrail__progress" role="progressbar" aria-label="Garment" aria-valuemin={1} aria-valuemax={n} aria-valuenow={active + 1}
                 aria-valuetext={`${active + 1} of ${n}`}>
              <span style={{ width: `${100 / n}%`, transform: `translateX(${active * 100}%)` }} />
            </div>
            <button type="button" className="hrail__btn" onClick={() => go(active + 1)} disabled={active === n - 1} aria-label="Next garment">
              <Icon name="chevron" size={18} />
            </button>
          </div>
        </div>

        <p className="sr-only" aria-live="polite">
          {current ? `${current.product.title}, ${format(current.product.salePercent ? current.product.saleMinPrice : current.product.minPrice)}` : ''}
        </p>
      </div>
    </section>
  );
}
