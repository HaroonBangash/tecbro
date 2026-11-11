'use client';

/**
 * The Quick View dialog: buy a product without leaving the listing.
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
          <Icon name="close" size={18} />
        </button>

        <div className="qv__media">
          <div className="qv__stage">
            <Image
              src={imageUrl(image)}
              alt={product.title}
              width={700} height={700}
              sizes="(max-width: 860px) 90vw, 420px"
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
                  <Image src={imageUrl(img)} alt="" width={68} height={68} />
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="qv__info">
          {product.categoryName && <p className="pdp__cat">{product.categoryName}</p>}
          <h2 className="h-lg qv__title">{product.title}</h2>
          {/* the chosen size's own code once there is one, the product's before */}
          <span className="sku">SKU {pick.chosen?.sku || product.sku}</span>
          <p className="pdp__price">
            {pick.chosen ? <Money usd={pick.chosen.price} /> : <MoneyRange min={product.minPrice} max={product.maxPrice} />}
          </p>
          {product.tagline && <p className="pdp__tagline">{product.tagline}</p>}

          <hr className="pdp__rule" />

          {pick.needsSize && (
            <>
              <p className="pdp__label">{t('Size')}</p>
              <div className="swatches">
                {pick.sizes.map(s => (
                  <button
                    key={s} type="button" className="swatch"
                    aria-pressed={pick.size === s}
                    disabled={!pick.sizeAvailable(s)}
                    onClick={() => pick.pickSize(s)}
                  >{s}</button>
                ))}
              </div>
            </>
          )}

          {pick.needsColor && (
            <>
              <p className="pdp__label">{t('Colour')}</p>
              <div className="swatches">
                {pick.colors.map(c => (
                  <button
                    key={c.name} type="button" className="swatch"
                    aria-pressed={pick.color === c.name}
                    disabled={!pick.colorAvailable(c.name)}
                    onClick={() => pick.pickColor(c.name)}
                  >{t(c.name)}</button>
                ))}
              </div>
            </>
          )}

          <div className="pdp__buy qv__buy">
            <div className="qty">
              <button type="button" onClick={() => pick.setQuantity(q => Math.max(1, q - 1))} aria-label={t('Decrease quantity')}>
                <Icon name="minus" size={16} />
              </button>
              <input
                type="number" min="1" max="99" value={pick.quantity}
                onChange={e => pick.setQuantity(Math.max(1, Math.min(99, Number(e.target.value) || 1)))}
                aria-label={t('Quantity')}
              />
              <button type="button" onClick={() => pick.setQuantity(q => Math.min(99, q + 1))} aria-label={t('Increase quantity')}>
                <Icon name="plus" size={16} />
              </button>
            </div>
            <button type="button" className="btn" onClick={onAdd} disabled={!product.inStock}>
              {product.inStock ? t('Add to basket') : t('Out of stock')}
              <Icon name="arrow" size={16} />
            </button>
          </div>

          {pick.error && <p className="pdp__stock pdp__stock--out" role="alert">{pick.error}</p>}

          <div className="qv__links">
            <button
              type="button"
              className={`linkish${inWishlist(product.id) ? ' is-on' : ''}`}
              onClick={() => toggleWishlist(product.id, product.title)}
            >
              <Icon name="heart" size={16} filled={inWishlist(product.id)} />
              {inWishlist(product.id) ? t('In your wishlist') : t('Add to wishlist')}
            </button>
            <Link href={`/product/${product.slug}`} className="linkish" onClick={onClose}>
              {t('Full details')}
              <Icon name="chevron" size={16} />
            </Link>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
