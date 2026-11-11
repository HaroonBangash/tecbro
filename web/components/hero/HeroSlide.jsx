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
 */
import Image from 'next/image';
import Link from '../../lib/i18n/Link';
import Icon from '../Icon';
import { imageUrl } from '../../lib/format';

export default function HeroSlide({ slide, index = 0, priority = false, active = false, mounted = true }) {
  const {
    eyebrow, title, description, ctaText, ctaHref = '/shop',
    desktopImage, mobileImage, foreground,
    variant = 'campaign', textSide = 'left', textY = 'center',
    overlay = 'left', theme = 'light',
    objectPosition,
  } = slide || {};

  const classes = [
    'hslide',
    `hslide--${variant}`,
    `hslide--text-${textSide}`,
    `hslide--y-${textY}`,
    `hslide--overlay-${overlay}`,
    `hslide--${theme}`,
    active ? 'is-active' : '',
  ].filter(Boolean).join(' ');

  return (
    <div className={classes}>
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
              style={objectPosition ? { objectPosition } : undefined}
            />
          </picture>
        ) : (
          <Image
            src={imageUrl(desktopImage)}
            alt=""
            fill
            priority={priority}
            sizes="100vw"
            style={objectPosition ? { objectPosition } : undefined}
          />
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
