'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Icon from './Icon';
import { useT } from '../lib/i18n/client';

/**
 * A horizontal rail you can drag, and step through with a button.
 *
 * The row scrolls natively -- that is what makes it work on a phone, with a
 * trackpad, and for anyone arrowing through it with a keyboard. What native
 * scrolling does not give a desktop mouse is any way to move it: the scrollbar
 * is hidden, a wheel scrolls the page rather than the row, and there is
 * nothing to grab. So this adds the two things a mouse needs and nothing else.
 *
 * Dragging is mouse-only on purpose. A touch screen already scrolls the row by
 * swiping, and hijacking touch would take that away to reimplement it worse.
 *
 * The scroller is this component's own child -- whatever element is passed in,
 * `.arrivals__grid` here -- so the rail does not care what is inside it and
 * the CSS that makes the row a row stays with the section that owns it.
 *
 * With `head` (the section heading), the buttons are a pill of two arrows at
 * the right of the heading row, as in the template, rather than round
 * buttons floating over the cards.
 */

/** How far a press may travel before it counts as a drag, not a click. */
const SLOP = 4;

export default function Rail({ children, label: labelProp, className = '', head = null }) {
  const t = useT();
  const label = labelProp || t('Scroll');
  const host = useRef(null);         // wraps the scroller
  const box = useRef(null);          // the scrolling element
  const drag = useRef(null);         // live gesture, or null
  const moved = useRef(false);       // did this gesture travel?
  const [at, setAt] = useState({ start: true, end: true });

  const scroller = () => box.current;

  /* Which buttons make sense right now. Also hides both when the row fits. */
  const measure = useCallback(() => {
    const el = scroller();
    if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    setAt({
      start: el.scrollLeft <= 1,
      end: max <= 1 || el.scrollLeft >= max - 1,
    });
  }, []);

  useEffect(() => {
    const el = host.current?.firstElementChild;
    if (!el) return;
    box.current = el;
    measure();

    el.addEventListener('scroll', measure, { passive: true });
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    for (const child of el.children) ro.observe(child);

    return () => { el.removeEventListener('scroll', measure); ro.disconnect(); };
  }, [measure]);

  /* --------------------------------------------------------------- dragging */
  useEffect(() => {
    const el = scroller();
    if (!el) return;

    const down = e => {
      if (e.pointerType !== 'mouse' || e.button !== 0) return;
      drag.current = { x: e.clientX, left: el.scrollLeft };
      moved.current = false;
      /* Snapping fights a drag: the row keeps springing to the nearest card
         while the pointer is still down. It comes back on release, which is
         what lands the row on a card rather than between two. */
      el.style.scrollSnapType = 'none';
      el.classList.add('is-dragging');
    };

    const move = e => {
      const d = drag.current;
      if (!d) return;
      const dx = e.clientX - d.x;
      if (!moved.current && Math.abs(dx) > SLOP) {
        moved.current = true;
        el.setPointerCapture?.(e.pointerId);
      }
      if (!moved.current) return;
      e.preventDefault();
      el.scrollLeft = d.left - dx;
    };

    const up = () => {
      if (!drag.current) return;
      drag.current = null;
      el.style.scrollSnapType = '';
      el.classList.remove('is-dragging');
      // let the click that ends a drag die before it opens a product
      if (moved.current) setTimeout(() => { moved.current = false; }, 0);
    };

    /* A drag that ends on a card would otherwise follow its link. */
    const click = e => { if (moved.current) { e.preventDefault(); e.stopPropagation(); } };
    /* Native image dragging cancels the pointer stream one frame in, which
       used to kill the gesture the moment it started. */
    const dragstart = e => { if (drag.current) e.preventDefault(); };

    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('click', click, true);
    el.addEventListener('dragstart', dragstart);
    return () => {
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
      el.removeEventListener('click', click, true);
      el.removeEventListener('dragstart', dragstart);
    };
  }, []);

  /* ---------------------------------------------------------------- buttons */
  const step = dir => {
    const el = scroller();
    if (!el) return;
    const card = el.firstElementChild?.getBoundingClientRect().width || el.clientWidth * 0.8;
    const gap = parseFloat(getComputedStyle(el).gap) || 0;
    // whole cards, as many as fit, so the row never stops mid-card
    const by = Math.max(1, Math.floor(el.clientWidth / (card + gap))) * (card + gap);
    el.scrollBy({
      left: dir * by,
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
    });
  };

  const done = at.start && at.end;      // nothing to scroll

  if (head) {
    return (
      <div className={`rail rail--headed${className ? ' ' + className : ''}`}>
        <div className="rail__head">
          {head}
          {!done && (
            <div className="rail__pill" role="group" aria-label={label}>
              <button type="button" className="rail__arrow" onClick={() => step(-1)} disabled={at.start} aria-label={t('{label}: previous', { label })}>
                <Icon name="back" size={18} />
              </button>
              <button type="button" className="rail__arrow" onClick={() => step(1)} disabled={at.end} aria-label={t('{label}: next', { label })}>
                <Icon name="forward" size={18} />
              </button>
            </div>
          )}
        </div>
        <div ref={host}>{children}</div>
      </div>
    );
  }

  return (
    <div className={`rail${className ? ' ' + className : ''}`} ref={host}>
      {children}

      {!done && (
        <>
          <button
            type="button"
            className="rail__btn rail__btn--prev"
            onClick={() => step(-1)}
            disabled={at.start}
            aria-label={t('{label}: previous', { label })}
          >
            <Icon name="chevron" size={20} />
          </button>
          <button
            type="button"
            className="rail__btn rail__btn--next"
            onClick={() => step(1)}
            disabled={at.end}
            aria-label={t('{label}: next', { label })}
          >
            <Icon name="chevron" size={20} />
          </button>
        </>
      )}
    </div>
  );
}
