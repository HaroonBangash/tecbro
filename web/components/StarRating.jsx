'use client';

import { ratingFor } from '../lib/sample-ratings';
import { useT } from '../lib/i18n/client';

/**
 * Five orange stars, filled to the product's rating, with the review count.
 *
 * One element for the five stars (Nov 2026): the row is painted orange up to
 * the rating and pale after it, through a mask of five stars (.stars__row in
 * components.css), so 4.6 still shows four full stars and a star six-tenths
 * filled. It was two SVGs a star -- some 30 elements a card, most of the
 * homepage's DOM, which the speed audits flagged.
 *
 * The ratings are placeholders for now: see lib/sample-ratings.js.
 * A client component: product cards (client) render it.
 */
export default function StarRating({ slug, className = '' }) {
  const t = useT();
  const r = ratingFor(slug);
  if (!r) return null;
  const label = t('Rated {rating} out of 5 from {count} reviews', { rating: r.rating.toFixed(1), count: r.count });
  const whole = Math.min(5, Math.floor(r.rating));

  return (
    <span className={`stars ${className}`} role="img" aria-label={label} title={label}>
      <span className="stars__row" aria-hidden="true"
            style={{ '--whole': whole, '--part': Math.max(0, r.rating - whole).toFixed(2) }} />
      <span className="stars__count" aria-hidden="true">({r.count})</span>
    </span>
  );
}
