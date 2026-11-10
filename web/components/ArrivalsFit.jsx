'use client';

import { useEffect, useRef } from 'react';

/**
 * Phone: New Arrivals filling its screen, the room going to the photos.
 *
 * The shop wanted New Arrivals (heading, four cards, arrows) to take the whole
 * screen under the header, with bigger photos, and the film after it. The
 * photo height is the one thing that can give, and what it must be depends on
 * how tall the card text runs (two or three lines of name) -- so it is
 * measured, not guessed:
 *
 *   section height = screen (100svh, address bar showing) - header - tail
 *   tail           = what is left under the section: the arrows sit where the
 *                    chat button sits (just above the floating menu), and the
 *                    usual 52px of white runs from them to the film, so the
 *                    film's top edge is under the menu.
 *   photo height   = (section height - everything that is not a photo) / 2,
 *                    no taller than the card's own 4:5 (photo width x 1.25)
 *                    and no shorter than 88px.
 *
 * It sets --arr-img on the grid; the CSS formula is the first guess before this
 * runs. Re-measured when the width, the screen or the fonts change; it settles
 * at once (a second pass finds the same height and stops).
 */
export default function ArrivalsFit() {
  const ref = useRef(null);

  useEffect(() => {
    const sec = ref.current?.closest('.arrivals');
    const grid = sec?.querySelector('.arrivals__grid');
    if (!sec || !grid) return;

    const svh = document.createElement('div');
    svh.style.cssText = 'position:fixed;top:0;left:0;width:0;height:100svh;visibility:hidden;pointer-events:none';
    document.body.appendChild(svh);
    const phone = window.matchMedia('(max-width: 767px)');

    let raf = 0;
    const fit = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        if (!phone.matches) { grid.style.removeProperty('--arr-img'); return; }
        const media = grid.querySelector('.pcard__media');
        const pill = sec.querySelector('.rail__pill');
        if (!media) return;
        const header = document.querySelector('.masthead')?.offsetHeight || 64;
        const chat = document.querySelector('.chat__launch');
        const above = chat ? parseFloat(getComputedStyle(chat).bottom) : 82;     // arrows' place over the screen's foot
        const gap = pill ? parseFloat(getComputedStyle(pill).bottom) : 52;       // arrows to the film
        const target = svh.getBoundingClientRect().height - header - (above - gap);
        const m = media.getBoundingClientRect();
        const rest = sec.getBoundingClientRect().height - 2 * m.height;
        const img = Math.max(88, Math.min(m.width * 1.25, (target - rest) / 2));
        if (Math.abs(img - m.height) > 0.5) grid.style.setProperty('--arr-img', `${img.toFixed(1)}px`);
      });
    };

    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(sec);
    ro.observe(svh);
    phone.addEventListener?.('change', fit);
    document.fonts?.ready.then(fit);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      phone.removeEventListener?.('change', fit);
      svh.remove();
      grid.style.removeProperty('--arr-img');
    };
  }, []);

  return <span ref={ref} hidden />;
}
