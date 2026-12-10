'use client';

import { useEffect, useRef } from 'react';

/**
 * The numbers band over the customer reviews (Dec 2026, after the shop's
 * reference video): four big figures that count up from 0 as the band
 * scrolls into view, each with a small spaced label under it.
 *
 * The figures are typed in the admin as they should read ("1,000+", "4.9",
 * "15+") and taken apart here: whatever comes before the number, the number
 * (its decimals and whether it has thousands commas), and whatever comes
 * after it. The page is sent with the final figures in it, so search engines,
 * people without JavaScript and people who turn motion off read the real
 * numbers; the count only starts once the band is on the screen.
 *
 * The count follows the reference: quick at first, slowing into the last
 * figure (ease-out), about two seconds, the figures fading in as they go.
 */

const DURATION = 2000;
const ease = t => 1 - (1 - t) ** 4;

export function parseFigure(raw) {
  const s = String(raw ?? '').trim();
  const m = s.match(/^(\D*?)(\d[\d,]*(?:\.\d+)?)(.*)$/);
  if (!m) return null;
  const [, before, num, after] = m;
  const decimals = (num.split('.')[1] || '').length;
  return { before, after, value: Number(num.replace(/,/g, '')), decimals, commas: num.includes(',') };
}

function format(n, f) {
  const fixed = n.toFixed(f.decimals);
  if (!f.commas) return `${f.before}${fixed}${f.after}`;
  const [int, dec] = fixed.split('.');
  return `${f.before}${int.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}${dec ? `.${dec}` : ''}${f.after}`;
}

export default function StatsCounter({ items }) {
  const ref = useRef(null);

  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    const figures = [...root.querySelectorAll('[data-figure]')]
      .map(el => ({ el, f: parseFigure(el.dataset.figure), final: el.textContent }))
      .filter(x => x.f);
    if (!figures.length || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    let raf = 0;
    /* set to 0 only while it is off the screen, so nobody sees the jump */
    const box = root.getBoundingClientRect();
    if (box.top > window.innerHeight || box.bottom < 0) {
      figures.forEach(({ el, f }) => { el.textContent = format(0, f); });
      root.classList.add('stats--waiting');
    } else return;

    const run = () => {
      root.classList.remove('stats--waiting');
      root.classList.add('stats--counting');
      const start = performance.now();
      const step = now => {
        const p = Math.min(1, (now - start) / DURATION);
        const k = ease(p);
        figures.forEach(({ el, f }) => { el.textContent = format(f.value * k, f); });
        if (p < 1) raf = requestAnimationFrame(step);
        else figures.forEach(({ el, final }) => { el.textContent = final; });
      };
      raf = requestAnimationFrame(step);
    };

    const io = new IntersectionObserver(entries => {
      if (entries.some(e => e.isIntersecting)) { io.disconnect(); run(); }
    }, { threshold: 0.35 });
    io.observe(root);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
      figures.forEach(({ el, final }) => { el.textContent = final; });
    };
  }, []);

  return (
    <div className="stats" ref={ref} style={{ '--stats-n': items.length }}>
      {items.map((item, i) => (
        <div className="stats__item" key={i}>
          <p className="stats__figure" data-figure={item.figure}>{item.figure}</p>
          <p className="stats__label">{item.label}</p>
        </div>
      ))}
    </div>
  );
}
