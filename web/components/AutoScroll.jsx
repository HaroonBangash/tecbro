'use client';

import { Children, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import Icon from './Icon';
import { useT } from '../lib/i18n/client';

/* useLayoutEffect warns when a client component is rendered on the server */
const useIsoLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

/**
 * A strip that scrolls itself, and that the visitor can also take hold of.
 *
 * The position is a real scroll position, not a CSS transform. That single
 * decision is what makes it grabbable: a finger on a touch screen scrolls it
 * natively, with the platform's own momentum and its own decision about
 * whether a swipe was meant for the strip or for the page. Hand-written touch
 * physics never feels as good as the ones already in the browser. A mouse gets
 * click-and-drag on top, because a mouse cannot flick a scroll container.
 *
 * The drift is then just a few pixels of scrollLeft per frame, and it yields
 * to the visitor: it stops while a pointer is over the strip, while a drag or
 * a swipe is in progress, and for a moment afterwards so momentum can play out
 * before the animation takes the wheel back.
 *
 * The loop. The children are laid out as an even number of identical groups,
 * so the strip can be silently teleported by exactly half its length whenever
 * it reaches either end. Both ends look the same, so the jump is invisible,
 * and it happens whether the strip drifted there or was thrown there.
 *
 * The duplicates. Every group after the first is a visual copy, so it is
 * hidden from assistive technology and its focusable children are taken out of
 * the tab order -- otherwise a keyboard would walk the same eight products
 * twice. What they must NOT be is `inert`: a copy is on screen for half of
 * every lap, and inert would make those cards look clickable and do nothing.
 *
 * Under prefers-reduced-motion the drift never starts, the duplicate groups
 * are dropped, and what is left is an ordinary scroll-snapping row.
 */
export default function AutoScroll({
  children,
  label: labelProp,
  direction = 'right',
  secondsPerCard = 5,
  minCards = 8,
  className = '',
}) {
  const t = useT();
  const label = labelProp || t('items');
  const items = Children.toArray(children);
  const viewport = useRef(null);
  const [paused, setPaused] = useState(false);
  const pausedRef = useRef(false);

  const enough = items.length >= 2;
  const copies = enough ? Math.max(1, Math.ceil(minCards / items.length)) : 1;
  const cardsPerHalf = copies * items.length;

  /* 'right' means the cards travel left-to-right, which is the scroll position
     decreasing. 'left' is the conventional direction. */
  const sign = direction === 'left' ? 1 : -1;

  /* Start half a length in, so there is runway in both directions before the
     first wrap. Done before paint so the strip never appears at one end and
     then jump. */
  useIsoLayoutEffect(() => {
    const el = viewport.current;
    if (!el || !enough) return;
    const half = el.scrollWidth / 2;
    if (half > 0) el.scrollLeft = half;
  }, [enough]);

  /* The duplicates stay clickable but leave the tab order and the a11y tree. */
  useEffect(() => {
    const el = viewport.current;
    if (!el) return;
    const groups = [...el.querySelectorAll('.ascroll__group')].slice(1);
    const touched = [];
    for (const g of groups) {
      g.setAttribute('aria-hidden', 'true');
      for (const node of g.querySelectorAll('a[href], button, input, select, textarea, [tabindex]')) {
        touched.push([node, node.getAttribute('tabindex')]);
        node.setAttribute('tabindex', '-1');
      }
    }
    return () => { for (const [node, prev] of touched) {
      if (prev === null) node.removeAttribute('tabindex'); else node.setAttribute('tabindex', prev);
    } };
  }, [items.length, copies]);

  useEffect(() => { pausedRef.current = paused; }, [paused]);
  const togglePause = useCallback(() => setPaused(p => !p), []);

  useEffect(() => {
    const el = viewport.current;
    if (!el || !enough) return;

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const fine = window.matchMedia('(hover: hover) and (pointer: fine)');

    let raf = 0, last = 0, idleTimer = 0;
    let hovering = false, busy = false, dragging = false;
    let startX = 0, startScroll = 0, moved = 0, suppressClick = false;
    let lastDriven = -1;

    /* Teleport by half a length at either end. Both ends are identical, so
       nothing about this is visible. */
    const wrap = () => {
      const half = el.scrollWidth / 2;
      const max = el.scrollWidth - el.clientWidth;
      if (!(half > 0) || max <= 0) return;
      if (el.scrollLeft <= 0.5) el.scrollLeft = Math.min(el.scrollLeft + half, max);
      else if (el.scrollLeft >= max - 0.5) el.scrollLeft = Math.max(el.scrollLeft - half, 0);
    };

    const settle = () => {
      clearTimeout(idleTimer);
      // long enough for a flick's momentum to play out before the drift resumes
      idleTimer = setTimeout(() => { busy = false; }, 1400);
    };
    const hold = () => { busy = true; clearTimeout(idleTimer); };

    const frame = now => {
      raf = requestAnimationFrame(frame);
      const dt = last ? Math.min((now - last) / 1000, 0.05) : 0;
      last = now;
      wrap();
      if (dt === 0 || busy || dragging || hovering || pausedRef.current || reduced.matches) return;
      const half = el.scrollWidth / 2;
      if (!(half > 0)) return;
      const pxPerSec = half / (cardsPerHalf * secondsPerCard);
      const next = el.scrollLeft + sign * pxPerSec * dt;
      el.scrollLeft = next;
      lastDriven = el.scrollLeft;
    };

    /* --------------------------------------------------------- interaction */
    const onEnter = () => { if (fine.matches) hovering = true; };
    const onLeave = () => { hovering = false; };

    const onPointerDown = e => {
      hold();
      if (e.pointerType !== 'mouse' || e.button !== 0) return;  // touch scrolls natively
      dragging = true; moved = 0;
      startX = e.clientX; startScroll = el.scrollLeft;
      try { el.setPointerCapture(e.pointerId); } catch {}
      el.classList.add('is-dragging');
    };
    const onPointerMove = e => {
      if (!dragging) return;
      const dx = e.clientX - startX;
      if (Math.abs(dx) > moved) moved = Math.abs(dx);
      el.scrollLeft = startScroll - dx;
      if (moved > 6) e.preventDefault();
    };
    const endDrag = e => {
      if (dragging) {
        dragging = false;
        el.classList.remove('is-dragging');
        try { el.releasePointerCapture(e.pointerId); } catch {}
        if (moved > 6) {
          // a drag that ends on a link must not also follow it
          suppressClick = true;
          setTimeout(() => { suppressClick = false; }, 400);
        }
      }
      settle();
    };
    const onClickCapture = e => {
      if (!suppressClick) return;
      suppressClick = false;
      e.preventDefault();
      e.stopPropagation();
    };

    /* Product cards are images inside links, and both are natively draggable,
       so the browser started its own drag-and-drop on the first move -- which
       fires pointercancel and takes the pointer away from us. Without this the
       strip followed the mouse for exactly one frame and then stopped. */
    const onDragStart = e => { if (dragging) e.preventDefault(); };

    const onWheel = () => { hold(); settle(); };
    const onTouchStart = () => hold();
    const onTouchEnd = () => settle();
    const onScroll = () => {
      // a scroll we did not cause is the visitor's; keep the drift out of the way
      if (lastDriven < 0 || Math.abs(el.scrollLeft - lastDriven) > 2) { hold(); settle(); }
    };

    el.addEventListener('pointerenter', onEnter);
    el.addEventListener('pointerleave', onLeave);
    el.addEventListener('pointerdown', onPointerDown);
    el.addEventListener('pointermove', onPointerMove);
    el.addEventListener('pointerup', endDrag);
    el.addEventListener('pointercancel', endDrag);
    el.addEventListener('click', onClickCapture, true);
    el.addEventListener('dragstart', onDragStart);
    el.addEventListener('wheel', onWheel, { passive: true });
    el.addEventListener('touchstart', onTouchStart, { passive: true });
    el.addEventListener('touchend', onTouchEnd, { passive: true });
    el.addEventListener('scroll', onScroll, { passive: true });

    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(idleTimer);
      el.removeEventListener('pointerenter', onEnter);
      el.removeEventListener('pointerleave', onLeave);
      el.removeEventListener('pointerdown', onPointerDown);
      el.removeEventListener('pointermove', onPointerMove);
      el.removeEventListener('pointerup', endDrag);
      el.removeEventListener('pointercancel', endDrag);
      el.removeEventListener('click', onClickCapture, true);
    el.removeEventListener('dragstart', onDragStart);
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchend', onTouchEnd);
      el.removeEventListener('scroll', onScroll);
    };
  }, [enough, cardsPerHalf, secondsPerCard, sign]);

  if (!enough) {
    return items.length ? <div className={`ascroll ascroll--single ${className}`}>{items}</div> : null;
  }

  return (
    <div className={`ascroll ${className}`}>
      <div
        ref={viewport}
        className="ascroll__viewport"
        /* a scrollable region needs to be reachable and named without a mouse */
        tabIndex={0}
        role="group"
        aria-label={t('{label} — scrollable, drag or use the arrow keys', { label })}
      >
        <div className="ascroll__track" data-dir={direction === 'left' ? 'left' : 'right'}>
          {Array.from({ length: copies * 2 }, (_, g) => (
            <div key={g} className="ascroll__group" aria-hidden={g === 0 ? undefined : 'true'}>
              {items.map((node, i) => (
                <div className="ascroll__item" key={i}>{node}</div>
              ))}
            </div>
          ))}
        </div>
      </div>

      <div className="ascroll__controls">
        <button
          type="button"
          className="ascroll__toggle"
          onClick={togglePause}
          aria-pressed={paused}
        >
          <Icon name={paused ? 'play' : 'pause'} size={13} filled />
          {paused ? t('Play {label}', { label }) : t('Pause {label}', { label })}
        </button>
      </div>
    </div>
  );
}
