'use client';

import { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import Icon from './Icon';
import ZoomImage from './ZoomImage';
import { useVariantPicker } from '../lib/variants';
import { useShortlist } from '../lib/shortlist';
import { imageUrl, price, priceRange } from '../lib/format';

/**
 * Gallery + variant picker + add to cart.
 *
 * The picker logic is the shared hook, so this and Quick View can never
 * disagree about what is buyable. The gallery's main image zooms on hover and
 * pans under the cursor, matching the template's jquery.zoom behaviour.
 */
export default function ProductBuy({ product }) {
  const { images } = product;
  const [active, setActive] = useState(0);
  const pick = useVariantPicker(product);
  const { inWishlist, inCompare, toggleWishlist, toggleCompare } = useShortlist();

  const shown = images[active] || images[0];
  const wished = inWishlist(product.id);
  const compared = inCompare(product.id);

  return (
    <div className="pdp">
      <div className="gallery">
        {images.length > 1 && (
          <div className="gallery__thumbs">
            {images.map((img, i) => (
              <button
                key={img}
                type="button"
                onClick={() => setActive(i)}
                aria-current={i === active ? 'true' : undefined}
                aria-label={`View image ${i + 1} of ${images.length}`}
              >
                <Image src={imageUrl(img)} alt="" width={84} height={84} />
              </button>
            ))}
          </div>
        )}
        <div className="gallery__main">
          {/* Keyed on the image so switching thumbnails re-measures the zoom factor.

              `sizes` deliberately over-states the displayed width. The image only
              occupies ~46vw, but at that figure the browser picks a 750px
              candidate, and magnifying a 750px file 1.6x just shows soft pixels.
              Asking for ~90vw pulls the full 1200px source, which is what the
              zoom actually needs. It costs bandwidth on exactly one image per
              page -- the one people zoom. */}
          <ZoomImage
            key={shown}
            src={imageUrl(shown)}
            alt={product.title}
            width={1200} height={1200}
            priority
            sizes="(max-width: 960px) 100vw, 90vw"
          />
        </div>
      </div>

      <div>
        {product.categoryName && <p className="pdp__cat">{product.categoryName}</p>}
        <h1>{product.title}</h1>
        <p className="pdp__price">
          {pick.chosen ? price(pick.chosen.price) : priceRange(product.minPrice, product.maxPrice)}
        </p>
        {product.tagline && <p className="pdp__tagline">{product.tagline}</p>}

        <hr className="pdp__rule" />

        {pick.needsSize && (
          <>
            <p className="pdp__label">Size</p>
            <div className="swatches">
              {pick.sizes.map(s => (
                <button
                  key={s}
                  type="button"
                  className="swatch"
                  aria-pressed={pick.size === s}
                  disabled={!pick.sizeAvailable(s)}
                  onClick={() => pick.pickSize(s)}
                >
                  {s}
                </button>
              ))}
            </div>
          </>
        )}

        {pick.needsColor && (
          <>
            <p className="pdp__label">Colour</p>
            <div className="swatches">
              {pick.colors.map(c => (
                <button
                  key={c.name}
                  type="button"
                  className="swatch"
                  aria-pressed={pick.color === c.name}
                  disabled={!pick.colorAvailable(c.name)}
                  onClick={() => pick.pickColor(c.name)}
                >
                  {c.name}
                </button>
              ))}
            </div>
          </>
        )}

        {pick.hasChoice && (
          <button type="button" className="pdp__clear" onClick={pick.clear}>Clear</button>
        )}

        <p className="pdp__label">Quantity</p>
        <div className="pdp__buy">
          <div className="qty">
            <button type="button" onClick={() => pick.setQuantity(q => Math.max(1, q - 1))} aria-label="Decrease quantity">
              <Icon name="minus" size={16} />
            </button>
            <input
              type="number" min="1" max="99" value={pick.quantity}
              onChange={e => pick.setQuantity(Math.max(1, Math.min(99, Number(e.target.value) || 1)))}
              aria-label="Quantity"
            />
            <button type="button" onClick={() => pick.setQuantity(q => Math.min(99, q + 1))} aria-label="Increase quantity">
              <Icon name="plus" size={16} />
            </button>
          </div>
          <button type="button" className="btn" onClick={pick.addToCart} disabled={!product.inStock}>
            {product.inStock ? 'Add to basket' : 'Out of stock'}
            <Icon name="arrow" size={16} />
          </button>
        </div>

        {pick.error && <p className="pdp__stock pdp__stock--out" role="alert">{pick.error}</p>}
        {!pick.error && pick.chosen && (
          <p className="pdp__stock">
            {pick.chosen.inStock ? '✓ In stock, ships within 2 business days' : 'Out of stock in this option'}
          </p>
        )}

        <div className="pdp__links">
          <Link href="/contact" className="linkish">
            <Icon name="email" size={16} />Ask a question
          </Link>
          <button
            type="button"
            className={`linkish${wished ? ' is-on' : ''}`}
            onClick={() => toggleWishlist(product.id, product.title)}
            aria-pressed={wished}
          >
            <Icon name="heart" size={16} filled={wished} />
            {wished ? 'In your wishlist' : 'Add to wishlist'}
          </button>
          <button
            type="button"
            className={`linkish${compared ? ' is-on' : ''}`}
            onClick={() => toggleCompare(product.id, product.title)}
            aria-pressed={compared}
          >
            <Icon name="compare" size={16} />
            {compared ? 'In compare' : 'Compare'}
          </button>
        </div>

        <div className="pdp__secure">
          <h2>Guarantee safe &amp; secure checkout</h2>
          <ul>
            <li>Visa</li><li>Mastercard</li><li>Amex</li><li>PayPal</li><li>Google&nbsp;Pay</li><li>Stripe</li>
          </ul>
        </div>

        <dl className="pdp__meta">
          <div className="row" style={{ gap: 8 }}>
            <dt><span>SKU:</span></dt><dd style={{ margin: 0 }}>{pick.chosen?.sku || product.sku}</dd>
          </div>
          {product.categoryName && (
            <div className="row" style={{ gap: 8 }}>
              <dt><span>Category:</span></dt><dd style={{ margin: 0 }}>{product.categoryName}</dd>
            </div>
          )}
          {product.rating && (
            <div className="row" style={{ gap: 8 }}>
              <dt><span>Stated rating:</span></dt><dd style={{ margin: 0 }}>{product.rating}</dd>
            </div>
          )}
        </dl>
      </div>
    </div>
  );
}
