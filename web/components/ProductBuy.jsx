'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import Link from '../lib/i18n/Link';
import { useRouter, useT } from '../lib/i18n/client';
import Icon from './Icon';
import GalleryLightbox from './GalleryLightbox';
import SizeChartModal from './SizeChartModal';
import GallerySwipe from './GallerySwipe';
import HoverZoom from './HoverZoom';
import Product360Viewer from './Product360Viewer';
import DeliveryChoice from './DeliveryChoice';
import { useVariantPicker } from '../lib/variants';
import { useShortlist } from '../lib/shortlist';
import { useAccount } from '../lib/account';
import { imageUrl } from '../lib/format';
import { Money, MoneyRange } from '../lib/currency';
import { track, gaProduct, CURRENCY } from '../lib/analytics';
import { shippingRules } from '../lib/shipping';
import { ratingFor } from '../lib/sample-ratings';

/**
 * Gallery + variant picker + add to cart.
 *
 * The picker logic is the shared hook, so this and Quick View can never
 * disagree about what is buyable. Clicking the gallery's main image opens it
 * on its own, full screen (GalleryLightbox), where it can be magnified.
 */
export default function ProductBuy({ product: cached, sizeChart, shipping, tags = [], reviews }) {
  /* the page is cached for half a minute, stock is not: which sizes can be
     bought, and "Only 3 left", come fresh from the shop once the page is open
     (stock.js on the server, which also refuses an order for more than there is) */
  const [stock, setStock] = useState(null);
  useEffect(() => {
    fetch(`/api/products/${encodeURIComponent(cached.slug)}`, { cache: 'no-store' })
      .then(r => (r.ok ? r.json() : null))
      .then(p => p?.variants && setStock(Object.fromEntries(p.variants.map(v => [v.id, v]))))
      .catch(() => {});
  }, [cached.slug]);
  const product = useMemo(() => {
    if (!stock) return cached;
    const variants = cached.variants.map(v => (stock[v.id] ? { ...v, inStock: stock[v.id].inStock, left: stock[v.id].left } : v));
    return { ...cached, variants, inStock: variants.some(v => v.inStock) };
  }, [cached, stock]);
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
  const t = useT();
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

  /* signed in with sizes saved (My sizes on the account page): theirs for
     this kind of garment, already chosen -- unless the address chose one, or
     they have, or it is sold out */
  const { sizes: saved } = useAccount();
  const mine = saved?.sizes?.[product.category] || '';
  const [usedSaved, setUsedSaved] = useState(false);
  useEffect(() => {
    if (!mine || pick.size || new URLSearchParams(window.location.search).get('size')) return;
    if (pick.sizes.includes(mine) && pick.sizeAvailable(mine)) { pick.pickSize(mine); setUsedSaved(true); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mine]);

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
  const buyNow = () => { if (pick.addToCart({ drawer: false, urgent })) router.push('/checkout'); };

  /* regular or urgent delivery for this product: goes into the basket with it
     (and can be changed there, or for the whole order at checkout) */
  const rules = shippingRules(shipping);
  const [urgent, setUrgent] = useState(false);

  /* The chart is one table for the whole catalogue; this only offers it where
     the garment has a size run worth looking up. */
  const hasChart = !!sizeChart?.rows?.length && (product.sizes?.length || 0) > 1;
  const [chartOpen, setChartOpen] = useState(false);

  /* Share: copies the product's own address (without any ?size= or tracking
     on the current one), and says so for two seconds. The older copy
     command is the fallback where the clipboard API is not allowed. */
  const [copied, setCopied] = useState(false);
  const share = async () => {
    const url = `${window.location.origin}${t.href(`/product/${product.slug}`)}`;   // in the page's language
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

  /* The stars by the price on a phone: the product's real reviews when it
     has any (a tap opens them), otherwise the same figure its card shows
     (lib/sample-ratings.js -- placeholders, switched off there for both). */
  const real = reviews?.count > 0;
  const score = real ? { rating: reviews.average, count: reviews.count } : ratingFor(product.slug);
  const openReviews = () => {
    const row = document.getElementById('acc-reviews');
    if (!row) return;
    row.open = true;
    row.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const shown = images[active] || images[0];
  const wished = inWishlist(product.id);

  return (
    <div className="pdp">
      {/* The name heads the page on a phone, over the photo, with the chips
          above it; on a computer it heads the details column (the grid puts
          it there). One h1 either way. */}
      <div className="pdp__head">
        {product.categoryName && <p className="pdp__cat">{product.categoryName}</p>}
        {!!tags.length && (
          <ul className="pdp__tags" aria-label={t('Highlights')}>
            {tags.map(x => <li key={x}>{x}</li>)}
          </ul>
        )}
        <h1>{product.title}</h1>
      </div>

      <div className="gallery">
        {/* data-lenis-prevent-wheel: the page's smooth scrolling (Lenis) would
            otherwise take the wheel here too and scroll the page, not the column */}
        {(images.length > 1 || spin) && (
          <div className="gallery__thumbs" ref={thumbsRef} onPointerMove={onThumbsMove} onWheel={onThumbsWheel}
               data-lenis-prevent-wheel="">
            {spin && (
              <button type="button" className="gallery__t360" onClick={() => setSpinOn(true)}
                      aria-current={spinOn ? 'true' : undefined} aria-label={t('View in 360°')}>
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
                aria-label={t('View image {n} of {total}', { n: i + 1, total: images.length })}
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
              note={spin.color && (product.colors?.length || 0) > 1 ? t('Shown in {color}', { color: t(spin.color) }) : null}
              onClose={() => setSpinOn(false)}
            />
          </div>
        ) : (<>
        <GallerySwipe images={images} bgs={product.photoBgs} alt={product.title} active={active} onChange={setActive}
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
            aria-label={images.length > 1
              ? t('View {name} full screen (photo {n} of {total})', { name: product.title, n: active + 1, total: images.length })
              : t('View {name} full screen', { name: product.title })}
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
          {/* a computer: a lens over the photo, that spot magnified beside it */}
          <HoverZoom hostRef={openerRef} src={imageUrl(shown)} />
        </div>
        </>)}

        {/* phones: a row of dots over the photo's foot in place of the
            thumbnails, the current one dark; a tap shows that photo, and a
            swipe moves the dots along. The 360° view gets its own button. */}
        {images.length > 1 && !spinOn && (
          <div className="gallery__dots">
            {images.map((img, i) => (
              <button key={img} type="button" onClick={() => showPhoto(i)}
                      aria-current={i === active ? 'true' : undefined}
                      aria-label={t('View image {n} of {total}', { n: i + 1, total: images.length })} />
            ))}
          </div>
        )}
        {spin && !spinOn && (
          <button type="button" className="gallery__spinbtn" onClick={() => setSpinOn(true)}>
            <Icon name="spin" size={14} />360°
          </button>
        )}
      </div>

      {viewing && (
        <GalleryLightbox images={images} start={active} alt={product.title}
                         onChange={setActive} onClose={closeViewer} />
      )}

      <div className="pdp__info">
        {/* on sale (admin › product › Sale): the regular price crossed out, the
            sale price and the discount -- the same sum the basket charges */}
        <div className="pdp__pricerow">
        <p className="pdp__price">
          {product.salePercent > 0 ? (() => {
            const cut = n => Math.floor(Math.round(n * (100 - product.salePercent)) / 100) || Math.round(n * (100 - product.salePercent)) / 100;   // whole dollars, as charged
            return (
              <>
                <s className="pdp__was">{pick.chosen ? <Money usd={pick.chosen.price} /> : <MoneyRange min={product.minPrice} max={product.maxPrice} />}</s>
                {pick.chosen ? <Money usd={cut(pick.chosen.price)} /> : <MoneyRange min={cut(product.minPrice)} max={cut(product.maxPrice)} />}
                <em className="pdp__off">−{product.salePercent}%</em>
              </>
            );
          })() : pick.chosen ? <Money usd={pick.chosen.price} /> : <MoneyRange min={product.minPrice} max={product.maxPrice} />}
        </p>
        {score && (() => {
          const whole = Math.min(5, Math.floor(score.rating));
          const label = t('Rated {rating} out of 5 from {count} reviews', { rating: score.rating.toFixed(1), count: score.count });
          const inner = (
            <>
              <span className="stars__row" aria-hidden="true"
                    style={{ '--whole': whole, '--part': Math.max(0, score.rating - whole).toFixed(2) }} />
              <span className="pdp__ratings" aria-hidden="true">
                {score.count === 1 ? t('1 rating') : t('{count} ratings', { count: score.count })}
              </span>
            </>
          );
          return real
            ? <button type="button" className="stars pdp__stars is-link" onClick={openReviews} aria-label={label}>{inner}</button>
            : <span className="stars pdp__stars" role="img" aria-label={label}>{inner}</span>;
        })()}
        </div>
        {product.tagline && <p className="pdp__tagline">{product.tagline}</p>}

        <hr className="pdp__rule" />

        {pick.needsSize && (
          <>
            {/* the size chart sits with the sizes it explains, not down
                among the page's other links */}
            <div className="pdp__sizehead">
              <p className="pdp__label">{t('Size')}</p>
              {hasChart && (
                <>
                  <span className="pdp__sizedash" aria-hidden="true">—</span>
                  <button type="button" className="pdp__chartlink" onClick={() => setChartOpen(true)} aria-haspopup="dialog">
                    {t('Size chart')}<Icon name="tape" size={22} stroke={1.5} />
                  </button>
                  {/* not in any of these sizes: made to the customer's own
                      measurements, the ones this chart lists */}
                  <Link href={`/custom-size/${product.slug}`} className="pdp__chartlink pdp__customlink">
                    {t('Custom size')}
                    {/* what a custom size adds, so it is known before the click:
                        "Custom size · +$90" (admin › product › custom size) */}
                    {product.customExtra > 0 && (
                      <span className="pdp__customprice"> · +<Money usd={product.customExtra} /></span>
                    )}
                    <Icon name="ruler" size={20} stroke={1.5} />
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
            {usedSaved && pick.size === mine && (
              <p className="pdp__mysize">
                <Icon name="check" size={14} />{t('Your saved size')}
                {' · '}<Link href="/account?tab=sizes">{t('Change')}</Link>
              </p>
            )}
          </>
        )}

        {pick.needsColor && (
          <>
            <p className="pdp__label">{t('Colour')}</p>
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
                  {t(c.name)}
                </button>
              ))}
            </div>
          </>
        )}

        {pick.hasChoice && (
          <button type="button" className="pdp__clear" onClick={pick.clear}>{t('Clear')}</button>
        )}

        {product.inStock && (
          <>
            <p className="pdp__label pdp__deliveryhead">{t('Delivery')}</p>
            <DeliveryChoice rules={rules} urgent={urgent} onChange={setUrgent} name={`delivery-${product.id}`} className="delivery--pdp" />
          </>
        )}

        {/* quantity and Add to basket on one row, Buy it now under them */}
        <div className="pdp__buy">
          <div className="qty">
            <button type="button" onClick={() => pick.setQuantity(q => Math.max(1, q - 1))} aria-label={t('Decrease quantity')}>
              <Icon name="minus" size={16} />
            </button>
            <input
              type="number" min="1" max={pick.chosen?.left || 99} value={pick.quantity}
              onChange={e => pick.setQuantity(Math.max(1, Math.min(pick.chosen?.left || 99, Number(e.target.value) || 1)))}
              aria-label={t('Quantity')}
            />
            {/* no more than the shop has of this size, when only a few are left (stock.js) */}
            <button type="button" onClick={() => pick.setQuantity(q => Math.min(pick.chosen?.left || 99, q + 1))} aria-label={t('Increase quantity')}>
              <Icon name="plus" size={16} />
            </button>
          </div>
          <button type="button" className="btn btn--primary pdp__add" onClick={() => pick.addToCart({ urgent })} disabled={!product.inStock}>
            {product.inStock && <Icon name="bag" size={20} />}
            {product.inStock ? t('Add to basket') : t('Out of stock')}
          </button>
          {product.inStock && (
            <button type="button" className="btn btn--primary pdp__now" onClick={buyNow}>{t('Buy it now')}</button>
          )}
        </div>

        {pick.error && <p className="pdp__stock pdp__stock--out" role="alert">{pick.error}</p>}
        {!pick.error && pick.chosen && (
          <p className="pdp__stock">
            {!pick.chosen.inStock ? t('Out of stock in this option')
              : pick.chosen.left ? t('✓ Only {n} left in this size, ships within 2 business days', { n: pick.chosen.left })
              : t('✓ In stock, ships within 2 business days')}
          </p>
        )}

        <div className="pdp__links">
          <Link href="/contact" className="linkish">
            <Icon name="email" size={16} />{t('Ask a question')}
          </Link>
          <button
            type="button"
            className={`linkish${wished ? ' is-on' : ''}`}
            onClick={() => toggleWishlist(product.id, product.title)}
            aria-pressed={wished}
          >
            <Icon name="heart" size={16} filled={wished} />
            {wished ? t('In your wishlist') : t('Add to wishlist')}
          </button>
          <button type="button" className={`linkish${copied ? ' is-on' : ''}`} onClick={share}>
            <Icon name={copied ? 'check' : 'share'} size={16} />
            {copied ? t('Link copied') : t('Share')}
          </button>
          <span className="sr-only" aria-live="polite">{copied ? t('Link to this product copied') : ''}</span>
        </div>

        {/* Only where it has something to say: a garment that comes one way
            needs no chart, and an empty content block should not leave a
            link that opens an empty dialog. */}
        {chartOpen && hasChart && (
          <SizeChartModal product={product} chart={sizeChart} onClose={() => setChartOpen(false)} />
        )}

        <dl className="pdp__meta">
          <div className="row" style={{ gap: 8 }}>
            <dt><span>{t('SKU:')}</span></dt><dd style={{ margin: 0 }}>{pick.chosen?.sku || product.sku}</dd>
          </div>
          {product.categoryName && (
            <div className="row" style={{ gap: 8 }}>
              <dt><span>{t('Category:')}</span></dt><dd style={{ margin: 0 }}>{product.categoryName}</dd>
            </div>
          )}
          {product.rating && (
            <div className="row" style={{ gap: 8 }}>
              <dt><span>{t('Stated rating:')}</span></dt><dd style={{ margin: 0 }}>{product.rating}</dd>
            </div>
          )}
        </dl>
      </div>
      {/* The phone's sticky "Add" bar was taken off on request (Nov 2026):
          pressed before a size was chosen it only showed an error up at the
          size buttons, out of sight, so it looked as if it did nothing. */}
    </div>
  );
}
