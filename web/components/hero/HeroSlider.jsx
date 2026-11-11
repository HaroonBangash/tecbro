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
   */
  const [seen, setSeen] = useState(() => new Set([0, 1]));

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
  const prev = useCallback(() => swiperRef.current?.slidePrev(), []);
  const next = useCallback(() => swiperRef.current?.slideNext(), []);

  if (!slides.length) return null;

  return (
    <section className="hero-slider" data-header-theme="dark" aria-roledescription={t('carousel')} aria-label={t('Tecbro campaigns')}>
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
