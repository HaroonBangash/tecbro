import Image from 'next/image';
import Link from 'next/link';
import Reveal from './Reveal';
import { imageUrl } from '../lib/format';

/**
 * Customer reviews, as editorial cards.
 *
 * Each card leads with the product the review is about, floating over the
 * card's top edge, then the reviewer, what they said, and the product's name
 * beside the stars. Everything comes from `home.reviews` and the catalogue:
 * the reviews are the ones transcribed from the live store, and the products
 * are ours.
 *
 * Three ways a card can be pictured, from best to plainest:
 *
 *   - A cutout (`image` on the review): our own product shot with its white
 *     background lifted. Only a cutout can float -- a photograph pushed past
 *     the card's edge would show its white square against the section.
 *   - The product's own first image, when there is no cutout. It stays inside
 *     the card, where its white background meets the card's white and
 *     disappears, instead of being pushed over the edge.
 *   - The brand mark, when the review is about something this shop does not
 *     sell. One of the three is about a safety boot. Putting a coverall beside
 *     a review of a boot would attach someone's words to a product they never
 *     bought, which is worse than no product at all.
 */

function Stars({ value = 5, size = 15, label = true }) {
  const n = Math.max(0, Math.min(5, Math.round(value)));
  return (
    <span className="rvstars" role={label ? 'img' : undefined}
          aria-label={label ? `${n} out of 5 stars` : undefined}
          aria-hidden={label ? undefined : true}>
      {Array.from({ length: 5 }, (_, i) => (
        <svg key={i} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"
             className={i < n ? 'rvstars__on' : 'rvstars__off'}>
          <path d="m12 2.6 2.86 5.8 6.4.93-4.63 4.51 1.09 6.37L12 17.2l-5.72 3.01 1.09-6.37L2.74 9.33l6.4-.93L12 2.6Z" />
        </svg>
      ))}
    </span>
  );
}

/** What a review needs to be drawn, from the review and the catalogue. */
function toCard(review, bySlug) {
  const product = review.productSlug ? bySlug.get(review.productSlug) : null;
  const picture = review.image
    ? { kind: 'cutout', src: review.image }
    : product?.images?.[0]
      ? { kind: 'photo', src: product.images[0] }
      : { kind: 'mark' };
  return {
    name: review.name,
    quote: review.quote,
    rating: review.stars ?? 5,
    // our catalogue's name for it where we stock it; their words where we do not
    productName: product ? product.title : (review.product || ''),
    productUrl: product ? `/product/${product.slug}` : null,
    picture,
  };
}

export default function ReviewCards({ block = {}, catalogue = [] }) {
  const items = (block.items || []).filter(r => r && r.quote);
  if (!items.length) return null;

  const bySlug = new Map(catalogue.map(p => [p.slug, p]));
  const cards = items.map(r => toCard(r, bySlug));

  const heading = block.heading || 'Customer reviews';
  /* The summary is built from the store's own figures and only shown when
     there are some. Nothing here is a default that would invent a rating. */
  const rating = Number(block.rating);
  const count = Number(block.count);
  const hasSummary = Number.isFinite(rating) && rating > 0 && Number.isFinite(count) && count > 0;

  return (
    <section className="section reviews" aria-labelledby="reviews-heading">
      <div className="wrap">
        <Reveal className="reviews__head" direction="none">
          <h2 className="reviews__heading" id="reviews-heading">{heading}</h2>
          {hasSummary && (
            <p className="reviews__summary">
              <span className="reviews__score">{rating.toFixed(1)}</span>
              <Stars value={rating} size={16} label={false} />
              <span>— Based on {count.toLocaleString('en-US')} reviews</span>
            </p>
          )}
        </Reveal>

        <Reveal className="reviews__grid" stagger={90}>
          {cards.map((c, i) => (
            <article className={`rvcard rvcard--${c.picture.kind}`} key={i}>
              <div className="rvcard__media">
                {c.picture.kind === 'mark' ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img className="rvcard__mark" src="/img/brand/tecbro-mark.svg" alt="" />
                ) : (
                  <Image
                    className="rvcard__img"
                    src={imageUrl(c.picture.src)}
                    alt={c.productName}
                    fill
                    sizes="(max-width: 767px) 80vw, (max-width: 1024px) 44vw, 460px"
                    loading="lazy"
                  />
                )}
              </div>

              <div className="rvcard__body">
                <h3 className="rvcard__name">{c.name}</h3>
                <p className="rvcard__quote">{c.quote}</p>

                <div className="rvcard__foot">
                  {c.productUrl ? (
                    <Link href={c.productUrl} className="rvcard__product">{c.productName}</Link>
                  ) : (
                    <span className="rvcard__product">{c.productName}</span>
                  )}
                  <Stars value={c.rating} />
                </div>
              </div>
            </article>
          ))}
        </Reveal>
      </div>
    </section>
  );
}
