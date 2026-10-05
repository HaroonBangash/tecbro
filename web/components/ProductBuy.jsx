'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import Icon from './Icon';
import ZoomImage from './ZoomImage';
import SizeChartModal from './SizeChartModal';
import GallerySwipe from './GallerySwipe';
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
export default function ProductBuy({ product, sizeChart }) {
  const { images } = product;
  const [active, setActive] = useState(0);
  const pick = useVariantPicker(product);
  const { inWishlist, inCompare, toggleWishlist, toggleCompare } = useShortlist();

  /* The chart is one table for the whole catalogue; this only offers it where
     the garment has a size run worth looking up. */
  const hasChart = !!sizeChart?.rows?.length && (product.sizes?.length || 0) > 1;
  const [chartOpen, setChartOpen] = useState(false);

  /**
   * On a phone the buy button scrolls away almost immediately and the rest of
   * the page is description and specifications -- exactly when someone has
   * decided to buy. A bar appears once the real control leaves the viewport
   * and hides again when it returns, so there is never a moment where both are
   * on screen competing.
   */
  const buyRef = useRef(null);
  const [showBar, setShowBar] = useState(false);
  useEffect(() => {
    const el = buyRef.current;
    if (!el) return;

    // A scroll position check rather than IntersectionObserver. The observer
    // only fires when the intersection state *changes*, and going from "below
    // the fold" straight to "above the viewport" -- an anchor link, a restored
    // scroll position, any fast scroll -- never intersects, so no callback
    // fires and the bar never appears. Reading the rect is correct wherever
    // the page happens to be.
    let ticking = false;
    const update = () => {
      ticking = false;
      setShowBar(el.getBoundingClientRect().bottom < 0);
    };
    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(update);
    };

    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, []);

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
        {/* Touch gets a swipeable gallery; the pointer path below keeps the
            hover zoom, which a swiper would swallow the drag for. Exactly one
            of the two renders. */}
        <GallerySwipe images={images} alt={product.title} active={active} onChange={setActive} />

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
        <div className="pdp__buy" ref={buyRef}>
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

          {/* Only where it has something to say: a garment that comes one way
              needs no chart, and an empty content block should not leave a
              button that opens an empty dialog. */}
          {hasChart && (
            <button
              type="button"
              className="linkish"
              onClick={() => setChartOpen(true)}
              aria-haspopup="dialog"
            >
              <Icon name="list" size={16} />
              Size chart
            </button>
          )}
        </div>

        {chartOpen && hasChart && (
          <SizeChartModal product={product} chart={sizeChart} onClose={() => setChartOpen(false)} />
        )}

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

      {/* Mobile-only sticky buy bar. Rendered in the flow rather than a portal
          so it inherits the picker's state directly -- it is the same control,
          not a copy that could disagree about the chosen size. */}
      <div className={`buybar${showBar ? ' is-up' : ''}`} aria-hidden={!showBar}>
        <div className="buybar__info">
          <span className="buybar__name">{product.name}</span>
          <b className="buybar__price">
            {pick.chosen ? price(pick.chosen.price) : priceRange(product.minPrice, product.maxPrice)}
          </b>
        </div>
        <button
          type="button"
          className="btn buybar__cta"
          onClick={pick.addToCart}
          disabled={!product.inStock}
          tabIndex={showBar ? 0 : -1}
        >
          {product.inStock ? 'Add' : 'Out of stock'}
          <Icon name="arrow" size={15} />
        </button>
      </div>
    </div>
  );
}
