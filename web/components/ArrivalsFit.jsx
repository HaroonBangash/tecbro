'use client';

import { useEffect, useRef } from 'react';

/**
 * New Arrivals filling its screen, the room going to the photos.
 *
 * The shop wanted New Arrivals (heading, cards, arrows) to take the whole
 * screen under the header, with bigger photos, and nothing of the film under
 * it in view until the page moves on. The photo height is the one thing that
 * can give, and what it must be depends on how tall the card text runs -- so
 * it is measured, not guessed.
 *
 * Phone (to 767px): pages of four, two by two.
 *   section height = screen (100svh, address bar showing) - header - tail
 *   tail           = what is left under the section: the arrows sit where the
 *                    chat button sits (just above the floating menu), and the
 *                    usual 52px of white runs from them to the film, so the
 *                    film's top edge is under the menu.
 *   photo height   = (section height - everything that is not a photo) / 2,
 *                    no taller than 1.5 x the photo's width (a full-height
 *                    2:3 studio shot; the photos are fitted whole, so a
 *                    taller box costs nothing) and no shorter than 88px.
 *   Sets --arr-img on the grid; the CSS formula is the first guess.
 *
 * Desktop (1025px up): one row.
 *   section + the white under it = screen - header, so the film's top edge is
 *   the screen's bottom edge: the photo height is whatever that leaves.
 *   The photos fill their frames (cover), so a frame narrower than the photo's
 *   own 4:5 trims its sides. The fronts hold the garment in the middle 80% of
 *   their width, so a frame is kept between 0.66 and 0.9 wide per 1 tall
 *   (0.66 / 0.8 = 82.5% of the width shown); the number of whole cards in
 *   view -- 3, 4 or 5 -- is the one that brings it closest to the usual 3:4.
 *   Sets --arr-n (cards in view) and --arr-ratio (frame width / height).
 *
 * Re-measured when the width, the screen or the fonts change; it settles at
 * once (a second pass finds the same sizes and stops).
 */
const RATIO = 0.75, RMIN = 0.66, RMAX = 0.9;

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
    const desk = window.matchMedia('(min-width: 1025px)');
    const clear = () => ['--arr-img', '--arr-n', '--arr-ratio'].forEach(p => grid.style.removeProperty(p));
    const set = (p, v) => { if (grid.style.getPropertyValue(p) !== v) grid.style.setProperty(p, v); };
    let flips = 0, screen = '';   // card-count changes on this screen size, so it can never seesaw

    let raf = 0;
    const fit = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const media = grid.querySelector('.pcard__media');
        if (!media) return;
        const header = document.querySelector('.masthead')?.offsetHeight || 64;
        const H = svh.getBoundingClientRect().height;
        const m = media.getBoundingClientRect();

        if (phone.matches) {
          grid.style.removeProperty('--arr-n'); grid.style.removeProperty('--arr-ratio');
          const pill = sec.querySelector('.rail__pill');
          const chat = document.querySelector('.chat__launch');
          const above = chat ? parseFloat(getComputedStyle(chat).bottom) : 82;     // arrows' place over the screen's foot
          const gap = pill ? parseFloat(getComputedStyle(pill).bottom) : 52;       // arrows to the film
          const target = H - header - (above - gap);
          const rest = sec.getBoundingClientRect().height - 2 * m.height;
          const img = Math.max(88, Math.min(m.width * 1.5, (target - rest) / 2));
          if (Math.abs(img - m.height) > 0.5) grid.style.setProperty('--arr-img', `${img.toFixed(1)}px`);
          return;
        }
        if (!desk.matches) { clear(); return; }

        grid.style.removeProperty('--arr-img');
        /* desktop: the next section's content starts at the screen's foot */
        const next = sec.nextElementSibling;
        if (!next) { clear(); return; }
        const nextTop = next.getBoundingClientRect().top + parseFloat(getComputedStyle(next).paddingTop);
        const rest = nextTop - sec.getBoundingClientRect().top - m.height;        // all of it that is not the photo
        let h = H - header - rest;
        const cs = getComputedStyle(grid);
        const gap = parseFloat(cs.columnGap) || 0, wide = grid.clientWidth;
        const width = n => (wide - gap * (n - 1)) / n;
        let best = 0, miss = Infinity;
        for (const n of [3, 4, 5]) {
          const r = width(n) / h;
          const d = r < RMIN ? RMIN - r + 1 : r > RMAX ? r - RMAX + 1 : Math.abs(r - RATIO);   // out of range: last resort
          if (d < miss) { miss = d; best = n; }
        }
        const w = width(best);
        h = Math.min(w / RMIN, Math.max(w / RMAX, h));
        const key = `${innerWidth}x${Math.round(H)}`;
        if (key !== screen) { screen = key; flips = 0; }
        const was = grid.style.getPropertyValue('--arr-n');
        if (was && was !== String(best)) { if (flips >= 2) return; flips++; }
        set('--arr-n', String(best));
        if (Math.abs(h - m.height) > 0.5 || was !== String(best)) set('--arr-ratio', `${w.toFixed(1)} / ${h.toFixed(1)}`);
      });
    };

    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(sec);
    ro.observe(svh);
    phone.addEventListener?.('change', fit);
    desk.addEventListener?.('change', fit);
    document.fonts?.ready.then(fit);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      phone.removeEventListener?.('change', fit);
      desk.removeEventListener?.('change', fit);
      svh.remove();
      clear();
    };
  }, []);

  return <span ref={ref} hidden />;
}
