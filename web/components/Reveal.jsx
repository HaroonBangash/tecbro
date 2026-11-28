'use client';

import { useEffect, useRef } from 'react';

/**
 * Reveals content as it scrolls into view.
 *
 * Deliberately still IntersectionObserver + CSS rather than a motion library.
 * This wraps most sections on the site, and a JS animation per element would
 * mean hundreds of running animations for what two CSS properties do. The
 * heavier tools are reserved for motion CSS genuinely cannot express.
 *
 * Three things it gained in v9:
 *
 * - `stagger`: children arrive one after another instead of the whole block
 *   landing as one lump. A twelve-card grid fading in together is the single
 *   biggest reason the old page felt like a template.
 * - `direction`: reveals can come from the side or scale up, so neighbouring
 *   sections do not all repeat the same upward nudge.
 * - Reduced motion shows content immediately, with no transition at all.
 *
 * Children are untouched React nodes, so a server component passed in here
 * stays server-rendered. Only this wrapper is a client component.
 */
export default function Reveal({
  as: Tag = 'div',
  delay = 0,
  stagger = 0,
  direction = 'up',
  className = '',
  children,
  ...rest
}) {
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    /* already being watched by lib/reveal-script.js, which started it before
       React arrived (everything on the page as first loaded) */
    if (el.hasAttribute('data-rv-on')) return;

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced || typeof IntersectionObserver === 'undefined') {
      el.classList.add('is-in');
      return;
    }

    // Index the children once so CSS can offset each one's delay. Done here
    // rather than in render so it works whatever produced the children.
    if (stagger > 0) {
      const kids = el.children;
      for (let i = 0; i < kids.length; i++) kids[i].style.setProperty('--i', i);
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
  }, [delay, stagger]);

  /* the stagger and the delay are in the markup, so the early script
     (lib/reveal-script.js) can use them before React arrives */
  const style = stagger > 0 ? { ...rest.style, '--stagger': `${stagger}ms` } : rest.style;
  return (
    <Tag ref={ref} className={`reveal reveal--${direction} ${className}`} {...rest} style={style}
         data-stagger={stagger > 0 ? '' : undefined} data-delay={delay || undefined}>
      {children}
    </Tag>
  );
}
