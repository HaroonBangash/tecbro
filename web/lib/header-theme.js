'use client';

/**
 * What is passing under the header right now.
 *
 * The header is translucent, so what is behind it decides whether its text can
 * be read. This watches a one-pixel line immediately below the header and
 * reports whether the band crossing that line is dark or light.
 *
 * Every top-level band in <main> is observed, not only the dark ones. If only
 * dark sections were marked, scrolling off the last of them would leave the
 * header stuck in its dark state with nothing to switch it back -- the
 * observer would simply stop firing. Unmarked bands report "light", which is
 * the site's default, so the header always has an answer.
 *
 * The line is built from the header's measured height rather than a constant,
 * because the header shrinks from 76px to 64px once you scroll.
 */
import { useEffect, useState } from 'react';

const DETECT = 'main > *, body > footer';

export function useHeaderTheme(key) {
  const [theme, setTheme] = useState('light');

  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return;

    let observer = null;
    let raf = 0;

    const build = () => {
      observer?.disconnect();

      const header = document.querySelector('.masthead');
      const h = Math.round(header?.getBoundingClientRect().height || 76);
      // a 1px band just under the header; everything else is cropped away
      const bottom = Math.max(0, window.innerHeight - h - 1);

      observer = new IntersectionObserver(entries => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          setTheme(entry.target.dataset.headerTheme === 'dark' ? 'dark' : 'light');
        }
      }, { rootMargin: `-${h}px 0px -${bottom}px 0px`, threshold: 0 });

      for (const el of document.querySelectorAll(DETECT)) observer.observe(el);
    };

    /* The header's own height changes as it shrinks, which moves the line, so
       the observer is rebuilt -- debounced, because it changes once per scroll
       threshold rather than per frame. */
    const schedule = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(build);
    };

    /* not built straight away: measuring the header while React was still
       starting forced a restyle of the whole page inside that one long task
       (speed). The ResizeObserver below reports once as soon as it observes,
       which builds it a frame later. */
    if (typeof ResizeObserver === 'undefined') schedule();
    window.addEventListener('resize', schedule);

    const header = document.querySelector('.masthead');
    const ro = header && typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver(schedule) : null;
    ro?.observe(header);

    return () => {
      cancelAnimationFrame(raf);
      observer?.disconnect();
      ro?.disconnect();
      window.removeEventListener('resize', schedule);
    };
  }, [key]);

  return theme;
}
