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
 * Phone (to 767px): pages of four, two by two -- or of two, one row
 *   (.arrivals--m2, the shop's choice).
 *   section height = (screen (100svh, address bar showing) - header - tail)
 *                    x TALLER (1.15: a little more than one screen)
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
 *   Always the same number of whole cards across, on every computer screen:
 *   five, or as many as the shop sets (admin › Product order › New Arrivals,
 *   Dec 2026; data-cards on the grid). It used to pick 3, 4 or 5 to suit the
 *   screen's shape, which meant two people saw two different rows. Only the
 *   photo height gives: as tall as fills the screen, the same as with four,
 *   kept between 0.5 and 0.9 wide per 1 tall -- the photos are fitted whole
 *   (contain), so a narrow frame shows the whole garment with room above and
 *   below, and on a short screen the film starts a little below the screen's
 *   foot rather than the photos going flat.
 *   Sets --arr-n (cards in view) and --arr-ratio (frame width / height).
 *
 * Re-measured when the width, the screen or the fonts change; it settles at
 * once (a second pass finds the same sizes and stops).
 */
const RMIN = 0.5, RMAX = 0.9;
/* cards in view on a computer: the admin's choice (Product order › New
   Arrivals, data-cards on the grid), five unless set */
const cardsOf = grid => { const n = Number(grid.dataset.cards); return n >= 3 && n <= 6 ? n : 5; };
/* phone: the section this much taller than the screen under the header, the
   extra going to the photos (the shop's request, 9 Dec 2026: 15%) */
const TALLER = 1.15;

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
          const target = (H - header - (above - gap)) * TALLER;
          /* rows of photos: two (pages of four) or one (pages of two: .arrivals--m2) */
          const rows = sec.classList.contains('arrivals--m2') ? 1 : 2;
          const rest = sec.getBoundingClientRect().height - rows * m.height;
          const img = Math.max(88, Math.min(m.width * 1.5, (target - rest) / rows));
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
        const gap = parseFloat(getComputedStyle(grid).columnGap) || 0;
        const CARDS = cardsOf(grid);
        const w = (grid.clientWidth - gap * (CARDS - 1)) / CARDS;
        h = Math.min(w / RMIN, Math.max(w / RMAX, h));
        set('--arr-n', String(CARDS));
        if (Math.abs(h - m.height) > 0.5) set('--arr-ratio', `${w.toFixed(1)} / ${h.toFixed(1)}`);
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
