'use client';

import Image from 'next/image';
import Link from 'next/link';
import Icon from '../../../components/Icon';
import { useShortlist } from '../../../lib/shortlist';
import { useProductsByIds } from '../../../lib/useProductsByIds';
import { imageUrl, priceRange } from '../../../lib/format';
import Parallax from '../../../components/motion/Parallax';

/**
 * Side-by-side comparison.
 *
 * The rows are built from the union of every chosen product's own spec keys
 * rather than a fixed list, so comparing two jackets shows jacket specs and
 * comparing gloves shows glove specs. A product missing a row gets an em dash,
 * which is information too.
 */
function specRows(items) {
  const keys = [];
  for (const p of items) {
    for (const [key] of p.specs || []) if (!keys.includes(key)) keys.push(key);
  }
  return keys.map(key => ({
    key,
    values: items.map(p => (p.specs || []).find(([k]) => k === key)?.[1] || '—'),
  }));
}

export default function ComparePage() {
  const { ready, compare, removeCompare, clearCompare } = useShortlist();
  const { items, loading } = useProductsByIds(compare);

  const rows = specRows(items);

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
              <li>Compare</li>
            </ul>
            <h1 className="h-hero">Compare</h1>
          </div>
          <div className="page-head__foot">
            <p className="lead page-head__blurb">
              The specifications that differ, lined up next to each other.
            </p>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          {!ready || loading ? (
            <p className="muted">Loading…</p>
          ) : !items.length ? (
            <div className="empty">
              <Icon name="compare" size={40} />
              <h2 className="h-mid">Nothing to compare yet</h2>
              <p>Add two or more products with the compare button on any card.</p>
              <Link href="/shop" className="btn">Browse the shop<Icon name="arrow" size={16} /></Link>
            </div>
          ) : (
            <>
              <div className="listbar">
                <p className="muted">
                  Comparing {items.length} {items.length === 1 ? 'product' : 'products'}
                </p>
                <button type="button" className="linkish" onClick={clearCompare}>Clear all</button>
              </div>

              <div className="ctable__scroll">
                <table className="ctable">
                  <caption className="sr-only">Product comparison</caption>
                  <thead>
                    <tr>
                      <th scope="row">Product</th>
                      {items.map(p => (
                        <td key={p.id}>
                          <div className="ctable__head">
                            <button
                              type="button"
                              className="ctable__drop"
                              onClick={() => removeCompare(p.id)}
                              aria-label={`Remove ${p.title} from compare`}
                            >
                              <Icon name="close" size={14} />
                            </button>
                            <Link href={`/product/${p.slug}`}>
                              <Image src={imageUrl(p.images[0])} alt={p.title} width={220} height={220} />
                              <strong>{p.title}</strong>
                              {p.sku && <span className="sku">SKU {p.sku}</span>}
                            </Link>
                          </div>
                        </td>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <th scope="row">Price</th>
                      {items.map(p => <td key={p.id}><b>{priceRange(p.minPrice, p.maxPrice)}</b></td>)}
                    </tr>
                    <tr>
                      <th scope="row">Availability</th>
                      {items.map(p => (
                        <td key={p.id} className={p.inStock ? 'is-yes' : 'is-no'}>
                          {p.inStock ? 'In stock' : 'Out of stock'}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <th scope="row">Category</th>
                      {items.map(p => <td key={p.id}>{p.categoryName || '—'}</td>)}
                    </tr>
                    <tr>
                      <th scope="row">Sizes</th>
                      {items.map(p => <td key={p.id}>{p.sizes?.join(', ') || '—'}</td>)}
                    </tr>
                    <tr>
                      <th scope="row">Colours</th>
                      {items.map(p => <td key={p.id}>{p.colors?.map(c => c.name).join(', ') || '—'}</td>)}
                    </tr>
                    {rows.map(row => (
                      <tr key={row.key}>
                        <th scope="row">{row.key}</th>
                        {row.values.map((v, i) => <td key={items[i].id}>{v}</td>)}
                      </tr>
                    ))}
                    <tr>
                      <th scope="row"><span className="sr-only">Actions</span></th>
                      {items.map(p => (
                        <td key={p.id}>
                          <Link href={`/product/${p.slug}`} className="btn btn--sm">
                            View<Icon name="arrow" size={15} />
                          </Link>
                        </td>
                      ))}
                    </tr>
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      </section>
    </>
  );
}
