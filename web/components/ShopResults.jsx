'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import ShopToolbar from './ShopToolbar';
import ProductCard from './ProductCard';
import Reveal from './Reveal';
import Icon from './Icon';
import StarRating from './StarRating';
import { imageUrl, priceRange } from '../lib/format';

/**
 * The archive body: toolbar, grid or list, pagination. Client-side only because
 * the grid/list toggle is local state; the products themselves are rendered on
 * the server and passed in.
 */
export default function ShopResults({ items, count, sort, show, page, pages, basePath, query = {} }) {
  const [view, setView] = useState('grid');

  // remember the layout choice, the way the template's own toggle does
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem('tecbro.shopView');
      if (saved === 'list' || saved === 'grid') setView(saved);
    } catch { /* storage unavailable */ }
  }, []);

  const choose = next => {
    setView(next);
    try { window.localStorage.setItem('tecbro.shopView', next); } catch { /* ignore */ }
  };

  const pageHref = n => ({
    pathname: basePath,
    query: { ...query, ...(n > 1 ? { page: n } : {}) },
  });

  return (
    <>
      <ShopToolbar count={count} view={view} onView={choose} sort={sort} show={show} />

      {view === 'grid' ? (
        <div className="shop-grid">
          {items.map((p, i) => (
            <Reveal key={p.id} delay={Math.min(i, 7) * 50}>
              <ProductCard product={p} priority={i < 3} />
            </Reveal>
          ))}
        </div>
      ) : (
        <div className="shop-list">
          {items.map((p, i) => (
            <Reveal key={p.id} delay={Math.min(i, 7) * 40}>
              <article className="lcard">
                <Link href={`/product/${p.slug}`} className="lcard__media">
                  <Image src={imageUrl(p.images[0])} alt={p.title} width={400} height={400}
                         sizes="(max-width: 767px) 40vw, 260px" />
                </Link>
                <div className="lcard__body">
                  <div className="pcard__meta">
                    {p.categoryName && <p className="pcard__cat">{p.categoryName}</p>}
                    <StarRating slug={p.slug} />
                  </div>
                  <h3 className="h-card"><Link href={`/product/${p.slug}`}>{p.title}</Link></h3>
                  {p.sku && <span className="sku">SKU {p.sku}</span>}
                  <p className="pcard__price">{priceRange(p.minPrice, p.maxPrice)}</p>
                  {p.tagline && <p className="lcard__blurb">{p.tagline}</p>}
                  <Link href={`/product/${p.slug}`} className="btn btn--sm">
                    View product<Icon name="arrow" size={15} />
                  </Link>
                </div>
              </article>
            </Reveal>
          ))}
        </div>
      )}

      {pages > 1 && (
        <nav className="pagination" aria-label="Pages">
          {Array.from({ length: pages }, (_, n) => n + 1).map(n => (
            n === page
              ? <span key={n} aria-current="page">{n}</span>
              : <Link key={n} href={pageHref(n)}>{n}</Link>
          ))}
        </nav>
      )}
    </>
  );
}
