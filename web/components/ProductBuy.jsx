'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Icon from './Icon';
import GalleryLightbox from './GalleryLightbox';
import SizeChartModal from './SizeChartModal';
import GallerySwipe from './GallerySwipe';
import Product360Viewer from './Product360Viewer';
import { useVariantPicker } from '../lib/variants';
import { useShortlist } from '../lib/shortlist';
import { imageUrl } from '../lib/format';
import { Money, MoneyRange } from '../lib/currency';
import { track, gaProduct, CURRENCY } from '../lib/analytics';

/**
 * Gallery + variant picker + add to cart.
 *
 * The picker logic is the shared hook, so this and Quick View can never
 * disagree about what is buyable. Clicking the gallery's main image opens it
 * on its own, full screen (GalleryLightbox), where it can be magnified.
 */
export default function ProductBuy({ product, sizeChart }) {
  const { images } = product;
  const [active, setActive] = useState(0);
  /* The 360° view, for a product that has one (product.spin, found by the
     API from its frames folder): a "360°" tile heads the thumbnails, and
     opening it puts the viewer in the main image's place, the same size. Any
     photo thumbnail, or the viewer's cross, goes back to the photos. */
  const spin = product.spin?.frames?.length > 1 ? product.spin : null;
  const [spinOn, setSpinOn] = useState(false);
  const showPhoto = i => { setActive(i); setSpinOn(false); };
  /* the photo on its own, full screen; focus goes back to the image after */
  const [viewing, setViewing] = useState(false);
  const openerRef = useRef(null);
  const closeViewer = useCallback(() => {
    setViewing(false);
    openerRef.current?.focus({ preventScroll: true });
  }, []);
  const pick = useVariantPicker(product);
  // analytics: a product was looked at
  useEffect(() => {
    const item = gaProduct(product);
    track('view_item', { currency: CURRENCY, value: item.price, items: [item] });
  }, [product.id]);   // eslint-disable-line react-hooks/exhaustive-deps
  /* back from the size guide (?size=M): that size, already chosen */
  useEffect(() => {
    const s = new URLSearchParams(window.location.search).get('size');
    if (s && pick.sizes.includes(s) && pick.size !== s) pick.pickSize(s);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const { inWishlist, toggleWishlist } = useShortlist();
  const router = useRouter();

  /* The thumbnail column follows the mouse: the pointer's height in the column
     picks how far down it is scrolled -- near the top, the first photos; near
     the bottom, the last -- eased so it glides rather than jumps. No scrollbar
     to drag; the wheel and touch still scroll it as normal. */
  const thumbsRef = useRef(null);
  const glide = useRef({ target: 0, raf: 0, y: null });
  const onThumbsMove = e => {
    const el = thumbsRef.current;
    if (!el || e.pointerType !== 'mouse') return;
    /* only a real movement of the mouse steers it: the browser also reports a
       "move" at the same spot after a wheel scroll, which would pull the
       column straight back from where the wheel took it */
    if (glide.current.y !== null && Math.abs(e.clientY - glide.current.y) < 1) return;
    glide.current.y = e.clientY;
    const max = el.scrollHeight - el.clientHeight;
    if (max <= 0) return;
    const r = el.getBoundingClientRect();
    const edge = Math.min(60, r.height / 5);           // the last stretch at each end reaches the end
    const t = Math.min(1, Math.max(0, (e.clientY - r.top - edge) / (r.height - edge * 2)));
    const g = glide.current;
    g.target = t * max;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { el.scrollTop = g.target; return; }
    if (g.raf) return;
    const step = () => {
      const d = g.target - el.scrollTop;
      // whole pixels at least: scrollTop rounds, so a sub-pixel step would
      // never arrive and the loop would run on, fighting the wheel
      if (Math.abs(d) <= 1) { el.scrollTop = g.target; g.raf = 0; return; }
      el.scrollTop += Math.sign(d) * Math.max(1, Math.abs(d) * 0.16);
      g.raf = requestAnimationFrame(step);
    };
    g.raf = requestAnimationFrame(step);
  };
  // the wheel takes over from a glide in progress
  const onThumbsWheel = () => { cancelAnimationFrame(glide.current.raf); glide.current.raf = 0; };
  useEffect(() => () => cancelAnimationFrame(glide.current.raf), []);

  /* Buy it now: the same checks and the same basket line as Add to basket,
     then straight to checkout rather than the basket drawer. */
  const buyNow = () => { if (pick.addToCart({ drawer: false })) router.push('/checkout'); };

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

  /* Share: copies the product's own address (without any ?size= or tracking
     on the current one), and says so for two seconds. The older copy
     command is the fallback where the clipboard API is not allowed. */
  const [copied, setCopied] = useState(false);
  const share = async () => {
    const url = `${window.location.origin}/product/${product.slug}`;
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      const t = document.createElement('textarea');
      t.value = url; t.setAttribute('readonly', ''); t.style.cssText = 'position:fixed;opacity:0';
      document.body.appendChild(t); t.select();
      try { document.execCommand('copy'); } finally { t.remove(); }
    }
    setCopied(true);
    track('share', { method: 'copy_link', content_type: 'product', item_id: product.sku || product.slug });
  };
  useEffect(() => {
    if (!copied) return undefined;
    const t = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(t);
  }, [copied]);

  const shown = images[active] || images[0];
  const wished = inWishlist(product.id);

  return (
    <div className="pdp">
      <div className="gallery">
        {/* data-lenis-prevent-wheel: the page's smooth scrolling (Lenis) would
            otherwise take the wheel here too and scroll the page, not the column */}
        {(images.length > 1 || spin) && (
          <div className="gallery__thumbs" ref={thumbsRef} onPointerMove={onThumbsMove} onWheel={onThumbsWheel}
               data-lenis-prevent-wheel="">
            {spin && (
              <button type="button" className="gallery__t360" onClick={() => setSpinOn(true)}
                      aria-current={spinOn ? 'true' : undefined} aria-label="View in 360°">
                {/* eslint-disable-next-line @next/next/no-img-element -- a frame of the turn, already small */}
                <img src={spin.frames[0]} alt="" loading="lazy" decoding="async" draggable={false} />
                <span className="gallery__t360-tag"><Icon name="spin" size={14} />360°</span>
              </button>
            )}
            {images.map((img, i) => (
              <button
                key={img}
                type="button"
                onClick={() => showPhoto(i)}
                aria-current={i === active && !spinOn ? 'true' : undefined}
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
        {spinOn && spin ? (
          <div className="gallery__spin">
            <Product360Viewer
              key={product.id}
              frames={spin.frames}
              label={product.title}
              note={spin.color && (product.colors?.length || 0) > 1 ? `Shown in ${spin.color}` : null}
              onClose={() => setSpinOn(false)}
            />
          </div>
        ) : (<>
        <GallerySwipe images={images} alt={product.title} active={active} onChange={setActive}
                      onOpen={() => setViewing(true)} />

        {/* The photo in its white card. A click (or Enter) opens it on its own,
            full screen, where it can be magnified -- the close look happens
            there now, not as a hover zoom inside this card. */}
        <div className="gallery__main">
          <button
            ref={openerRef}
            type="button"
            className="gallery__open"
            onClick={() => setViewing(true)}
            aria-label={`View ${product.title} full screen${images.length > 1 ? ` (photo ${active + 1} of ${images.length})` : ''}`}
          >
            <Image
              key={shown}
              src={imageUrl(shown)}
              alt={product.title}
              width={1200} height={1200}
              priority
              quality={90}
              sizes="(max-width: 960px) 100vw, 50vw"
            />
            <span className="gallery__hint" aria-hidden="true"><Icon name="expand" size={16} /></span>
          </button>
        </div>
        </>)}
      </div>

      {viewing && (
        <GalleryLightbox images={images} start={active} alt={product.title}
                         onChange={setActive} onClose={closeViewer} />
      )}

      <div className="pdp__info">
        {product.categoryName && <p className="pdp__cat">{product.categoryName}</p>}
        <h1>{product.title}</h1>
        <p className="pdp__price">
          {pick.chosen ? <Money usd={pick.chosen.price} /> : <MoneyRange min={product.minPrice} max={product.maxPrice} />}
        </p>
        {product.tagline && <p className="pdp__tagline">{product.tagline}</p>}

        <hr className="pdp__rule" />

        {pick.needsSize && (
          <>
            {/* the size chart sits with the sizes it explains, not down
                among the page's other links */}
            <div className="pdp__sizehead">
              <p className="pdp__label">Size</p>
              {hasChart && (
                <>
                  <span className="pdp__sizedash" aria-hidden="true">—</span>
                  <button type="button" className="pdp__chartlink" onClick={() => setChartOpen(true)} aria-haspopup="dialog">
                    Size chart<Icon name="tape" size={22} stroke={1.5} />
                  </button>
                  {/* not in any of these sizes: made to the customer's own
                      measurements, the ones this chart lists */}
                  <Link href={`/custom-size/${product.slug}`} className="pdp__chartlink pdp__customlink">
                    Custom size<Icon name="ruler" size={20} stroke={1.5} />
                  </Link>
                </>
              )}
            </div>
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

        {/* quantity and Add to basket on one row, Buy it now under them */}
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
          <button type="button" className="btn btn--primary pdp__add" onClick={() => pick.addToCart()} disabled={!product.inStock}>
            {product.inStock && <Icon name="bag" size={20} />}
            {product.inStock ? 'Add to basket' : 'Out of stock'}
          </button>
          {product.inStock && (
            <button type="button" className="btn btn--primary pdp__now" onClick={buyNow}>Buy it now</button>
          )}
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
          <button type="button" className={`linkish${copied ? ' is-on' : ''}`} onClick={share}>
            <Icon name={copied ? 'check' : 'share'} size={16} />
            {copied ? 'Link copied' : 'Share'}
          </button>
          <span className="sr-only" aria-live="polite">{copied ? 'Link to this product copied' : ''}</span>
        </div>

        {/* Only where it has something to say: a garment that comes one way
            needs no chart, and an empty content block should not leave a
            link that opens an empty dialog. */}
        {chartOpen && hasChart && (
          <SizeChartModal product={product} chart={sizeChart} onClose={() => setChartOpen(false)} />
        )}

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
            {pick.chosen ? <Money usd={pick.chosen.price} /> : <MoneyRange min={product.minPrice} max={product.maxPrice} />}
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
