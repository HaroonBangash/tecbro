'use client';

/**
 * The Quick View dialog: buy a product without leaving the listing.
 *
 * Laid out after the shop's reference (Nov 2026): the photo large on a
 * light grey half with the thumbnails at its foot, and on the white half the
 * category, the name, the price, the line about it, the sizes as a grid of
 * plain boxes and one wide black button. The quantity is set in the basket
 * (one here); the wishlist and the full product page are small links under
 * the button.
 *
 * Rendered into a portal on <body> because cards live inside carousels that
 * clip their overflow -- a modal drawn in place would be cut off at the rail's
 * edge. The variant logic is the shared hook, so this can never accept a
 * combination the product page would refuse.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Image from 'next/image';
import Link from '../lib/i18n/Link';
import Icon from './Icon';
import { useVariantPicker } from '../lib/variants';
import { useShortlist } from '../lib/shortlist';
import { lockScroll, unlockScroll } from '../lib/scroll-lock';
import { imageUrl } from '../lib/format';
import { Money, MoneyRange } from '../lib/currency';
import { useT } from '../lib/i18n/client';

export default function QuickView({ product, closing = false, onClose }) {
  const t = useT();
  const [shown, setShown] = useState(0);
  const panelRef = useRef(null);
  const pick = useVariantPicker(product);
  const { inWishlist, toggleWishlist } = useShortlist();


  // Escape closes, and the page behind must not scroll while this is open.
  // lockScroll also stops Lenis: hiding body overflow alone does not, so the
  // page would keep gliding along behind the dialog.
  useEffect(() => {
    const onKey = e => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    lockScroll();
    return () => {
      document.removeEventListener('keydown', onKey);
      unlockScroll();
    };
  }, [onClose]);

  // Move focus into the dialog so a keyboard user is not left behind on the card.
  useEffect(() => { panelRef.current?.focus(); }, []);

  const onAdd = useCallback(() => { if (pick.addToCart()) onClose(); }, [pick, onClose]);

  const image = product.images[shown] || product.images[0];

  return createPortal(
    <div
      className={`qv${closing ? ' is-closing' : ''}`}
      role="presentation"
      onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div
        ref={panelRef}
        className="qv__panel"
        role="dialog"
        aria-modal="true"
        aria-label={t('Quick view: {name}', { name: product.title })}
        tabIndex={-1}
      >
        <button type="button" className="qv__close" onClick={onClose} aria-label={t('Close quick view')}>
          <Icon name="close" size={16} />
        </button>

        <div className="qv__media">
          <div className="qv__stage">
            <Image
              src={imageUrl(image)}
              alt={product.title}
              width={900} height={900}
              sizes="(max-width: 860px) 90vw, 560px"
              quality={90}
            />
          </div>
          {product.images.length > 1 && (
            <div className="qv__thumbs">
              {product.images.slice(0, 5).map((img, i) => (
                <button
                  key={img}
                  type="button"
                  onClick={() => setShown(i)}
                  aria-current={i === shown ? 'true' : undefined}
                  aria-label={t('View image {n}', { n: i + 1 })}
                >
                  <Image src={imageUrl(img)} alt="" width={128} height={128} />
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="qv__info">
          {product.categoryName && <p className="qv__cat">{product.categoryName}</p>}
          <h2 className="qv__title">{product.title}</h2>
          {/* the price, and beside it the chosen size's own code once there
              is one, the product's before */}
          <p className="qv__price">
            <span>{pick.chosen ? <Money usd={pick.chosen.price} /> : <MoneyRange min={product.minPrice} max={product.maxPrice} />}</span>
            <span className="qv__sku">SKU {pick.chosen?.sku || product.sku}</span>
          </p>
          {product.tagline && <p className="qv__tagline">{product.tagline}</p>}

          {pick.needsSize && (
            <div className="qv__opts" role="group" aria-label={t('Size')}>
              {pick.sizes.map(s => (
                <button
                  key={s} type="button" className="qv__opt"
                  aria-pressed={pick.size === s}
                  disabled={!pick.sizeAvailable(s)}
                  onClick={() => pick.pickSize(s)}
                >{s}</button>
              ))}
            </div>
          )}

          {pick.needsColor && (
            <div className="qv__opts" role="group" aria-label={t('Colour')}>
              {pick.colors.map(c => (
                <button
                  key={c.name} type="button" className="qv__opt"
                  aria-pressed={pick.color === c.name}
                  disabled={!pick.colorAvailable(c.name)}
                  onClick={() => pick.pickColor(c.name)}
                >{t(c.name)}</button>
              ))}
            </div>
          )}

          <button type="button" className="qv__add" onClick={onAdd} disabled={!product.inStock}>
            {product.inStock ? t('Add to basket') : t('Out of stock')}
          </button>

          {pick.error && <p className="pdp__stock pdp__stock--out" role="alert">{pick.error}</p>}

          <div className="qv__links">
            <button
              type="button"
              className={`qv__link${inWishlist(product.id) ? ' is-on' : ''}`}
              onClick={() => toggleWishlist(product.id, product.title)}
            >
              <Icon name="heart" size={15} filled={inWishlist(product.id)} />
              {inWishlist(product.id) ? t('In your wishlist') : t('Add to wishlist')}
            </button>
            <Link href={`/product/${product.slug}`} className="qv__link" onClick={onClose}>
              {t('Full details')}
              <Icon name="chevron" size={15} />
            </Link>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
