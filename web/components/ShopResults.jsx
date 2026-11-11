'use client';

import Link from '../lib/i18n/Link';
import Image from 'next/image';
import { useShopView } from './ShopView';
import ProductCard from './ProductCard';
import Reveal from './Reveal';
import Icon from './Icon';
import StarRating from './StarRating';
import { imageUrl, priceRange } from '../lib/format';
import { useT } from '../lib/i18n/client';

/**
 * The archive body: grid or list, then pagination. Client-side only because
 * the grid/list choice is client state (ShopView, shared with the toolbar
 * above); the products themselves are rendered on the server and passed in.
 */
export default function ShopResults({ items, page, pages, basePath, query = {} }) {
  const t = useT();
  const [view] = useShopView();

  const pageHref = n => ({
    pathname: basePath,
    query: { ...query, ...(n > 1 ? { page: n } : {}) },
  });

  return (
    <>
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
                    {t('View product')}<Icon name="arrow" size={15} />
                  </Link>
                </div>
              </article>
            </Reveal>
          ))}
        </div>
      )}

      {pages > 1 && (
        <nav className="pagination" aria-label={t('Pages')}>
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
