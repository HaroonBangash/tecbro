'use client';

import Link from 'next/link';
import ProductCard from '../../../components/ProductCard';
import Icon from '../../../components/Icon';
import { useShortlist } from '../../../lib/shortlist';
import { useProductsByIds } from '../../../lib/useProductsByIds';
import SubpageHead from '../../../components/SubpageHead';

/**
 * The wishlist lives entirely in the visitor's browser, so this page has to be
 * a client component -- there is nothing on the server to render it from, and
 * pre-rendering someone else's wishlist is not a thing that exists.
 */
export default function WishlistPage() {
  const { ready, wishlist, clearWishlist } = useShortlist();
  const { items, loading } = useProductsByIds(wishlist);

  return (
    <>
      <SubpageHead crumbs={[{ label: 'Wishlist' }]} title="Wishlist"
                   count={ready && !loading ? items.length : null} />

      <section className="section">
        <div className="wrap">
          {/* `ready` is false until localStorage has been read; showing "empty"
              before then makes a full wishlist flash as empty on every load. */}
          {!ready || loading ? (
            <p className="muted">Loading your wishlist…</p>
          ) : !items.length ? (
            <div className="empty">
              <Icon name="heart" size={40} />
              <h2 className="h-mid">Nothing saved yet</h2>
              <p>Tap the heart on any product to keep it here for later.</p>
              <Link href="/shop" className="btn">Browse the shop<Icon name="arrow" size={16} /></Link>
            </div>
          ) : (
            <>
              <div className="listbar">
                <p className="muted">
                  {items.length} saved {items.length === 1 ? 'product' : 'products'}
                </p>
                <button type="button" className="linkish" onClick={clearWishlist}>Clear wishlist</button>
              </div>
              <div className="shop-grid">
                {items.map(p => <ProductCard key={p.id} product={p} />)}
              </div>
            </>
          )}
        </div>
      </section>
    </>
  );
}
