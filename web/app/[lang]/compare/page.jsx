'use client';

import Image from 'next/image';
import Link from '../../../lib/i18n/Link';
import Icon from '../../../components/Icon';
import { useShortlist } from '../../../lib/shortlist';
import { useProductsByIds } from '../../../lib/useProductsByIds';
import { imageUrl, priceRange } from '../../../lib/format';
import SubpageHead from '../../../components/SubpageHead';
import { useT } from '../../../lib/i18n/client';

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
  const t = useT();
  const { ready, compare, removeCompare, clearCompare } = useShortlist();
  const { items, loading } = useProductsByIds(compare);

  const rows = specRows(items);

  return (
    <>
      <SubpageHead crumbs={[{ label: t('Compare') }]} title={t('Compare')}
                   note={t('The specifications that differ, lined up next to each other.')} />

      <section className="section">
        <div className="wrap">
          {!ready || loading ? (
            <p className="muted">{t('Loading…')}</p>
          ) : !items.length ? (
            <div className="empty">
              <Icon name="compare" size={40} />
              <h2 className="h-mid">{t('Nothing to compare yet')}</h2>
              <p>{t('Add two or more products with the compare button on any card.')}</p>
              <Link href="/shop" className="btn">{t('Browse the shop')}<Icon name="arrow" size={16} /></Link>
            </div>
          ) : (
            <>
              <div className="listbar">
                <p className="muted">
                  {items.length === 1 ? t('Comparing 1 product') : t('Comparing {count} products', { count: items.length })}
                </p>
                <button type="button" className="linkish" onClick={clearCompare}>{t('Clear all')}</button>
              </div>

              <div className="ctable__scroll">
                <table className="ctable">
                  <caption className="sr-only">{t('Product comparison')}</caption>
                  <thead>
                    <tr>
                      <th scope="row">{t('Product')}</th>
                      {items.map(p => (
                        <td key={p.id}>
                          <div className="ctable__head">
                            <button
                              type="button"
                              className="ctable__drop"
                              onClick={() => removeCompare(p.id)}
                              aria-label={t('Remove {name} from compare', { name: p.title })}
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
                      <th scope="row">{t('Price')}</th>
                      {items.map(p => <td key={p.id}><b>{priceRange(p.minPrice, p.maxPrice)}</b></td>)}
                    </tr>
                    <tr>
                      <th scope="row">{t('Availability')}</th>
                      {items.map(p => (
                        <td key={p.id} className={p.inStock ? 'is-yes' : 'is-no'}>
                          {p.inStock ? t('In stock') : t('Out of stock')}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <th scope="row">{t('Category')}</th>
                      {items.map(p => <td key={p.id}>{p.categoryName || '—'}</td>)}
                    </tr>
                    <tr>
                      <th scope="row">{t('Sizes')}</th>
                      {items.map(p => <td key={p.id}>{p.sizes?.join(', ') || '—'}</td>)}
                    </tr>
                    <tr>
                      <th scope="row">{t('Colours')}</th>
                      {items.map(p => <td key={p.id}>{p.colors?.map(c => t(c.name)).join(', ') || '—'}</td>)}
                    </tr>
                    {rows.map(row => (
                      <tr key={row.key}>
                        <th scope="row">{row.key}</th>
                        {row.values.map((v, i) => <td key={items[i].id}>{v}</td>)}
                      </tr>
                    ))}
                    <tr>
                      <th scope="row"><span className="sr-only">{t('Actions')}</span></th>
                      {items.map(p => (
                        <td key={p.id}>
                          <Link href={`/product/${p.slug}`} className="btn btn--sm">
                            {t('View')}<Icon name="arrow" size={15} />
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
