import Icon from './Icon';
import Reveal from './Reveal';
import AutoScroll from './AutoScroll';

/**
 * Customer reviews, as a continuously drifting strip.
 *
 * The card treatment follows the reference: a white card on a tinted band,
 * stars, the quote, then the reviewer and the product they bought. What is
 * different is that it moves on its own rather than waiting for an arrow.
 *
 * All the strip mechanics -- the seamless loop, padding a short list out to
 * wider than the viewport, the pause control, reduced motion -- are AutoScroll's
 * job. This file is only the cards.
 *
 * Stays a server component; AutoScroll is the only part that hydrates.
 */

function Stars({ value = 5, size = 15 }) {
  const n = Math.max(0, Math.min(5, Math.round(value)));
  return (
    <span className="stars" role="img" aria-label={`${n} out of 5 stars`}>
      {Array.from({ length: 5 }, (_, i) => (
        <Icon
          key={i}
          name="star"
          size={size}
          filled
          className={i < n ? 'stars__on' : 'stars__off'}
        />
      ))}
    </span>
  );
}

export default function ReviewMarquee({ block = {} }) {
  const items = (block.items || []).filter(r => r && r.quote);
  if (items.length < 2) return null;

  const heading = block.heading || 'Customer reviews';

  return (
    <section className="section section--tight section--tint reviews" aria-label={heading}>
      <div className="wrap">
        <Reveal className="reviews__head" direction="none">
          <h2 className="h-mid reviews__heading">{heading}</h2>
          {(block.rating || block.totalLabel) && (
            <div className="reviews__score">
              <Stars value={block.rating || 5} size={19} />
              {block.totalLabel && <p className="reviews__count">{block.totalLabel}</p>}
            </div>
          )}
        </Reveal>
      </div>

      {/* full-bleed: cards running off both edges is what says there are more */}
      <AutoScroll
        label="reviews"
        className="ascroll--reviews"
        direction={block.direction === 'left' ? 'left' : 'right'}
        secondsPerCard={block.secondsPerCard || 5}
      >
        {items.map((review, i) => (
          <div className="rcard" key={i}>
            <Stars value={review.stars ?? 5} />
            <p className="rcard__quote">{review.quote}</p>
            <div className="rcard__meta">
              <p className="rcard__name">{review.name}</p>
              {review.product && <p className="rcard__product">{review.product}</p>}
            </div>
          </div>
        ))}
      </AutoScroll>
    </section>
  );
}
