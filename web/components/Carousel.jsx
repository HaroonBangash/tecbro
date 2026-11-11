'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Icon from './Icon';
import { useT } from '../lib/i18n/client';

/**
 * A scroll-snap rail with arrow controls — the template's product slider.
 * It stays a plain scroller underneath, so touch, trackpad and keyboard all
 * work without JavaScript doing the scrolling.
 *
 * `perView` mirrors the template's slides-per-view at its own breakpoints:
 * desktop, laptop (<=1366), tabletExtra (<=1200), tablet (<=1024),
 * mobileExtra (<=880) and mobile (<=767). A fractional value is deliberate —
 * it leaves the next card peeking, which is how the template signals the rail
 * scrolls.
 */
const DEFAULT_PER = { desktop: 4, laptop: 4, tabletExtra: 4, tablet: 3.5, mobileExtra: 2.5, mobile: 1.5 };

export default function Carousel({ children, label: labelProp, className = '', perView }) {
  const t = useT();
  const label = labelProp || t('Products');
  const rail = useRef(null);
  const [atStart, setAtStart] = useState(true);
  const [atEnd, setAtEnd] = useState(false);

  const measure = useCallback(() => {
    const el = rail.current;
    if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    setAtStart(el.scrollLeft <= 4);
    setAtEnd(el.scrollLeft >= max - 4);
  }, []);

  useEffect(() => {
    const el = rail.current;
    if (!el) return;
    measure();
    el.addEventListener('scroll', measure, { passive: true });
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => { el.removeEventListener('scroll', measure); ro.disconnect(); };
  }, [measure]);

  const nudge = dir => {
    const el = rail.current;
    if (!el) return;
    const first = el.firstElementChild;
    const step = first ? first.getBoundingClientRect().width + 20 : el.clientWidth * 0.8;
    el.scrollBy({ left: dir * step, behavior: 'smooth' });
  };

  /* Cards arrive one after another rather than the whole rail landing at once.
     Indices go on the DOM so the delay costs two custom properties rather than
     an animation per card. */
  useEffect(() => {
    const el = rail.current;
    if (!el) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
        typeof IntersectionObserver === 'undefined') {
      el.classList.add('is-in');
      return;
    }
    const kids = el.children;
    for (let i = 0; i < kids.length; i++) kids[i].style.setProperty('--i', i);
    const io = new IntersectionObserver(entries => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        el.classList.add('is-in');
        io.unobserve(el);
      }
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.05 });
    io.observe(el);
    return () => io.disconnect();
  }, [children]);

  /* Click-and-drag with a mouse. Touch already scrolls natively, but on desktop
     a rail that only moves by its arrows feels inert -- people try to drag it.
     A drag of more than a few pixels swallows the click that follows, so using
     a card as a handle does not open the product. */
  useEffect(() => {
    const el = rail.current;
    if (!el) return;
    let down = false, startX = 0, startLeft = 0, moved = 0;

    const onDown = e => {
      if (e.button !== 0 || e.pointerType !== 'mouse') return;
      down = true; moved = 0;
      startX = e.clientX; startLeft = el.scrollLeft;
    };
    const onMove = e => {
      if (!down) return;
      const dx = e.clientX - startX;
      moved = Math.max(moved, Math.abs(dx));
      if (moved > 4) {
        el.classList.add('is-dragging');
        el.scrollLeft = startLeft - dx;
      }
    };
    const onUp = () => {
      if (!down) return;
      down = false;
      el.classList.remove('is-dragging');
      if (moved > 4) {
        const kill = ev => { ev.preventDefault(); ev.stopPropagation(); };
        el.addEventListener('click', kill, { capture: true, once: true });
        setTimeout(() => el.removeEventListener('click', kill, { capture: true }), 0);
      }
    };

    el.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      el.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, []);

  const per = { ...DEFAULT_PER, ...(perView || {}) };
  const railVars = {
    '--per-desk': per.desktop,
    '--per-lap': per.laptop,
    '--per-tabx': per.tabletExtra,
    '--per-tab': per.tablet,
    '--per-mobx': per.mobileExtra,
    '--per-mob': per.mobile,
  };

  return (
    <div className={`carousel ${className}`}>
      <div className="carousel__rail" ref={rail} style={railVars} role="group" aria-label={label} tabIndex={0}>
        {children}
      </div>
      <div className={`carousel__nav${atStart && atEnd ? ' is-idle' : ''}`}>
        <button type="button" onClick={() => nudge(-1)} disabled={atStart} aria-label={t('Previous')}>
          <Icon name="chevron" size={18} style={{ transform: 'rotate(180deg)' }} />
        </button>
        <button type="button" onClick={() => nudge(1)} disabled={atEnd} aria-label={t('Next')}>
          <Icon name="chevron" size={18} />
        </button>
      </div>
    </div>
  );
}
