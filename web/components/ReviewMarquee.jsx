'use client';

import { useState } from 'react';
import Icon from './Icon';
import Reveal from './Reveal';

/**
 * Customer reviews, as a continuously drifting strip.
 *
 * The card treatment follows the reference: a white card on a tinted band,
 * stars, the quote, then the reviewer and the product they bought. What is
 * different is that it moves on its own rather than waiting for an arrow.
 *
 * Three things that a self-scrolling strip has to get right:
 *
 * - It must loop seamlessly. The list is rendered as two identical halves and
 *   the track slides by exactly one half, so the moment it resets is invisible.
 * - It must fill the row. A handful of reviews is narrower than the viewport,
 *   which would leave a gap running across the screen, so the half is padded
 *   out with repeats until it is comfortably wider than any viewport.
 * - It must be stoppable. Motion that starts on its own and runs for more than
 *   five seconds needs a way to pause it (WCAG 2.2.2), and pausing on hover
 *   alone does nothing for anyone navigating by keyboard. Hence the real
 *   button, plus pause on hover and on focus-within, plus no motion at all
 *   under prefers-reduced-motion -- where the strip becomes an ordinary
 *   scrollable row so every card is still reachable.
 *
 * Speed is stated per card rather than as a fixed duration, so adding the rest
 * of the reviews makes the strip longer instead of making it faster.
 *
 * Both halves are hidden from assistive technology and the reviews are given
 * once, plainly, in a visually hidden list -- otherwise a screen reader reads
 * every review as many times as it happens to be repeated on the track.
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

function ReviewCard({ review }) {
  return (
    <li className="rcard">
      <Stars value={review.stars ?? 5} />
      <p className="rcard__quote">{review.quote}</p>
      <div className="rcard__meta">
        <p className="rcard__name">{review.name}</p>
        {review.product && <p className="rcard__product">{review.product}</p>}
      </div>
    </li>
  );
}

export default function ReviewMarquee({ block = {} }) {
  const items = (block.items || []).filter(r => r && r.quote);
  const [paused, setPaused] = useState(false);

  // one card cannot loop convincingly, and no cards is not a section
  if (items.length < 2) return null;

  /* Pad the half out to at least this many cards. A 1660px container fits
     roughly five 320px cards, so eight leaves the track comfortably wider than
     the viewport at every width the site supports. */
  const MIN_CARDS = 8;
  const copies = Math.max(1, Math.ceil(MIN_CARDS / items.length));
  const half = Array.from({ length: copies }, () => items).flat();
  const seconds = half.length * (block.secondsPerCard || 5);

  /* 'right' sends the cards left-to-right across the screen; 'left' is the
     conventional direction, and is one word away. */
  const dir = block.direction === 'left' ? 'left' : 'right';

  const heading = block.heading || 'Customer reviews';

  const run = key => (
    <ul className="reviews__run" aria-hidden="true" key={key}>
      {half.map((review, i) => <ReviewCard key={`${key}-${i}`} review={review} />)}
    </ul>
  );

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

      {/* full-bleed: cards running off both edges is what says "there are more" */}
      <div className={`reviews__viewport${paused ? ' is-paused' : ''}`}>
        <div
          className="reviews__track"
          data-dir={dir}
          style={{ '--review-duration': `${seconds}s` }}
        >
          {run('a')}
          {run('b')}
        </div>
      </div>

      {/* the reviews once, in order, for assistive technology */}
      <ul className="sr-only">
        {items.map((r, i) => (
          <li key={i}>
            {`${r.stars ?? 5} out of 5 stars. ${r.quote} ${r.name}${r.product ? `, on ${r.product}` : ''}.`}
          </li>
        ))}
      </ul>

      <div className="wrap reviews__controls">
        <button
          type="button"
          className="reviews__toggle"
          onClick={() => setPaused(p => !p)}
          aria-pressed={paused}
        >
          <Icon name={paused ? 'play' : 'pause'} size={13} filled />
          {paused ? 'Play reviews' : 'Pause reviews'}
        </button>
      </div>
    </section>
  );
}
