import { ratingFor } from '../lib/sample-ratings';

const STAR = 'm12 2.6 2.86 5.8 6.4.93-4.63 4.51 1.09 6.37L12 17.2l-5.72 3.01 1.09-6.37L2.74 9.33l6.4-.93L12 2.6Z';

/**
 * Five orange stars, filled to the product's rating, with the review count.
 *
 * Each star is drawn twice -- an outline, and a filled copy clipped to how
 * much of that star the rating covers -- so 4.6 shows four full stars and a
 * star six-tenths filled. Renders nothing for a product with no rating.
 *
 * The ratings are placeholders for now: see lib/sample-ratings.js.
 * Server component.
 */
export default function StarRating({ slug, className = '' }) {
  const r = ratingFor(slug);
  if (!r) return null;
  const label = `Rated ${r.rating.toFixed(1)} out of 5 from ${r.count} reviews`;

  return (
    <span className={`stars ${className}`} role="img" aria-label={label} title={label}>
      <span className="stars__row" aria-hidden="true">
        {[0, 1, 2, 3, 4].map(i => {
          const fill = Math.max(0, Math.min(1, r.rating - i));
          return (
            <span className="stars__star" key={i}>
              <svg viewBox="0 0 24 24" className="stars__empty"><path d={STAR} /></svg>
              {fill > 0 && (
                <span className="stars__fill" style={{ width: `${fill * 100}%` }}>
                  <svg viewBox="0 0 24 24"><path d={STAR} /></svg>
                </span>
              )}
            </span>
          );
        })}
      </span>
      <span className="stars__count" aria-hidden="true">({r.count})</span>
    </span>
  );
}
