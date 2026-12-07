'use client';

import { useEffect, useRef } from 'react';

/**
 * An article page's two moving parts (Journal redesign, Dec 2026): the thin
 * line across the top that fills as the article is read, and the "In this
 * guide" list marking the section on screen. Both are drawn by the server;
 * this only moves them.
 */
export default function ReadProgress({ target = '.jx-prose', toc = '.jx-toc' }) {
  const bar = useRef(null);
  useEffect(() => {
    const body = document.querySelector(target);
    if (!body) return undefined;
    const links = [...document.querySelectorAll(`${toc} a[href^="#"]`)];
    const heads = links.map(a => document.getElementById(a.getAttribute('href').slice(1))).filter(Boolean);
    let frame = 0;
    const update = () => {
      frame = 0;
      const r = body.getBoundingClientRect();
      const done = Math.min(1, Math.max(0, (innerHeight * 0.5 - r.top) / Math.max(1, r.height)));
      if (bar.current) bar.current.style.transform = `scaleX(${done})`;
      let on = -1;
      heads.forEach((h, i) => { if (h.getBoundingClientRect().top < innerHeight * 0.4) on = i; });
      links.forEach((a, i) => (i === on ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current')));
    };
    const queue = () => { if (!frame) frame = requestAnimationFrame(update); };
    update();
    addEventListener('scroll', queue, { passive: true });
    addEventListener('resize', queue);
    return () => { removeEventListener('scroll', queue); removeEventListener('resize', queue); cancelAnimationFrame(frame); };
  }, [target, toc]);
  return <div className="jx-progress" aria-hidden="true"><span ref={bar} /></div>;
}
