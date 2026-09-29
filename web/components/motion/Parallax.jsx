'use client';

/**
 * Scroll-linked parallax, via GSAP ScrollTrigger.
 *
 * This is the one thing CSS genuinely cannot do well: tie an element's
 * transform to scroll *position* rather than to a threshold being crossed.
 * Everything that only needs "animate once when it appears" stays on the
 * cheaper IntersectionObserver path in Reveal.
 *
 * `speed` is how far the element drifts against the scroll, as a fraction of
 * its own height. 0.15 is a background settling slightly behind its section;
 * anything past ~0.3 starts to look like the layout is broken.
 *
 * The element must have room to move -- give the wrapper `overflow: hidden`
 * and the child some extra height, or parallax just reveals the gap it left.
 */
import { useEffect, useRef } from 'react';

export default function Parallax({
  speed = 0.15,
  axis = 'y',
  className = '',
  children,
  as: Tag = 'div',
  ...rest
}) {
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    let ctx, cancelled = false;

    (async () => {
      const { default: gsap } = await import('gsap');
      const { ScrollTrigger } = await import('gsap/ScrollTrigger');
      if (cancelled) return;
      gsap.registerPlugin(ScrollTrigger);

      // gsap.context scopes the tween so revert() cleans up this instance only
      ctx = gsap.context(() => {
        const distance = (axis === 'y' ? el.offsetHeight : el.offsetWidth) * speed;
        gsap.fromTo(el,
          { [axis]: -distance / 2 },
          {
            [axis]: distance / 2,
            ease: 'none',
            scrollTrigger: {
              trigger: el.parentElement || el,
              start: 'top bottom',
              end: 'bottom top',
              scrub: true,        // tie progress to scroll, not to a clock
              invalidateOnRefresh: true,
            },
          });
      }, el);
    })();

    return () => { cancelled = true; ctx?.revert(); };
  }, [speed, axis]);

  return <Tag ref={ref} className={className} {...rest}>{children}</Tag>;
}
