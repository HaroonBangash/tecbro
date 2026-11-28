'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import Link from '../lib/i18n/Link';
import Icon from './Icon';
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
 *   Computer: the rail stands still. Resting the mouse on a garment brings
 *             it into focus (Nov 2026, after a reference video the shop sent):
 *             it glides to the middle and comes forward off the bar, the rest
 *             dim and close up either side of it, and a card beside it names
 *             it. Moving to another garment focuses that one; leaving the rail
 *             puts everything back where it hung. A click opens the garment.
 *             (Each hanger used to carry a price tag; taken off at the shop's
 *             request, Nov 2026.) Square arrows over the ends of the rail,
 *             dots under it.
 *   Phone:    three whole garments in view, the current one in the middle;
 *             swipe, or tap a neighbour, to move; tap the middle one to open
 *             it. The same line over the rail as on a computer, and the
 *             name and "03 / 09" below (the price and sizes there were
 *             taken off at the shop's request, Nov 2026; the space they
 *             took is kept, so the section is the same height).
 *   Keyboard: Tab to a garment brings it to the middle; arrow keys step;
 *             Enter opens.
 *
 * The admin still keeps a side photo for each garment (Homepage rail); the
 * rail shows only the fronts now.
 */

const SWIPE = 40;
/* a garment's spot: on a phone a third of the screen, so three whole
   garments are in view (the photos are sized to fit, components.css "THE
   PHONE RAIL: THREE WHOLE GARMENTS"); on a computer a sixth of the width, so
   the garments at the ends are cut in half by the screen's edges, kept
   between 0.44 and 0.56 of H (closer, they overlap; further, gaps) */
const SPOT = { deskMin: 0.44, deskMax: 0.56 };
/* in focus (computer): the first neighbours this many spots from the middle,
   the next ones this much closer together -- the rest bunch up behind */
/* The garment photos are 960x1200 and shown about 400px wide: the browser
   picks the copy that fits the spot it hangs in (as large as it is drawn in
   focus, times the screen's pixel density), resized by Next at quality 90 --
   a phone or a 1x screen no longer downloads the full file, a Retina screen
   still gets it. */
const RAIL_W = [384, 512, 640, 750, 828, 1080];
const railSrcSet = src => (typeof src === 'string' && src.startsWith('/') && !src.startsWith('//')
  ? RAIL_W.map(w => `/_next/image?url=${encodeURIComponent(src)}&w=${w}&q=90 ${w}w`).join(', ')
  : undefined);

const FOCUS = { near: 1.12, step: 0.62 };
/* how long the mouse rests on a garment before it is brought forward, how
   long the move takes before another can be, and the grace on leaving */
const DWELL = 170, SETTLE = 650, LEAVE = 260;

export default function HangingRail({ items = [], heading = '' }) {
  const t = useT();
  const n = items.length;
  const [active, setActive] = useState(() => Math.floor((n - 1) / 2));
  const [focus, setFocus] = useState(-1);                 // computer: the garment brought forward
  const [box, setBox] = useState(null);                   // { w, h, phone }
  const trackRef = useRef(null);
  const spotRefs = useRef([]);
  const hangerRefs = useRef([]);
  const lastX = useRef([]);
  const lastD = useRef([]);                               // each garment's place in the row last time
  const lastActive = useRef(null);
  const swipe = useRef(null);
  const swiped = useRef(false);
  const reduced = useRef(false);
  const rest = useRef(null);                              // where the rail stood before a focus
  const dwell = useRef(null);
  const leave = useRef(null);
  const settled = useRef(0);                              // no new focus before this time
  const lastPt = useRef(null);

  const spotW = !box ? 0 : box.phone ? box.w / 3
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
  const leftOf = i => {
    if (!box) return 0;
    const d = offsetOf(i);
    /* in focus the garment in the middle stands a little apart and the rest
       close up behind its neighbours */
    const x = focus < 0 || d === 0 ? d * spotW
      : Math.sign(d) * (FOCUS.near + (Math.abs(d) - 1) * FOCUS.step) * spotW;
    return box.w / 2 + x - spotW / 2;
  };

  /* How far the rail moves this time, in spots (going round the short way).
     A long trip -- the far end brought to the middle -- takes longer, so the
     glide is seen rather than a blink. */
  const stepsOf = (from, to) => {
    if (from === null || from === undefined) return 0;
    let k = to - from;
    if (loop) { k = ((k % n) + n) % n; if (k > n / 2) k -= n; }
    return k;
  };
  const steps = stepsOf(lastActive.current, active);
  const glide = Math.min(1.7, 0.9 + Math.max(0, Math.abs(steps) - 1) * 0.22);

  /* The garments that go round from one end of the rail to the other. They
     are told apart by their place in the row (it wraps), not by how far they
     move: bringing the far end to the middle is a long move too, and that
     one must glide. Each one slides out at the end it is leaving and in at
     the other (the effect below), rather than crossing the rail. */
  const jumped = new Set();
  if (box && loop) items.forEach((_, i) => {
    const before = lastD.current[i];
    if (before !== undefined && Math.abs(offsetOf(i) - before) > n / 2) jumped.add(i);
  });

  // the hangers that moved swing on their hooks; the ones going round slide out and in
  useEffect(() => {
    if (!box) return;
    const ms = glide * 1000;
    items.forEach((_, i) => {
      const x = leftOf(i);
      const before = lastX.current[i];
      lastX.current[i] = x;
      lastD.current[i] = offsetOf(i);
      if (before === undefined || reduced.current) return;
      if (jumped.has(i)) {
        /* off the end it is leaving, then in from the other end */
        const away = steps > 0 ? -1 : 1;                 // which way the rail moved
        const offL = -spotW * 1.6, offR = box.w + spotW * 0.6;
        const out = away < 0 ? offL : offR, back = away < 0 ? offR : offL;
        spotRefs.current[i]?.animate([
          { translate: `${before}px 0` },
          { translate: `${out}px 0`, offset: 0.5 },
          { translate: `${back}px 0`, offset: 0.5001 },
          { translate: `${x}px 0` },
        ], { duration: ms, easing: 'cubic-bezier(.33,.7,.25,1)' });
        return;
      }
      const moved = x - before;
      if (Math.abs(moved) < 2 || Math.abs(moved) > spotW * 1.5) return;
      const a = Math.max(-6, Math.min(6, (moved / spotW) * 4));   // degrees
      hangerRefs.current[i]?.animate(
        [0, a, -a * 0.55, a * 0.3, -a * 0.16, a * 0.07, 0].map(d => ({ transform: `rotate(${d}deg)` })),
        { duration: 1600, easing: 'cubic-bezier(.25,.6,.3,1)' },
      );
    });
    lastActive.current = active;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, box, focus]);

  useEffect(() => () => { clearTimeout(dwell.current); clearTimeout(leave.current); }, []);

  /* computer: bring garment i forward (the rail glides it to the middle) */
  const bringForward = i => {
    if (rest.current === null) rest.current = active;
    settled.current = performance.now() + SETTLE;
    setFocus(i);
    go(i);
  };
  /* ...and let it go: everything back where it hung */
  const release = () => {
    clearTimeout(dwell.current);
    if (rest.current !== null) setActive(rest.current);
    rest.current = null;
    setFocus(-1);
  };
  /* Only a mouse that is really moving picks a garment: while the rail glides,
     another garment slides under a still pointer, and that must not count. */
  const onMove = e => {
    if (e.pointerType !== 'mouse' || box?.phone) return;
    clearTimeout(leave.current);
    const pt = { x: e.clientX, y: e.clientY };
    const moved = !lastPt.current || Math.hypot(pt.x - lastPt.current.x, pt.y - lastPt.current.y) > 2;
    lastPt.current = pt;
    if (!moved) return;
    const spot = e.target.closest?.('[data-i]');
    const i = spot ? Number(spot.dataset.i) : -1;
    clearTimeout(dwell.current);
    if (i < 0 || i === focus) return;
    const wait = Math.max(DWELL, settled.current - performance.now());
    dwell.current = setTimeout(() => bringForward(i), wait);
  };
  const onStageLeave = e => {
    if (e.pointerType !== 'mouse') return;
    clearTimeout(dwell.current);
    lastPt.current = null;
    leave.current = setTimeout(release, LEAVE);
  };
  /* the arrows and dots move the rail itself, so a focus ends there */
  const step = i => { clearTimeout(dwell.current); rest.current = null; setFocus(-1); go(i); };

  /* computer: the mouse on a garment sets it swaying */
  const onEnter = (e, i) => {
    if (e.pointerType !== 'mouse') return;
    if (!reduced.current && i !== focus) {
      hangerRefs.current[i]?.animate(
        [0, 1.6, -1.1, 0.6, -0.3, 0].map(d => ({ transform: `rotate(${d}deg)` })),
        { duration: 1400, easing: 'ease-out' },
      );
    }
  };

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

  const shown = focus >= 0 && !box?.phone ? focus : active;
  const focused = focus >= 0 && !box?.phone ? items[focus] : null;
  const current = items[active];
  const atStart = !loop && active === 0, atEnd = !loop && active === n - 1;

  return (
    <section className="section hrail" aria-roledescription={t('carousel')} aria-label={heading || t('Garments on the rail')}>
      <div className="wrap">
        {/* a line over the rail, the admin's heading when it has one (on a
            phone too since Nov 2026, in place of each garment's big word) */}
        <p className="hrail__eyebrow">
          {heading || (<>{t('New collection')}<span aria-hidden="true" className="hrail__pipe" />{t('Insulated workwear')}</>)}
        </p>

        <div className="hrail__stage" onPointerLeave={onStageLeave}>
          <div className="hrail__rig" aria-hidden="true">
            <span className="hrail__bar" />
          </div>

          <div
            ref={trackRef}
            className={`hrail__track${box ? ' is-ready' : ''}${focused ? ' is-focus' : ''}`}
            style={{ '--hr-glide': `${glide}s` }}
            onKeyDown={onKeyDown}
            onPointerMove={onMove}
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
                  className={`hrail__spot${front ? ' is-front' : ''}${i === shown ? ' is-hot' : ''}${focused && i === focus ? ' is-focus' : ''}${jumped.has(i) ? ' is-jump' : ''}`}
                  style={{ translate: `${leftOf(i)}px 0`, width: spotW }}
                  aria-label={front || !box?.phone ? p.title : t('{name} (show this garment)', { name: p.title })}
                  aria-current={front ? 'true' : undefined}
                  data-i={i}
                  onClick={e => onClick(e, i)}
                  onFocus={e => onFocus(e, i)}
                  onPointerEnter={e => onEnter(e, i)}
                  draggable={false}
                >
                  <span className="hrail__shadow" aria-hidden="true" />
                  <span className="hrail__hanger" ref={el => { hangerRefs.current[i] = el; }}>
                    <img className="hrail__img" src={it.front} alt="" loading="lazy" decoding="async" draggable={false}
                         srcSet={railSrcSet(it.front)} sizes={spotW ? `${Math.ceil(spotW * FOCUS.near)}px` : '(max-width: 767px) 34vw, 420px'} />
                  </span>
                </Link>
              );
            })}
          </div>

          {/* computer: the card beside the garment in focus, as in the shop's
              reference -- what it is, and the way to it */}
          <div className={`hrail__card${focused ? ' is-on' : ''}`} aria-hidden={focused ? undefined : 'true'}
               style={box ? { left: box.w / 2 + spotW * 0.78 } : undefined}>
            {items.map((it, i) => {
              const p = it.product;
              return (
                <div key={it.id} className={`hrail__cardbody${i === focus ? ' is-on' : ''}`}>
                  {p.line && <p className="hrail__cardline">{p.line}</p>}
                  <p className="hrail__cardname">{p.name || p.title}</p>
                  {it.color && <p className="hrail__cardcolor">{t(it.color)}</p>}
                  <Link href={`/product/${p.slug}`} className="hrail__cardlink" tabIndex={i === focus ? undefined : -1}>
                    {t('View product')}
                    <Icon name="arrow" size={13} />
                  </Link>
                </div>
              );
            })}
          </div>

          {/* computer: square arrows over the ends of the rail */}
          <button type="button" className="hrail__arrow hrail__arrow--prev" onClick={() => step(active - 1)} disabled={atStart} aria-label={t('Previous garment')}>
            <Icon name="back" size={22} stroke={1.5} />
          </button>
          <button type="button" className="hrail__arrow hrail__arrow--next" onClick={() => step(active + 1)} disabled={atEnd} aria-label={t('Next garment')}>
            <Icon name="forward" size={22} stroke={1.5} />
          </button>
        </div>

        <div className="hrail__below">
          {/* computer: a dot for each garment, the current one long */}
          <div className="hrail__dots">
            {items.map((it, i) => (
              <button key={it.id} type="button" className={`hrail__dot${i === active ? ' is-on' : ''}`} onClick={() => step(i)}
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
