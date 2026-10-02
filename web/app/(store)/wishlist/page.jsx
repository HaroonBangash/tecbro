'use client';

import Image from 'next/image';
import Link from 'next/link';
import ProductCard from '../../../components/ProductCard';
import Icon from '../../../components/Icon';
import { useShortlist } from '../../../lib/shortlist';
import { useProductsByIds } from '../../../lib/useProductsByIds';
import { imageUrl } from '../../../lib/format';
import Parallax from '../../../components/motion/Parallax';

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
      <section className="page-head" data-header-theme="dark">
        {/* The banner drifts against the scroll -- the only large image on
              these pages, and the flattest thing about them. */}
        <Parallax className="page-head__bg" speed={0.14}>
          <Image src={imageUrl('art/page-banner.jpg')} alt="" fill priority sizes="100vw" />
        </Parallax>
        <div className="wrap page-head__inner">
          <div className="page-head__top">
            <ul className="crumbs">
              <li><Link href="/">Home page</Link></li>
              <li aria-hidden="true">/</li>
              <li>Wishlist</li>
            </ul>
            <h1 className="h-hero">Wishlist</h1>
          </div>
          <div className="page-head__foot">
            <p className="lead page-head__blurb">
              Everything you have saved for later, kept on this device.
            </p>
          </div>
        </div>
      </section>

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
