'use client';

import { useEffect, useState } from 'react';
import Icon from './Icon';
import { useT } from '../lib/i18n/client';

/**
 * How far down the page you are, drawn as a ring, with an arrow back to the
 * top inside it.
 *
 * The ring is the useful half: a long homepage gives no sense of how much is
 * left, and a scrollbar is hidden on a phone and easy to miss on a desktop.
 *
 * Two shapes, one source of truth. On a phone it is the last slot in the dock,
 * where the basket used to be; on a desktop it is a button that floats near
 * the bottom corner and only appears once there is something to go back to.
 */

const R = 10;                       // in a 24-unit box, leaving room for the stroke
const C = 2 * Math.PI * R;

/** 0 at the top, 1 at the bottom. Flat 0 on a page too short to scroll. */
export function useScrollProgress() {
  const [p, setP] = useState(0);

  useEffect(() => {
    let frame = 0;
    const read = () => {
      frame = 0;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      setP(max > 1 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0);
    };
    const onScroll = () => { if (!frame) frame = requestAnimationFrame(read); };

    read();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  return p;
}

export function toTop() {
  window.scrollTo({
    top: 0,
    behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
  });
}

/**
 * The ring and the arrow. `aria-hidden` throughout: the progress is decoration
 * on a control that already says what it does, and reading a percentage aloud
 * on every scroll would be noise.
 */
export function ScrollRing({ progress = 0, size = 26 }) {
  return (
    <span className="sring" aria-hidden="true">
      <svg className="sring__svg" width={size} height={size} viewBox="0 0 24 24">
        <circle className="sring__rail" cx="12" cy="12" r={R} fill="none" strokeWidth="1.6" />
        <circle
          className="sring__fill" cx="12" cy="12" r={R} fill="none" strokeWidth="1.6"
          strokeLinecap="round"
          strokeDasharray={C}
          strokeDashoffset={C * (1 - progress)}
        />
      </svg>
      <Icon name="top" size={Math.round(size * 0.52)} className="sring__arrow" />
    </span>
  );
}

/** The desktop one: bottom corner, and only once the page has been scrolled. */
export default function ScrollTopFab() {
  const t = useT();
  const p = useScrollProgress();
  const shown = p > 0.04;

  return (
    <button
      type="button"
      className={`stop${shown ? ' is-on' : ''}`}
      onClick={toTop}
      tabIndex={shown ? 0 : -1}
      aria-hidden={!shown}
      aria-label={t('Back to the top of the page')}
    >
      <ScrollRing progress={p} size={30} />
    </button>
  );
}
