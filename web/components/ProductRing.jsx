'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from '../lib/i18n/Link';
import Icon from './Icon';
import { useT } from '../lib/i18n/client';
import { Money } from '../lib/currency';
import { imageUrl } from '../lib/format';

/**
 * The product ring (Dec 2026, after a reference video the shop sent): the
 * garments stand round a ring on a white floor, every one facing the shopper.
 * The one in front is clearly the biggest and sharp; the moment it moves off
 * the front it shrinks to the size of the rest, and the next one grows as it
 * comes round. Going round the back they get smaller, softer and fainter, and
 * stand a little higher, as a ring seen from just above would. The photos are fronts on white, so on the white stage
 * they read as cut-outs.
 *
 *   Turning:  only when the shopper moves it, never on its own (the shop
 *             found a ring that kept turning annoying, Dec 2026). With the
 *             mouse resting on the left or right edge of the stage (marked
 *             with an arrow that lights up), that side turns calmly towards
 *             the front; anywhere else it holds still, settled with one
 *             garment square to the front, so the shopper can reach any
 *             garment and click it. A small label beside the mouse says what
 *             happens there ("Turn" or "View"). The first version turned
 *             across the whole stage and much faster: too fast, and the
 *             shopper could not tell where it would turn (Dec 2026). Drag or swipe to spin it by hand
 *             (it carries on a little, then settles); the arrows step it.
 *   Picking:  a click (a tap) on a garment turns it to the front; the rest
 *             fade back and its details come in beside it (below it on a
 *             phone): name, rating, price, colours, sizes and the way to its
 *             page. The close button or Escape puts the ring back.
 *   Keyboard: Tab to a garment turns it to the front; Enter picks it; the
 *             arrow keys step the ring; Escape closes.
 *
 * Everything moves in one requestAnimationFrame loop that writes the
 * transforms straight onto the garments (no React render per frame), and the
 * loop sleeps while the ring is still or off screen. With reduced motion every
 * move is quick.
 */

const TAU = Math.PI * 2;
const wrapA = a => ((((a + Math.PI) % TAU) + TAU) % TAU) - Math.PI;   // to [-π, π)
const ease = (rate, dt) => 1 - Math.exp(-rate * dt);

const EDGE = 0.15;      // each turning edge, as a share of the stage's width
const V_MIN = 0.32;     // radians a second just inside an edge (a garment every 2 s or so)
const V_MAX = 0.62;     // at the very edge of the stage
const SIZE = 1.08;      // every garment a little bigger than the first version (asked for, Dec 2026)
const TAP = 6;          // px a press may move and still be a click

/* The photo at the width the ring needs, through Next's resizer (same origin,
   so the browser may read its pixels). */
const photoUrl = (src, w) => `/_next/image?url=${encodeURIComponent(src)}&w=${w}&q=90`;   // 75 and 90 are the qualities next.config allows

/**
 * A cut-out of a garment photographed on white: the white round it (every
 * near-white pixel that joins the photo's edge) made see-through, so the
 * garments in front hide the ones behind, as people standing in a ring would.
 * White inside the garment (stripes, logos) is not touched, as it does not
 * join the edge. The pale pixels along the outline fade out by how pale they
 * are, so there is no white rim. Done once per photo, in the browser, so a
 * new product needs nothing doing; until it is ready (or if it fails) the
 * photo shows as it is, blended into the floor.
 */
async function cutOut(url) {
  const img = new window.Image();
  img.decoding = 'async';
  img.src = url;
  await img.decode();
  const w = img.naturalWidth, h = img.naturalHeight;
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const cx = cv.getContext('2d', { willReadFrequently: true });
  cx.drawImage(img, 0, 0);
  const im = cx.getImageData(0, 0, w, h);
  const d = im.data;
  const white = i => {
    const r = d[i], g = d[i + 1], b = d[i + 2];
    return r > 238 && g > 238 && b > 238 && Math.max(r, g, b) - Math.min(r, g, b) < 14;
  };
  const gone = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let head = 0, tail = 0;
  const push = p => { if (!gone[p] && white(p * 4)) { gone[p] = 1; queue[tail++] = p; } };
  for (let x = 0; x < w; x++) { push(x); push((h - 1) * w + x); }
  for (let y = 0; y < h; y++) { push(y * w); push(y * w + w - 1); }
  while (head < tail) {
    const p = queue[head++];
    const x = p % w;
    if (x > 0) push(p - 1);
    if (x < w - 1) push(p + 1);
    if (p >= w) push(p - w);
    if (p < w * (h - 1)) push(p + w);
  }
  for (let p = 0; p < w * h; p++) {
    const i = p * 4;
    if (gone[p]) { d[i + 3] = 0; continue; }
    /* on the outline: as see-through as it is pale */
    const x = p % w;
    const edge = (x > 0 && gone[p - 1]) || (x < w - 1 && gone[p + 1]) || (p >= w && gone[p - w]) || (p < w * (h - 1) && gone[p + w]);
    if (edge) {
      const lum = (d[i] + d[i + 1] + d[i + 2]) / 3;
      if (lum > 190) d[i + 3] = Math.round(255 * Math.min(1, (255 - lum) / 65));
    }
  }
  cx.putImageData(im, 0, 0);
  const blob = await new Promise(r => cv.toBlob(r, 'image/webp', 0.9));
  if (!blob) throw new Error('no blob');
  return URL.createObjectURL(blob);
}

export default function ProductRing({ products, eyebrow, heading }) {
  const t = useT();
  const N = products.length;
  const step = TAU / N;

  const stageRef = useRef(null);
  const itemRefs = useRef([]);
  const detailRef = useRef(null);
  const cueRef = useRef(null);
  const sim = useRef({
    a: 0, v: 0, snap: null, hover: null, drag: null, fling: false,
    o: 0, oTarget: 0, sel: -1, W: 1000, H: 600, phone: false,
    visible: false, running: false, last: 0, reduced: false, front: 0,
  });
  const [front, setFront] = useState(0);
  const [cuts, setCuts] = useState({});         // product id -> cut-out URL
  const [open, setOpen] = useState(null);       // the picked garment's index

  /* ------------------------------------------------------------ drawing */
  const draw = useCallback(() => {
    const s = sim.current;
    const { W, H, phone, o } = s;
    const Rx = phone ? W * 0.54 : Math.min(W * 0.43, 600);
    const lift = H * (phone ? 0.11 : 0.13);
    for (let i = 0; i < N; i++) {
      const el = itemRefs.current[i];
      if (!el) continue;
      const th = wrapA(i * step - s.a);
      const c = Math.cos(th);
      const d = (c + 1) / 2;                       // 1 in front, 0 at the back
      let x = Math.sin(th) * Rx;
      let y = -(1 - d) * lift;
      /* size: the ring shrinks towards the back, and the garment in front gets
         a boost of its own that is gone within half a step either side, so
         the one in front stands out and its neighbours are no bigger than
         the rest */
      const focus = Math.exp(-((th / (step * 0.5)) ** 2));
      /* on a phone everything stands taller: the one in front fills the stage
         and its neighbours are about two thirds of it (the owner's marked-up
         screenshot, Dec 2026) */
      let k = SIZE * (phone
        ? 0.58 + 0.25 * Math.pow(d, 1.5) + 0.34 * focus
        : 0.4 + 0.25 * Math.pow(d, 1.5) + 0.35 * focus);
      let blur = Math.max(0, 0.78 - d) * (phone ? 5 : 7);
      let op = 0.22 + 0.78 * Math.pow(d, 0.9);
      let z = Math.round(d * 1000);
      if (o > 0.001) {
        if (i === s.sel) {
          /* the picked one: to the left of its details (a computer) or up
             above them (a phone), full and sharp */
          const tx = phone ? 0 : -Math.min(W * 0.17, 250);
          const ty = 0;
          const tk = phone ? 1.14 : 1.12;
          x += (tx - x) * o; y += (ty - y) * o; k += (tk - k) * o;
          blur *= 1 - o; op += (1 - op) * o; z = 2000;
        } else {
          x += Math.sign(x || 1) * o * W * 0.12;
          k *= 1 - 0.18 * o;
          op *= Math.max(0, 1 - o * 1.4);
          blur += o * 4;
        }
      }
      el.style.transform = `translate3d(calc(-50% + ${x.toFixed(1)}px), ${y.toFixed(1)}px, 0) scale(${k.toFixed(4)})`;
      el.style.opacity = op.toFixed(3);
      el.style.zIndex = String(z);
      const b = Math.round(blur * 2) / 2;
      el.style.filter = b > 0.25 ? `blur(${b}px)` : 'none';
      el.style.visibility = op < 0.02 ? 'hidden' : 'visible';
      el.style.pointerEvents = o > 0.5 && i !== s.sel ? 'none' : 'auto';
    }
  }, [N, step]);

  /* ------------------------------------------------------------ the loop */
  const frame = useCallback(now => {
    const s = sim.current;
    const dt = Math.min(0.05, Math.max(0.001, (now - (s.last || now)) / 1000));
    s.last = now;
    const fast = s.reduced ? 3 : 1;

    if (s.drag) {
      /* the pointer moves it (pointermove) */
    } else if (s.snap != null) {
      /* on a phone the ring settles on the next garment gently (asked for, Dec 2026) */
      s.a += (s.snap - s.a) * ease((s.phone ? 3.6 : 8) * fast, dt);
      s.v = 0;
      if (Math.abs(s.snap - s.a) < 0.0004) { s.a = s.snap; s.snap = null; }
    } else if (s.fling) {
      s.a += s.v * dt;
      s.v *= Math.exp(-(s.phone ? 5 : 3.2) * dt);
      if (Math.abs(s.v) < 0.35) { s.fling = false; s.snap = Math.round(s.a / step) * step; }
    } else {
      let want = 0;
      if (s.hover != null && s.o < 0.01) {
        const fx = s.hover;                     // 0 (left side of the stage) .. 1 (right)
        if (fx < EDGE) want = -(V_MIN + (V_MAX - V_MIN) * (1 - fx / EDGE));
        else if (fx > 1 - EDGE) want = V_MIN + (V_MAX - V_MIN) * ((fx - (1 - EDGE)) / EDGE);
      }
      s.v += (want - s.v) * ease(want === 0 ? 4 : 2.2, dt);
      s.a += s.v * dt;
      /* nothing driving it: settle a garment square to the front */
      if (want === 0 && Math.abs(s.v) < 0.12) {
        const near = Math.round(s.a / step) * step;
        s.a += (near - s.a) * ease(5 * fast, dt);
      }
    }
    s.o += (s.oTarget - s.o) * ease(s.reduced ? 20 : 6, dt);
    if (Math.abs(s.oTarget - s.o) < 0.001) s.o = s.oTarget;

    draw();
    const f = ((Math.round(s.a / step) % N) + N) % N;
    if (f !== s.front) { s.front = f; setFront(f); }

    const busy = s.drag || s.snap != null || s.fling || Math.abs(s.v) > 0.0005 || s.o !== s.oTarget
      || s.hover != null
      || Math.abs(s.a - Math.round(s.a / step) * step) > 0.0005;
    if (s.visible && busy) requestAnimationFrame(frame);
    else s.running = false;
  }, [N, step, draw]);

  const wake = useCallback(() => {
    const s = sim.current;
    if (s.running || !s.visible) return;
    s.running = true; s.last = 0;
    requestAnimationFrame(frame);
  }, [frame]);

  /* size, visibility, reduced motion */
  useEffect(() => {
    const s = sim.current;
    const stage = stageRef.current;
    if (!stage) return undefined;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const setReduced = () => { s.reduced = mq.matches; };
    setReduced();
    mq.addEventListener?.('change', setReduced);
    const measure = () => {
      const r = stage.getBoundingClientRect();
      s.W = r.width; s.H = r.height; s.phone = r.width < 700;
      draw();
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(stage);
    const io = new IntersectionObserver(([e]) => { s.visible = e.isIntersecting; if (s.visible) wake(); }, { rootMargin: '120px' });
    io.observe(stage);
    return () => { ro.disconnect(); io.disconnect(); mq.removeEventListener?.('change', setReduced); };
  }, [draw, wake]);


  /* the cut-outs, one photo after another, once the ring is near the screen */
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return undefined;
    let gone = false;
    const made = [];
    const run = async () => {
      const w = sim.current.phone ? 640 : 750;
      for (const q of products) {
        if (gone) return;
        try {
          const url = await cutOut(photoUrl(imageUrl(q.image), w));
          if (gone) { URL.revokeObjectURL(url); return; }
          made.push(url);
          setCuts(c => ({ ...c, [q.id]: url }));
        } catch { /* that one stays blended */ }
        await new Promise(r => setTimeout(r, 0));   // let the page breathe between photos
      }
    };
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      (window.requestIdleCallback || (f => setTimeout(f, 200)))(() => run());
    }, { rootMargin: '600px' });
    io.observe(stage);
    return () => { gone = true; io.disconnect(); made.forEach(u => URL.revokeObjectURL(u)); };
  }, [products]);

  /* ------------------------------------------------------------ actions */
  const turnTo = useCallback(i => {
    const s = sim.current;
    s.fling = false; s.v = 0;
    s.snap = s.a + wrapA(i * step - s.a);
    wake();
  }, [step, wake]);
  const stepBy = useCallback(n => {
    const s = sim.current;
    const base = s.snap != null ? s.snap : Math.round(s.a / step) * step;
    s.fling = false; s.v = 0;
    s.snap = base + n * step;
    wake();
  }, [step, wake]);

  const pick = useCallback(i => {
    const s = sim.current;
    s.sel = i; s.oTarget = 1; s.hover = null;
    if (stageRef.current) stageRef.current.dataset.zone = '';
    turnTo(i);
    setOpen(i);
    /* a phone shows the details under the stage: bring them up */
    if (sim.current.phone) {
      setTimeout(() => detailRef.current?.scrollIntoView({ behavior: sim.current.reduced ? 'auto' : 'smooth', block: 'nearest' }), 380);
    }
  }, [turnTo]);
  const close = useCallback(() => {
    const s = sim.current;
    s.oTarget = 0;
    setOpen(null);
    wake();
    /* the garment stays picked until it is back in the ring */
    setTimeout(() => { if (sim.current.oTarget === 0) sim.current.sel = -1; wake(); }, 700);
    itemRefs.current[s.sel]?.focus({ preventScroll: true });
  }, [wake]);

  useEffect(() => {
    if (open == null) return undefined;
    const key = e => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, [open, close]);

  /* ------------------------------------------------------------ pointer */
  const moved = useRef(false);
  const onPointerDown = e => {
    if (open != null || e.button > 0) return;
    const s = sim.current;
    s.drag = { x0: e.clientX, a0: s.a, lx: e.clientX, lt: performance.now(), id: e.pointerId };
    s.snap = null; s.fling = false; s.v = 0;
    moved.current = false;
    wake();
  };
  const onPointerMove = e => {
    const s = sim.current;
    if (s.drag && e.pointerId === s.drag.id) {
      const dx = e.clientX - s.drag.x0;
      if (!moved.current && Math.abs(dx) > TAP) {
        moved.current = true;
        try { stageRef.current.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      }
      if (moved.current) {
        const R = s.phone ? s.W * 0.54 : Math.min(s.W * 0.43, 600);
        const now = performance.now();
        const ddt = Math.max(1, now - s.drag.lt) / 1000;
        s.v = 0.7 * s.v + 0.3 * (-(e.clientX - s.drag.lx) / R / ddt);
        s.drag.lx = e.clientX; s.drag.lt = now;
        s.a = s.drag.a0 - dx / R;
      }
      return;
    }
    if (e.pointerType === 'mouse' && open == null) {
      const stage = stageRef.current;
      const r = stage.getBoundingClientRect();
      s.hover = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
      const zone = s.hover < EDGE ? 'left' : s.hover > 1 - EDGE ? 'right' : (e.target.closest?.('.pring__item') ? 'view' : '');
      if (stage.dataset.zone !== zone) stage.dataset.zone = zone;
      /* the label that rides beside the mouse */
      const cue = cueRef.current;
      if (cue) cue.style.transform = `translate3d(${(e.clientX - r.left + 18).toFixed(0)}px, ${(e.clientY - r.top + 20).toFixed(0)}px, 0)`;
      wake();
    }
  };
  const endDrag = e => {
    const s = sim.current;
    if (!s.drag || (e && e.pointerId !== s.drag.id)) return;
    s.drag = null;
    if (moved.current) {
      /* a swipe on a phone carries the ring a garment or so, not half way round */
      const top = s.phone ? 1.5 : 6;
      s.v = Math.max(-top, Math.min(top, s.v));
      s.fling = true;
      /* the click that follows this drag (if any) comes straight after;
         nothing later is mistaken for it */
      setTimeout(() => { moved.current = false; }, 0);
    }
    wake();
  };
  const onPointerLeave = e => {
    if (e.pointerType === 'mouse') { sim.current.hover = null; if (stageRef.current) stageRef.current.dataset.zone = ''; wake(); }
  };
  /* a drag that ends over a garment is not a click on it */
  const onClickCapture = e => { if (moved.current) { e.preventDefault(); e.stopPropagation(); moved.current = false; } };

  const onKeyDown = e => {
    if (open != null) return;
    if (e.key === 'ArrowRight') { e.preventDefault(); stepBy(1); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); stepBy(-1); }
  };

  if (N < 3) return null;
  const p = open != null ? products[open] : null;
  const shown = products[front];
  const reduced = q => q.salePercent > 0 && q.saleMinPrice > 0;

  return (
    <section className="section pring" aria-label={heading || t('The range in the round')}>
      <div className="wrap">
        <div className="pring__head">
          <div>
            <p className="eyebrow">{eyebrow || t('The range in the round')}</p>
            <h2 className="h-section">{heading || t('Spin the range.')}</h2>
          </div>
        </div>
      </div>

      {/* the stage and, once one is picked, its details: over the stage on a
          computer, under it on a phone */}
      <div className={`pring__theatre${open != null ? ' is-open' : ''}`}>
      <div
        ref={stageRef}
        className={`pring__stage${open != null ? ' is-open' : ''}`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onPointerLeave={onPointerLeave}
        onClickCapture={onClickCapture}
        onKeyDown={onKeyDown}
      >
        <div className="pring__floor" aria-hidden="true" />
        {/* where the mouse turns it: an arrow at each edge, lit while the mouse is on it */}
        <span className="pring__edge pring__edge--left" aria-hidden="true"><i><Icon name="back" size={20} /></i></span>
        <span className="pring__edge pring__edge--right" aria-hidden="true"><i><Icon name="forward" size={20} /></i></span>
        <span ref={cueRef} className="pring__cue" aria-hidden="true">
          <span className="pring__cue-left"><Icon name="back" size={13} />{t('Turn')}</span>
          <span className="pring__cue-right">{t('Turn')}<Icon name="forward" size={13} /></span>
          <span className="pring__cue-view">{t('View')}</span>
        </span>
        {products.map((q, i) => (
          <button
            key={q.id}
            ref={el => { itemRefs.current[i] = el; }}
            type="button"
            className={`pring__item${cuts[q.id] ? ' is-cut' : ''}`}
            onClick={() => (open === i ? null : pick(i))}
            onFocus={e => { if (open == null && e.target.matches(':focus-visible')) turnTo(i); }}
            aria-label={t('See {name}', { name: q.title })}
            aria-expanded={open === i}
            aria-controls="pring-detail"
            tabIndex={open != null && open !== i ? -1 : 0}
          >
            <span className="pring__photo">
              {/* the cut-out once it is made; the photo itself until then */}
              <img src={cuts[q.id] || photoUrl(imageUrl(q.image), 750)} alt="" draggable={false}
                   loading="lazy" decoding="async" />
            </span>
            <span className="pring__shadow" aria-hidden="true" />
          </button>
        ))}
      </div>

        <div ref={detailRef} id="pring-detail" className={`pring__detail${p ? ' is-on' : ''}`} role="region" aria-live="polite"
             aria-label={p ? p.title : undefined} hidden={!p}>
          {p && (
            <>
              <button type="button" className="pring__close" onClick={close} aria-label={t('Close')}>
                <Icon name="close" size={18} />
              </button>
              <p className="pring__cat">{p.categoryName}</p>
              <h3 className="pring__name">{p.line && <span>{p.line}</span>}{p.name || p.title}</h3>
              {p.tagline && <p className="pring__tag">{p.tagline}</p>}
              <div className="pring__facts">
                {p.rating && <span className="pring__chip"><Icon name="snow" size={15} />{t('Rated to {rating}', { rating: p.rating })}</span>}
                {p.warmth > 0 && (
                  <span className="pring__warmth" aria-label={t('Warmth {n} of 5', { n: p.warmth })}>
                    {[1, 2, 3, 4, 5].map(n => <i key={n} className={n <= p.warmth ? 'is-on' : ''} />)}
                  </span>
                )}
              </div>
              <p className={`pring__price${reduced(p) ? ' is-sale' : ''}`}>
                {reduced(p) ? (
                  <><b><Money usd={p.saleMinPrice} /></b><s><Money usd={p.minPrice} /></s><em>−{p.salePercent}%</em></>
                ) : <b><Money usd={p.minPrice} /></b>}
              </p>
              {p.features?.some(f => !(p.rating && /^rated to/i.test(f))) && (
                <ul className="pring__features">
                  {p.features.filter(f => !(p.rating && /^rated to/i.test(f))).slice(0, 3).map(f => <li key={f}><Icon name="check" size={14} />{f}</li>)}
                </ul>
              )}
              {p.colors?.length > 0 && (
                <div className="pring__row">
                  <span className="pring__label">{t('Colour')}</span>
                  <span className="pring__swatches">
                    {p.colors.map(c => <span key={c.name} className="pring__swatch" style={{ '--sw': c.hex }} title={c.name}><i />{c.name}</span>)}
                  </span>
                </div>
              )}
              {p.sizes?.length > 0 && (
                <div className="pring__row">
                  <span className="pring__label">{t('Sizes')}</span>
                  <span className="pring__sizes">{p.sizes.map(z => <span key={z}>{z}</span>)}</span>
                </div>
              )}
              <Link href={`/product/${p.slug}`} className="btn pring__cta">
                {t('View product')}<Icon name="arrow" size={15} />
              </Link>
            </>
          )}
        </div>
      </div>

      <div className="wrap">
        <div className={`pring__bar${open != null ? ' is-quiet' : ''}`}>
          <button type="button" className="pring__arrow" onClick={() => stepBy(-1)} aria-label={t('Previous')} disabled={open != null}>
            <Icon name="back" size={18} />
          </button>
          <p className="pring__now" aria-live="polite">
            <span className="pring__count">{String(front + 1).padStart(2, '0')} / {String(N).padStart(2, '0')}</span>
            <span className="pring__title">{shown?.title}</span>
          </p>
          <button type="button" className="pring__arrow" onClick={() => stepBy(1)} aria-label={t('Next')} disabled={open != null}>
            <Icon name="forward" size={18} />
          </button>
        </div>
      </div>
    </section>
  );
}
