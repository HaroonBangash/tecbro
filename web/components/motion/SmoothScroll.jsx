'use client';

/**
 * Smooth scrolling, and the single place scroll position is published from.
 *
 * Lenis is easy to get wrong, so this is deliberately conservative:
 *
 * - **Off entirely for reduced motion.** Hijacking scroll is exactly what that
 *   setting is asking you not to do.
 * - **Off for touch.** Phones already have excellent native scroll physics with
 *   momentum the OS tunes; overriding them makes a site feel worse, not better.
 *   Lenis only takes over the mouse wheel.
 * - **Driving ScrollTrigger.** GSAP reads `window.scrollY`, which Lenis no
 *   longer updates in step with the wheel. Without this line every pinned or
 *   parallaxed section lags behind the content by a frame or more.
 * - **Registered with the scroll lock**, so a modal can stop it.
 *
 * It also adds `is-scrolled` to <html> past the top, for the header -- only
 * when that changes. (It used to write the scroll position into a CSS
 * variable on <html> every frame; nothing read it, and a variable on the root
 * makes the browser re-check every element's style on every frame, which on
 * an ordinary phone or laptop made scrolling stutter.)
 */
import { useEffect } from 'react';
import { registerLenis } from '../../lib/scroll-lock';

export default function SmoothScroll() {
  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const coarse = window.matchMedia('(pointer: coarse)').matches;

    let lenis, raf, cleanupGsap = () => {};
    let cancelled = false;

    (async () => {
      const root = document.documentElement;

      // The header state is wanted whether or not Lenis runs, so it is wired
      // from whichever scroll source ends up being active.
      let scrolled = null;
      const onScroll = y => {
        const now = y > 40;
        if (now === scrolled) return;
        scrolled = now;
        root.classList.toggle('is-scrolled', now);
      };

      if (reduced || coarse) {
        const native = () => onScroll(window.scrollY);
        native();
        window.addEventListener('scroll', native, { passive: true });
        cleanupGsap = () => window.removeEventListener('scroll', native);
        return;
      }

      const { default: Lenis } = await import('lenis');
      if (cancelled) return;

      lenis = new Lenis({
        duration: 1.05,            // long enough to feel eased, short enough to obey
        smoothWheel: true,
        syncTouch: false,          // leave native touch scrolling alone
        wheelMultiplier: 1,
        easing: t => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      });
      registerLenis(lenis);

      lenis.on('scroll', ({ scroll }) => onScroll(scroll));

      const loop = time => { lenis.raf(time); raf = requestAnimationFrame(loop); };
      raf = requestAnimationFrame(loop);

      // Keep GSAP's idea of scroll position in step with Lenis's.
      try {
        const { default: gsap } = await import('gsap');
        const { ScrollTrigger } = await import('gsap/ScrollTrigger');
        if (cancelled) return;
        gsap.registerPlugin(ScrollTrigger);
        const update = () => ScrollTrigger.update();
        lenis.on('scroll', update);
        ScrollTrigger.refresh();
        cleanupGsap = () => lenis?.off('scroll', update);
      } catch {
        // GSAP missing is not fatal -- smooth scrolling still works.
      }
    })();

    return () => {
      cancelled = true;
      cleanupGsap();
      if (raf) cancelAnimationFrame(raf);
      registerLenis(null);
      lenis?.destroy();
    };
  }, []);

  return null;
}
