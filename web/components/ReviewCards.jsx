import StatsCounter from './StatsCounter';
import Reveal from './Reveal';
import ReviewFan, { Stars } from './ReviewFan';
import { getT } from '../lib/i18n/server';
import { LOCALES } from '../lib/i18n/config';

/**
 * Customer reviews, as a fanned deck of cards (ReviewFan.jsx draws it).
 *
 * Each card leads with the product the review is about, photographed in the
 * card's picture like a portrait, the reviewer's name and stars over it; then
 * the product's name and what they said. Everything comes from
 * `home.reviews` and the catalogue; the products and photographs are ours.
 * The reviews currently shown are pitch placeholders, flagged
 * `placeholder: true` -- see the note on `home.reviews` in seed-content.js.
 *
 * A card is only drawn when the review can be shown with real photography of
 * the product it is about:
 *
 *   - a cutout (`image` on the review): our own product shot with its white
 *     background lifted, which stands on the picture's grey studio backdrop;
 *   - otherwise the product's own first catalogue photo.
 *
 * A review with neither -- one about a product this shop does not stock -- is
 * left out rather than drawn with a logo or with another product's picture.
 * Putting a coverall beside a review of a boot would attach someone's words to
 * something they never bought. The review stays in the data, and appears the
 * moment its product does.
 */

/**
 * A stored review date as the site writes dates: "Sep 18, 2026".
 *
 * Only a real calendar date is shown. The date is read as a calendar day, not
 * an instant, so a reviewer in New York and a server in UTC agree on it. A
 * missing or malformed date gives null and the card shows no date at all --
 * never a made-up one.
 */
function reviewDate(value, locale = 'en-US') {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value || ''));
  if (!m) return null;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  if (Number.isNaN(d.getTime()) || d.getUTCDate() !== +m[3]) return null;
  return {
    iso: `${m[1]}-${m[2]}-${m[3]}`,
    text: d.toLocaleDateString(locale, { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }),
  };
}

/* The picture is cropped like a portrait: a tall garment is drawn larger and
   seen from the collar down, so a coverall fills the frame the way a jacket
   does, rather than standing small in the middle of it. Never smaller than
   the frame, never so large that only the collar shows. */
const zoomFor = aspect => Math.min(1.5, Math.max(1.05, 0.6 / aspect));

function toCard(review, bySlug, locale) {
  const product = review.productSlug ? bySlug.get(review.productSlug) : null;

  /* The picture (admin › Homepage reviews): an uploaded one -- a cut-out
     standing on the grey backdrop, or (`imageFit: 'fill'`) a whole photo
     filling the picture -- or else the product's own first photo. A review
     with neither, or about a product no longer sold and with no picture of
     its own, is left out: someone's words are never put beside another
     product's photograph. */
  let picture = null;
  if (review.image && review.imageFit === 'fill') {
    picture = { kind: 'fill', src: review.image, zoom: 1 };
  } else if (review.image && review.imageW > 0 && review.imageH > 0) {
    const aspect = review.imageW / review.imageH;
    picture = { kind: 'cutout', src: review.image, zoom: zoomFor(aspect) };
  } else if (product) {
    const src = (product.images || []).find(Boolean);
    if (src) picture = { kind: 'photo', src, zoom: 1 };
  }
  if (!picture) return null;
  if (review.productSlug && !product && !review.image) return null;

  return {
    name: review.name,
    quote: review.quote,
    rating: review.stars ?? 5,
    date: reviewDate(review.date, locale),
    productName: product ? product.title : null,
    productUrl: product ? `/product/${product.slug}` : null,
    picture,
  };
}

export default async function ReviewCards({ block = {}, catalogue = [], stats = null }) {
  const t = await getT();
  const locale = LOCALES[t.lang];
  const bySlug = new Map(catalogue.map(p => [p.slug, p]));
  const cards = (block.items || [])
    .filter(r => r && r.quote && r.enabled !== false)   // switched off in the admin: not shown
    .map(r => toCard(r, bySlug, locale))
    .filter(Boolean);
  if (!cards.length) return null;

  const heading = block.heading || t('Customer reviews');
  /* The summary is built from the store's own figures and only shown when
     there are some. Nothing here is a default that would invent a rating. */
  const rating = Number(block.rating);
  const count = Number(block.count);
  const hasSummary = block.showSummary !== false   // switched off in the admin (Homepage reviews)
    && Number.isFinite(rating) && rating > 0 && Number.isFinite(count) && count > 0;

  return (
    <section className={`section reviews${stats ? ' reviews--stats' : ''}`} aria-labelledby="reviews-heading">
      <div className="wrap">
        <Reveal className="reviews__head" direction="none">
          <h2 className="reviews__heading" id="reviews-heading">{heading}</h2>
          {/* the shop's numbers, counting up (home.stats, showInReviewsBand), in
              place of the rating line */}
          {stats ? <StatsCounter items={stats} /> : hasSummary && (
            <p className="reviews__summary">
              <span className="reviews__score">{rating.toFixed(1)}</span>
              <Stars value={rating} size={17} label={false} />
              <span>{count === 1 ? t('Based on 1 review') : t('Based on {count} reviews', { count: count.toLocaleString(locale) })}</span>
            </p>
          )}
        </Reveal>

        <Reveal className="reviews__deck" direction="none">
          <ReviewFan cards={cards} />
        </Reveal>
      </div>
    </section>
  );
}
