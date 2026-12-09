'use client';

import Image from 'next/image';
import Link from '../lib/i18n/Link';
import CardActions from './CardActions';
import CardBuy from './CardBuy';
import StarRating from './StarRating';
import { imageUrl } from '../lib/format';
import { Money } from '../lib/currency';
import { useT } from '../lib/i18n/client';

/**
 * A product tile.
 *
 * A client component (Nov 2026): the shop's listings and the wishlist render
 * it from client code, and its words follow the page's language (useT).
 *
 * The hover behaviour follows the template: the second photo cross-fades in,
 * the rail slides in from the right, Quick View fades up over the image, and a
 * row of colour swatches and the call to action fade in under the price without
 * moving anything already on screen.
 */
/* showPrice: false leaves the price off (the homepage's New Arrivals row) */
export default function ProductCard({ product, priority = false, showPrice = true, className = '', sizes = '(max-width: 600px) 60vw, (max-width: 1024px) 40vw, 22vw' }) {
  const t = useT();
  if (!product) return null;
  const { slug, sku, title, categoryName, images, minPrice, maxPrice, inStock, colors,
          salePercent, saleMinPrice, cardPhoto } = product;
  /* A wide product (gloves side by side) would lose its edges to the portrait
     frame; the API says so, and the photo then shows whole on its own
     background colour instead of filling the frame. */
  const whole = cardPhoto?.whole;
  /* how far the photo can be enlarged and lose only background (photo-fit.js
     `room`, less a hair of margin, at most 1.16); used where photos show whole */
  const room = Math.max(0, (cardPhoto?.room || 0) - 0.01);
  const fill = Math.min(1.16, 1 / (1 - 2 * room));
  /* the photo's own background colour behind it, so a photo shot on grey,
     fitted whole into the frame, does not sit in a white box */
  const mediaStyle = {
    ...(cardPhoto?.bg ? { '--photo-bg': cardPhoto.bg } : {}),
    ...(fill > 1.005 ? { '--fill': fill.toFixed(3) } : {}),
  };
  /* `salePercent` comes from the API, derived from the same content the basket
     prices against -- so a card can only show a reduced price when the order
     will actually charge one. */
  const reduced = salePercent > 0 && saleMinPrice > 0;

  return (
    <article className={className ? `pcard ${className}` : 'pcard'}>
      <div className="pcard__frame">
        <Link href={`/product/${slug}`} className={`pcard__media${whole ? ' pcard__media--whole' : ''}`} aria-label={title}
              style={Object.keys(mediaStyle).length ? mediaStyle : undefined}>
          <Image
            src={imageUrl(images[0])}
            alt={title}
            width={600} height={600}
            sizes={sizes}
            priority={priority}
            className="pcard__img"
          />
          {images[1] && (
            <Image
              src={imageUrl(images[1])}
              alt=""
              width={600} height={600}
              sizes={sizes}
              className="pcard__img pcard__img--alt"
            />
          )}
          {/* no marketing label ("Best for freezers") over the photo -- it sat on
              the model; the one note kept is that the product cannot be bought */}
          {!inStock && <span className="pcard__badge pcard__badge--oos">{t('Out of stock')}</span>}
        </Link>

        <CardActions product={product} />
      </div>

      <div className="pcard__body">
        {/* the category, with the stars beside it */}
        <div className="pcard__meta">
          {categoryName && <p className="pcard__cat">{categoryName}</p>}
          {/* not in the homepage's New Arrivals row (no price there either;
              they were hidden by CSS, ~30 elements a card for nothing) */}
          {showPrice && <StarRating slug={slug} />}
        </div>
        <h3 className="h-card pcard__title">
          <Link href={`/product/${slug}`}>{title}</Link>
        </h3>
        {sku && <span className="sku">SKU {sku}</span>}
        {/* the low end only. A range doubles the length of every price on the
            page and tells a browser nothing they act on. */}
        {showPrice && <p className={`pcard__price${reduced ? ' pcard__price--sale' : ''}`}>
          {reduced ? (
            <>
              <span className="pcard__was"><Money usd={minPrice} /></span>
              <span className="pcard__now"><Money usd={saleMinPrice} /></span>
              <span className="pcard__off">−{salePercent}%</span>
            </>
          ) : <Money usd={minPrice} />}
        </p>}

        <div className="pcard__bottom">
          {!!colors?.length && (
            <ul className="pcard__colors">
              {colors.slice(0, 4).map(c => (
                <li key={c.name} style={{ '--chip': c.hex }}>{t(c.name)}</li>
              ))}
            </ul>
          )}
          <CardBuy product={product} />
        </div>
      </div>
    </article>
  );
}
