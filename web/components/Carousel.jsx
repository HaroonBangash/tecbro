'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Icon from './Icon';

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

export default function Carousel({ children, label = 'Products', className = '', perView }) {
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
      <div className="carousel__nav">
        <button type="button" onClick={() => nudge(-1)} disabled={atStart} aria-label="Previous">
          <Icon name="chevron" size={18} style={{ transform: 'rotate(180deg)' }} />
        </button>
        <button type="button" onClick={() => nudge(1)} disabled={atEnd} aria-label="Next">
          <Icon name="chevron" size={18} />
        </button>
      </div>
    </div>
  );
}
