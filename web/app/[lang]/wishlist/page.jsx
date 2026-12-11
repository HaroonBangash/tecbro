'use client';

import Image from 'next/image';
import Link from '../../../lib/i18n/Link';
import { imageUrl } from '../../../lib/format';
import { Money } from '../../../lib/currency';
import ProductCard from '../../../components/ProductCard';
import Icon from '../../../components/Icon';
import { useShortlist } from '../../../lib/shortlist';
import { useProductsByIds } from '../../../lib/useProductsByIds';
import SubpageHead from '../../../components/SubpageHead';
import { useT } from '../../../lib/i18n/client';

/**
 * The wishlist lives entirely in the visitor's browser, so this page has to be
 * a client component -- there is nothing on the server to render it from, and
 * pre-rendering someone else's wishlist is not a thing that exists.
 */
export default function WishlistPage() {
  const t = useT();
  const { ready, wishlist, clearWishlist, toggleWishlist } = useShortlist();
  const { items, loading } = useProductsByIds(wishlist);

  return (
    <>
      <SubpageHead crumbs={[{ label: t('Wishlist') }]} title={t('Wishlist')}
                   />

      <section className="section">
        <div className="wrap">
          {/* `ready` is false until localStorage has been read; showing "empty"
              before then makes a full wishlist flash as empty on every load. */}
          {!ready || loading ? (
            <p className="muted">{t('Loading your wishlist…')}</p>
          ) : !items.length ? (
            <div className="empty">
              <Icon name="heart" size={40} />
              <h2 className="h-mid">{t('Nothing saved yet')}</h2>
              <p>{t('Tap the heart on any product to keep it here for later.')}</p>
              <Link href="/shop" className="btn">{t('Browse the shop')}<Icon name="arrow" size={16} /></Link>
            </div>
          ) : (
            <>
              <div className="listbar">
                <p className="muted">
                  {items.length === 1 ? t('1 saved product') : t('{count} saved products', { count: items.length })}
                </p>
                <button type="button" className="linkish" onClick={clearWishlist}>{t('Clear wishlist')}</button>
              </div>
              {/* a computer: the shop's cards. A phone: a tidy list, one saved
                  product a row (photo, name, price, view, remove) -- a full
                  card each was a screen tall (Dec 2026) */}
              <div className="shop-grid wish-grid">
                {items.map(p => <ProductCard key={p.id} product={p} />)}
              </div>
              <ul className="wish-rows">
                {items.map(p => {
                  const reduced = p.salePercent > 0 && p.saleMinPrice > 0;
                  return (
                    <li key={p.id} className="wish-row">
                      <Link href={`/product/${p.slug}`} className="wish-row__photo" aria-label={p.title}>
                        <Image src={imageUrl(p.images?.[0])} alt="" width={240} height={300} sizes="110px" />
                        {reduced && <span className="wish-row__off">−{p.salePercent}%</span>}
                      </Link>
                      <div className="wish-row__body">
                        {p.categoryName && <p className="wish-row__cat">{p.categoryName}</p>}
                        <h2 className="wish-row__title"><Link href={`/product/${p.slug}`}>{p.title}</Link></h2>
                        <p className="wish-row__price">
                          {reduced
                            ? <><b className="is-sale"><Money usd={p.saleMinPrice} /></b> <s><Money usd={p.minPrice} /></s></>
                            : <b><Money usd={p.minPrice} /></b>}
                          {p.inStock === false && <span className="wish-row__out">{t('Out of stock')}</span>}
                        </p>
                        <Link href={`/product/${p.slug}`} className="wish-row__view">{t('View product')}<Icon name="arrow" size={14} /></Link>
                      </div>
                      <button type="button" className="wish-row__remove" onClick={() => toggleWishlist(p.id, p.title)}
                              aria-label={t('Remove from wishlist')} title={t('Remove from wishlist')}>
                        <Icon name="close" size={16} />
                      </button>
                    </li>
                  );
                })}
              </ul>
              <p className="wish-more"><Link href="/shop" className="btn btn--ghost">{t('Continue shopping')}<Icon name="arrow" size={16} /></Link></p>
            </>
          )}
        </div>
      </section>
    </>
  );
}
