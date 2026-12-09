'use client';

/**
 * One hero campaign.
 *
 * Everything that differs between campaigns is data: which images, where the
 * copy sits, how strong the scrim is, and whether the title is set as the
 * brand wordmark or as a campaign headline. There is no component per slide.
 *
 * Two renditions are declared through <picture>, so the browser picks the tall
 * mobile crop on a phone and the wide one on desktop without JavaScript and
 * without downloading both. Where a campaign has no mobile rendition the
 * desktop image is reused with `object-position` steering the crop.
 *
 * The models' layer (Nov 2026, after the shop's reference): a campaign may
 * carry `desktopCutout` / `mobileCutout`, the same picture with everything but
 * the people (and the gear they hold) made transparent, laid exactly over the
 * photograph. HeroSlider zooms only that layer -- with the mouse's height over
 * the banner, and with scrolling -- so the models come forward while the
 * scene stays put. It zooms from the models' own middle (`cutoutOrigin`,
 * `cutoutOriginMobile`, "x% y%"), so as it grows it covers their copy in the
 * photograph underneath instead of sliding off it. It sits under the scrim,
 * which darkens both layers alike, so the join cannot be seen. A campaign
 * without a cut-out (or whose models fill the frame) zooms its whole
 * photograph instead, gently, so every slide answers the mouse.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import Link from '../../lib/i18n/Link';
import Icon from '../Icon';
import { imageUrl } from '../../lib/format';

export default function HeroSlide({ slide, index = 0, priority = false, active = false, mounted = true }) {
  const {
    eyebrow, title, description, ctaText, ctaHref = '/shop',
    desktopImage, mobileImage, foreground,
    variant = 'campaign', textSide = 'left', textY = 'center', mobileTextY = 'bottom',
    overlay = 'left', theme = 'light',
    objectPosition, objectPositionMobile,
    desktopCutout, mobileCutout, cutoutOrigin, cutoutOriginMobile, desktopPlate, mobilePlate,
  } = slide || {};

  /* The models' layer needs its plate (the photograph with them painted out)
     underneath, or their own copy shows round them as they grow. The plate
     is only switched on once both it and the cut-out have arrived: until
     then the plain photograph shows, and the swap cannot be seen -- at rest
     plate + cut-out is the photograph. */
  const layered = !!(desktopCutout && desktopPlate);
  const cutRef = useRef(null);
  const plateRef = useRef(null);
  const [loaded, setLoaded] = useState(0);
  const check = useCallback(() => {
    const done = [cutRef.current, plateRef.current].filter(i => i?.complete && i.naturalWidth).length;
    setLoaded(done);
  }, []);
  useEffect(() => { if (mounted && layered) check(); }, [mounted, layered, check]);
  const ready = layered && loaded === 2;

  const classes = [
    'hslide',
    `hslide--${variant}`,
    `hslide--text-${textSide}`,
    `hslide--y-${textY}`,
    `hslide--my-${mobileTextY}`,
    `hslide--overlay-${overlay}`,
    `hslide--${theme}`,
    active ? 'is-active' : '',
    layered ? 'hslide--layered' : 'hslide--zoomall',
    ready ? 'is-layered' : '',
  ].filter(Boolean).join(' ');

  /* the part of the photo kept in view as the screen crops it ("x% y%"),
     on a phone its own (admin › Homepage banners) */
  const focus = {};
  if (objectPosition) focus['--op'] = objectPosition;
  if (objectPositionMobile) focus['--opm'] = objectPositionMobile;

  return (
    <div className={classes} style={objectPosition || objectPositionMobile ? focus : undefined}>
      <div className="hslide__media">
        {!mounted ? null : mobileImage ? (
          // A dedicated portrait crop on phones. Shrinking a 16:9 scene to a
          // tall frame either loses the subject or crops their head off, which
          // is why each campaign has its own crop rather than one image scaled.
          <picture>
            <source media="(max-width: 767px)" srcSet={imageUrl(mobileImage)} />
            <source srcSet={imageUrl(desktopImage)} />
            <img
              src={imageUrl(desktopImage)}
              alt=""
              fetchPriority={priority ? 'high' : 'low'}
              loading={priority ? 'eager' : 'lazy'}
              decoding={priority ? 'sync' : 'async'}
            />
          </picture>
        ) : (
          <Image
            src={imageUrl(desktopImage)}
            alt=""
            fill
            priority={priority}
            sizes="100vw"
          />
        )}
        {mounted && layered && (
          <>
            <div className="hslide__plate" aria-hidden="true">
              <picture>
                {mobileImage && mobilePlate && <source media="(max-width: 767px)" srcSet={imageUrl(mobilePlate)} />}
                <img ref={plateRef} src={imageUrl(desktopPlate)} alt="" decoding="async" onLoad={check}
                     loading={priority ? 'eager' : 'lazy'} />
              </picture>
            </div>
            <div className={`hslide__cut${mobileImage && !(mobileCutout && mobilePlate) ? ' hslide__cut--wide' : ''}`} aria-hidden="true"
                 style={{ '--cut-o': cutoutOrigin || '50% 100%', '--cut-om': cutoutOriginMobile || cutoutOrigin || '50% 100%' }}>
              <picture>
                {mobileImage && mobileCutout && <source media="(max-width: 767px)" srcSet={imageUrl(mobileCutout)} />}
                <img ref={cutRef} src={imageUrl(desktopCutout)} alt="" decoding="async" onLoad={check}
                     loading={priority ? 'eager' : 'lazy'} />
              </picture>
            </div>
          </>
        )}
        <span className="hslide__scrim" aria-hidden="true" />
      </div>

      <div className="wrap hslide__inner">
        <div className="hslide__copy">
          {eyebrow && <p className="hslide__eyebrow">{eyebrow}</p>}

          {title && (
            variant === 'wordmark'
              ? <p className="hslide__wordmark">{title}</p>
              : <h2 className="hslide__title">{title}</h2>
          )}

          {description && <p className="hslide__desc">{description}</p>}

          {ctaText && (
            <div className="hslide__cta">
              <Link href={ctaHref} className="btn btn--light nudge">
                {ctaText}<Icon name="arrow" size={16} />
              </Link>
            </div>
          )}
        </div>
      </div>

      {foreground && (
        <div className="hslide__foreground" aria-hidden="true">
          <Image
            src={imageUrl(foreground)}
            alt=""
            width={1920}
            height={730}
            priority={priority}
            sizes="100vw"
          />
        </div>
      )}
    </div>
  );
}
