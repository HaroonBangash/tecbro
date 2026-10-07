import Image from 'next/image';
import Link from 'next/link';
import Reveal from './Reveal';
import { imageUrl } from '../lib/format';

/**
 * Customer reviews, as editorial cards.
 *
 * Each card leads with the product the review is about, standing on the card
 * and rising out over its top edge, then the reviewer and the date, what they
 * said, and the product's name beside the stars. Everything comes from
 * `home.reviews` and the catalogue; the products and photographs are ours.
 * The reviews currently shown are pitch placeholders, flagged
 * `placeholder: true` -- see the note on `home.reviews` in seed-content.js.
 *
 * A card is only drawn when the review can be shown with real photography of
 * the product it is about:
 *
 *   - a cutout (`image` on the review): our own product shot with its white
 *     background lifted, which is what lets it float over the card's edge;
 *   - otherwise the product's own catalogue photos, first to last, kept inside
 *     the card where their white background meets the card's.
 *
 * A review with neither -- one about a product this shop does not stock -- is
 * left out rather than drawn with a logo or with another product's picture.
 * Putting a coverall beside a review of a boot would attach someone's words to
 * something they never bought. The review stays in the data, and appears the
 * moment its product does.
 */

function Stars({ value = 5, size = 17, label = true }) {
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

/**
 * A stored review date as the site writes dates: "Sep 18, 2026".
 *
 * Only a real calendar date is shown. The date is read as a calendar day, not
 * an instant, so a reviewer in New York and a server in UTC agree on it. A
 * missing or malformed date gives null and the card shows no date at all --
 * never a made-up one.
 */
function reviewDate(value) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value || ''));
  if (!m) return null;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  if (Number.isNaN(d.getTime()) || d.getUTCDate() !== +m[3]) return null;
  return {
    iso: `${m[1]}-${m[2]}-${m[3]}`,
    text: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }),
  };
}

/* Products differ in shape, and drawn at one height a bulky jacket outweighs a
   slim pair of overalls. So the narrower a product, the taller it is drawn:
   the slimmest shape fills the stage, and wider ones step down -- gently, and
   never below the floor that keeps them rising over the card's edge. Real
   proportions are kept either way; only the size changes. */
const SLIMMEST = 0.32;   // width / height of a slim garment (the bib overalls)
const EASE = 0.2;        // how strongly width is traded for height

function toCard(review, bySlug) {
  const product = review.productSlug ? bySlug.get(review.productSlug) : null;
  if (!product) return null;

  let picture = null;
  if (review.image && review.imageW > 0 && review.imageH > 0) {
    const aspect = review.imageW / review.imageH;
    picture = {
      kind: 'cutout', src: review.image, w: review.imageW, h: review.imageH,
      scale: Math.min(1, (SLIMMEST / aspect) ** EASE),
    };
  } else {
    const src = (product.images || []).find(Boolean);
    if (src) picture = { kind: 'photo', src };
  }
  if (!picture) return null;

  return {
    name: review.name,
    quote: review.quote,
    rating: review.stars ?? 5,
    date: reviewDate(review.date),
    productName: product.title,
    productUrl: `/product/${product.slug}`,
    picture,
  };
}

export default function ReviewCards({ block = {}, catalogue = [] }) {
  const bySlug = new Map(catalogue.map(p => [p.slug, p]));
  const cards = (block.items || [])
    .filter(r => r && r.quote)
    .map(r => toCard(r, bySlug))
    .filter(Boolean);
  if (!cards.length) return null;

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
              <Stars value={rating} size={17} label={false} />
              <span>Based on {count.toLocaleString('en-US')} reviews</span>
            </p>
          )}
        </Reveal>

        <Reveal className="reviews__grid" stagger={90}>
          {cards.map((c, i) => (
            <article className={`rvcard rvcard--${c.picture.kind}`} key={i}>
              <div className="rvcard__media"
                   style={c.picture.scale ? { '--rv-scale': c.picture.scale.toFixed(3) } : undefined}>
                {c.picture.kind === 'cutout' ? (
                  <Image
                    className="rvcard__img"
                    src={imageUrl(c.picture.src)}
                    alt={c.productName}
                    width={c.picture.w}
                    height={c.picture.h}
                    sizes="(max-width: 767px) 70vw, (max-width: 1024px) 40vw, 380px"
                    loading="lazy"
                  />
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
                <div className="rvcard__who">
                  <h3 className="rvcard__name">{c.name}</h3>
                  {c.date && <time className="rvcard__date" dateTime={c.date.iso}>{c.date.text}</time>}
                </div>
                <p className="rvcard__quote">{c.quote}</p>

                <div className="rvcard__foot">
                  <Link href={c.productUrl} className="rvcard__product">{c.productName}</Link>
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
