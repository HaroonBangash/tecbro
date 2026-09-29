'use client';

import { useEffect, useRef } from 'react';

/**
 * Fades content in as it scrolls into view. Honours prefers-reduced-motion, and
 * if IntersectionObserver is missing the content is simply shown.
 */
export default function Reveal({ as: Tag = 'div', delay = 0, className = '', children, ...rest }) {
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced || typeof IntersectionObserver === 'undefined') {
      el.classList.add('is-in');
      return;
    }

    const io = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        el.style.transitionDelay = `${delay}ms`;
        el.classList.add('is-in');
        io.unobserve(el);
      }
    }, { rootMargin: '0px 0px -12% 0px', threshold: 0.08 });

    io.observe(el);
    return () => io.disconnect();
  }, [delay]);

  return <Tag ref={ref} className={`reveal ${className}`} {...rest}>{children}</Tag>;
}
