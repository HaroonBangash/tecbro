import Image from 'next/image';
import Link from 'next/link';
import Icon from './Icon';
import Reveal from './Reveal';
import { imageUrl, price, formatDate } from '../lib/format';

/**
 * Customer reviews.
 *
 * A still grid, not a drifting strip: a review is something you read, and text
 * that moves while you read it is a worse version of text that does not. Each
 * card carries the product it was left against -- its picture, its name and
 * its price -- and the date, so the review is attached to something rather
 * than floating as an unsourced quote.
 *
 * The heading sits between two rules, which is what the stakeholders asked
 * for: a thin line either side, each about six words wide.
 *
 * `product` in the content is free text, so the picture is found by matching
 * it against the catalogue rather than by a slug. A review naming something
 * that is not stocked still shows; it simply has no picture.
 */

function Stars({ value = 5, size = 15 }) {
  const n = Math.max(0, Math.min(5, Math.round(value)));
  return (
    <span className="stars" role="img" aria-label={`${n} out of 5 stars`}>
      {Array.from({ length: 5 }, (_, i) => (
        <Icon key={i} name="star" size={size} filled className={i < n ? 'stars__on' : 'stars__off'} />
      ))}
    </span>
  );
}

/** Loose match: "Reflex Pro Bib Overalls" against "CHILL-BLOC® Bib Overalls". */
function findProduct(name, catalogue) {
  if (!name) return null;
  const words = name.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(w => w.length > 3);
  if (!words.length) return null;
  let best = null, bestScore = 0;
  for (const p of catalogue) {
    const hay = `${p.title} ${p.categoryName || ''}`.toLowerCase();
    const score = words.filter(w => hay.includes(w)).length;
    if (score > bestScore) { bestScore = score; best = p; }
  }
  // two matching words is enough to be the same garment; one is a coincidence
  return bestScore >= 2 ? best : null;
}

export default function ReviewMarquee({ block = {}, catalogue = [] }) {
  const items = (block.items || []).filter(r => r && r.quote);
  if (!items.length) return null;

  const heading = block.heading || 'Customer reviews';
  /* An explicit slug wins over the loose match. The reviews were transcribed
     from the live store, whose product names are not this catalogue's, so the
     two that have an equivalent here say which one. The third is about a boot
     this shop does not sell, and showing a coverall beside it would be worse
     than showing no picture at all -- so it gets the name and nothing else. */
  const bySlug = new Map(catalogue.map(p => [p.slug, p]));
  const rows = items.map(r => ({
    ...r,
    match: (r.productSlug && bySlug.get(r.productSlug)) || findProduct(r.product, catalogue),
  }));

  return (
    <section className="section section--tint reviews" aria-label={heading}>
      <div className="wrap">
        <Reveal className="reviews__head" direction="none">
          <h2 className="h-mid reviews__heading"><span>{heading}</span></h2>
          {(block.rating || block.totalLabel) && (
            <div className="reviews__score">
              <Stars value={block.rating || 5} size={18} />
              {block.totalLabel && <p className="reviews__count">{block.totalLabel}</p>}
            </div>
          )}
        </Reveal>

        <Reveal className="reviews__grid" stagger={70}>
          {rows.map((review, i) => (
            <article className="rcard" key={i}>
              <Stars value={review.stars ?? 5} />
              <p className="rcard__quote">{review.quote}</p>

              <div className="rcard__meta">
                <p className="rcard__name">{review.name}</p>
                {review.date && (
                  <time className="rcard__date" dateTime={review.date}>{formatDate(review.date)}</time>
                )}
              </div>

              {review.match ? (
                <Link href={`/product/${review.match.slug}`} className="rcard__product">
                  <span className="rcard__thumb">
                    <Image src={imageUrl(review.match.images[0])} alt="" width={120} height={120}
                           loading="lazy" sizes="56px" />
                  </span>
                  <span className="rcard__ptext">
                    <b>{review.match.title}</b>
                    <i>{price(review.match.minPrice)}</i>
                  </span>
                </Link>
              ) : review.product ? (
                <p className="rcard__product rcard__product--plain">{review.product}</p>
              ) : null}
            </article>
          ))}
        </Reveal>
      </div>
    </section>
  );
}
