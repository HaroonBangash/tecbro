'use client';

/**
 * The homepage hero campaign slider.
 *
 * Swiper drives it. The reasons it is worth a dependency here and not in the
 * product rails: looping without a seam, autoplay that pauses correctly on
 * interaction, and touch physics that behave when a swipe is started and
 * abandoned. Those are all things that look cheap the moment they are slightly
 * wrong, and all of them are fiddly to hand-roll.
 *
 * What is deliberately NOT Swiper's:
 *
 * - the controls, which are drawn to the site's own design language rather
 *   than Swiper's defaults
 * - the text entrance, which is CSS keyed off the active slide, so the copy
 *   animates independently of the image rather than sliding with it
 *
 * Reduced motion turns off autoplay and the crossfade entirely: slides change
 * instantly and only on request. Rotating a banner at someone who has asked
 * for less motion is exactly what that setting is about.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import HeroSlide from './HeroSlide';
import HeroControls from './HeroControls';
import { useT } from '../../lib/i18n/client';

export default function HeroSlider({ slides = [], autoplayMs = 6500 }) {
  const t = useT();
  const hostRef = useRef(null);
  const swiperRef = useRef(null);
  const [index, setIndex] = useState(0);
  const [ready, setReady] = useState(false);
  const [paused, setPaused] = useState(false);
  const [reduced, setReduced] = useState(false);

  /**
   * Which campaigns have had their artwork mounted.
   *
   * `loading="lazy"` does nothing here: the crossfade stacks every slide in
   * the viewport, so the browser considers them all visible and fetches the
   * lot on first paint -- roughly 0.8MB of artwork nobody has asked to see.
   * Mounting the image only once a campaign is reached, plus the one after it
   * so the next transition is never blank, keeps the first paint to one image.
   * The second campaign waits until the page has loaded (at most 4s; it is
   * not shown before 6.5s), so it does not share the connection with the
   * first one and the sections under it on a first visit.
   */
  const [seen, setSeen] = useState(() => new Set([0]));

  useEffect(() => {
    const second = () => setSeen(prev => (prev.has(1) ? prev : new Set([...prev, 1])));
    if (document.readyState === 'complete') { second(); return; }
    window.addEventListener('load', second, { once: true });
    const timer = setTimeout(second, 4000);
    return () => { window.removeEventListener('load', second); clearTimeout(timer); };
  }, []);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduced(mq.matches);
    const onChange = e => setReduced(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    if (!hostRef.current || slides.length < 2) { setReady(true); return; }
    let cancelled = false;

    (async () => {
      const [{ default: Swiper }, { Autoplay, EffectFade, A11y, Keyboard }] = await Promise.all([
        import('swiper'),
        import('swiper/modules'),
      ]);
      await import('swiper/css');
      await import('swiper/css/effect-fade');
      if (cancelled || !hostRef.current) return;

      swiperRef.current = new Swiper(hostRef.current, {
        modules: [Autoplay, EffectFade, A11y, Keyboard],
        // Crossfade rather than a horizontal push: the campaigns are separate
        // stories, not a strip, and a fade lets the copy animate on its own.
        effect: reduced ? undefined : 'fade',
        fadeEffect: { crossFade: true },
        speed: reduced ? 0 : 750,
        loop: slides.length > 2,
        autoplay: reduced ? false : {
          delay: autoplayMs,
          disableOnInteraction: false,
          pauseOnMouseEnter: true,
        },
        keyboard: { enabled: true, onlyInViewport: true },
        a11y: {
          enabled: true,
          prevSlideMessage: t('Previous campaign'),
          nextSlideMessage: t('Next campaign'),
          firstSlideMessage: t('This is the first campaign'),
          lastSlideMessage: t('This is the last campaign'),
        },
        on: {
          slideChange: s => {
            setIndex(s.realIndex);
            setSeen(prev => {
              const next = new Set(prev);
              next.add(s.realIndex);
              next.add((s.realIndex + 1) % slides.length);   // pre-mount the next
              return next;
            });
          },
          autoplayPause: () => setPaused(true),
          autoplayResume: () => setPaused(false),
        },
      });
      setReady(true);
    })();

    return () => { cancelled = true; swiperRef.current?.destroy(true, true); swiperRef.current = null; };
  }, [slides.length, autoplayMs, reduced, t]);

  const goTo = useCallback(i => {
    const s = swiperRef.current;
    if (!s) return;
    if (s.params.loop) s.slideToLoop(i); else s.slideTo(i);
  }, []);
  /* The models' zoom (HeroSlide, "the models' layer"): --hz on the section,
     from the mouse's height over the banner (top: as photographed, bottom:
     closest) and from how far the banner has been scrolled up. Written
     straight to the style, a frame at a time, rather than through React --
     it changes on every mouse move. None with reduced motion. */
  const sectionRef = useRef(null);
  const zoom = useRef({ mouse: 0, scroll: 0, raf: 0 });
  const paint = useCallback(() => {
    const z = zoom.current;
    z.raf = 0;
    const el = sectionRef.current;
    if (el) el.style.setProperty('--hz', (1 + Math.min(0.1, 0.07 * z.mouse + 0.06 * z.scroll)).toFixed(4));
  }, []);
  const queue = useCallback(() => { if (!zoom.current.raf) zoom.current.raf = requestAnimationFrame(paint); }, [paint]);
  const onMove = useCallback(e => {
    if (reduced || e.pointerType !== 'mouse') return;
    const r = sectionRef.current.getBoundingClientRect();
    zoom.current.mouse = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height));
    queue();
  }, [reduced, queue]);
  const onLeave = useCallback(() => { zoom.current.mouse = 0; queue(); }, [queue]);
  useEffect(() => {
    if (reduced) { sectionRef.current?.style.removeProperty('--hz'); return undefined; }
    const onScroll = () => {
      const r = sectionRef.current?.getBoundingClientRect();
      if (!r) return;
      zoom.current.scroll = Math.min(1, Math.max(0, -r.top / Math.max(1, r.height * 0.8)));
      queue();
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => { window.removeEventListener('scroll', onScroll); cancelAnimationFrame(zoom.current.raf); zoom.current.raf = 0; };
  }, [reduced, queue]);

  const prev = useCallback(() => swiperRef.current?.slidePrev(), []);
  const next = useCallback(() => swiperRef.current?.slideNext(), []);

  if (!slides.length) return null;

  return (
    <section className="hero-slider" ref={sectionRef} onPointerMove={onMove} onPointerLeave={onLeave}
             data-header-theme="dark" aria-roledescription={t('carousel')} aria-label={t('Tecbro campaigns')}>
      <div className="swiper hero-slider__swiper" ref={hostRef}>
        <div className="swiper-wrapper">
          {slides.map((slide, i) => (
            <div
              className="swiper-slide hero-slider__slide"
              key={slide.id || i}
              role="group"
              aria-roledescription={t('slide')}
              aria-label={t('{n} of {total}: {title}', { n: i + 1, total: slides.length, title: slide.title || '' })}
            >
              <HeroSlide
                slide={slide}
                index={i}
                // The first campaign is the LCP element on the homepage, so it
                // loads eagerly; the rest must not compete with it.
                priority={i === 0}
                active={ready ? i === index : i === 0}
                mounted={seen.has(i)}
              />
            </div>
          ))}
        </div>
      </div>

      {slides.length > 1 && (
        <HeroControls
          slides={slides}
          index={index}
          onSelect={goTo}
          onPrev={prev}
          onNext={next}
          autoplayMs={autoplayMs}
          running={!reduced && !paused && ready}
        />
      )}
    </section>
  );
}
