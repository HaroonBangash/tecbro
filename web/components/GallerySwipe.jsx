'use client';

/**
 * Swipeable product gallery, for touch only.
 *
 * On a phone the gallery was tap-a-thumbnail only, and swiping the main image
 * is the gesture everyone reaches for first. Swiper is used here rather than
 * hand-rolled because touch physics -- momentum, rubber-banding at the ends,
 * cancelling a swipe mid-flight -- is genuinely hard to get right and very
 * obvious when it is wrong.
 *
 * It is deliberately NOT used on desktop. There the gallery already has hover
 * zoom, which needs the pointer, and a swiper would swallow the drag. So the
 * desktop path stays exactly as it was and this loads only on coarse pointers,
 * which also keeps Swiper out of the desktop bundle.
 *
 * Every slide is the same 4:5 frame (Nov 2026): the photos come in three
 * shapes (4:5, square, 2:3) and the tallest used to set the height, leaving
 * white under the others. A photo on white is shown whole -- its white runs
 * into the card's -- and any other (a close-up, a studio shot on grey) fills
 * the frame, a little trimmed off its sides. `bgs` is each photo's background
 * colour, from the server (photo-fit.js).
 */
import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { imageUrl } from '../lib/format';

/* white enough that a photo on it disappears into the white card */
const onWhite = bg => !bg || (bg.length === 7 && [1, 3, 5].every(i => parseInt(bg.slice(i, i + 2), 16) >= 236));

export default function GallerySwipe({ images, bgs = [], alt, active, onChange, onOpen }) {
  const hostRef = useRef(null);
  const swiperRef = useRef(null);
  const [touch, setTouch] = useState(false);

  useEffect(() => {
    setTouch(window.matchMedia('(pointer: coarse)').matches);
  }, []);

  useEffect(() => {
    if (!touch || !hostRef.current || images.length < 2) return;
    let cancelled = false;

    (async () => {
      const { default: Swiper } = await import('swiper');
      await import('swiper/css');
      if (cancelled || !hostRef.current) return;

      swiperRef.current = new Swiper(hostRef.current, {
        slidesPerView: 1,
        spaceBetween: 0,
        initialSlide: active,
        resistanceRatio: 0.7,
        speed: 380,
        on: {
          slideChange: s => onChange?.(s.activeIndex),
        },
      });
    })();

    return () => { cancelled = true; swiperRef.current?.destroy(true, true); swiperRef.current = null; };
  }, [touch, images.length]);

  // keep the swiper in step when a thumbnail is tapped instead
  useEffect(() => {
    const s = swiperRef.current;
    if (s && s.activeIndex !== active) s.slideTo(active);
  }, [active]);

  if (!touch) return null;

  return (
    <div className="swiper gallery__swipe" ref={hostRef}>
      <div className="swiper-wrapper">
        {images.map((img, i) => (
          /* a tap opens the photo full screen; Swiper swallows the click
             that ends a swipe, so a swipe never opens it */
          <div className={`swiper-slide${onWhite(bgs[i]) ? '' : ' is-fill'}`} key={img} onClick={() => onOpen?.(i)}>
            <Image
              src={imageUrl(img)}
              alt={i === 0 ? alt : ''}
              width={1200}
              height={1200}
              sizes="100vw"
              quality={90}
              priority={i === 0}
            />
          </div>
        ))}
      </div>
    </div>
  );
}
