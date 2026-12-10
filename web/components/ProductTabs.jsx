'use client';

import { useEffect, useState } from 'react';
import Icon from './Icon';
import ProductReviews from './ProductReviews';
import { useT } from '../lib/i18n/client';
import { useShortMoney } from './DeliveryChoice';
import { shippingRules } from '../lib/shipping';

export default function ProductTabs({ product, sizeChart, shipping }) {
  const t = useT();
  const format = useShortMoney();
  const rules = shippingRules(shipping);
  /* Only shown where it means something: a one-size product does not need a
     size chart, and an empty content block should not produce an empty tab. */
  const hasChart = !!sizeChart?.rows?.length && product.sizes?.length > 1;

  /* The approved reviews, fetched in the browser so one the admin has just
     approved shows at once, without waiting for the page to be rebuilt. */
  const [reviews, setReviews] = useState(null);
  useEffect(() => {
    let live = true;
    fetch(`/api/products/${product.slug}/reviews`)
      .then(r => (r.ok ? r.json() : null))
      .then(d => { if (live) setReviews(d || { count: 0, average: 0, distribution: [0, 0, 0, 0, 0], items: [] }); })
      .catch(() => { if (live) setReviews({ count: 0, average: 0, distribution: [0, 0, 0, 0, 0], items: [] }); });
    return () => { live = false; };
  }, [product.slug]);

  const tabs = [
    product.description?.length && ['description', t('Description')],
    ['reviews', reviews?.count ? t('Reviews ({count})', { count: reviews.count }) : t('Reviews')],
    product.features?.length && ['features', t('Features')],
    product.specs?.length && ['specs', t('Specifications')],
    hasChart && ['sizing', t(sizeChart.heading || 'Size chart')],
    ['shipping', t('Shipping & returns')],
  ].filter(Boolean);

  const [active, setActive] = useState(tabs[0][0]);

  /* One body per section, shown two ways: tabs on a computer, and on a phone
     a list of rows that each open on a tap -- a row of tabs does not fit a
     phone, and the rows let someone open only what they want to read. */
  const body = id => (
    <>
      {id === 'description' && (
        <div className="ptabs__prose" style={{ maxWidth: '78ch' }}>
          {product.description.map((para, i) => <p key={i} className="lead">{para}</p>)}
        </div>
      )}

      {id === 'reviews' && <ProductReviews product={product} data={reviews} />}

      {id === 'features' && (
        <ul className="feature-list" style={{ maxWidth: '68ch' }}>
          {product.features.map(f => (
            <li key={f}><Icon name="check" size={16} />{f}</li>
          ))}
        </ul>
      )}

      {id === 'specs' && (
        <table className="spec-table" style={{ maxWidth: 680 }}>
          <tbody>
            {product.specs.map(([label, value]) => (
              <tr key={label}><th scope="row">{label}</th><td>{value}</td></tr>
            ))}
          </tbody>
        </table>
      )}

      {id === 'sizing' && hasChart && (
        <div className="sizechart">
          <div className="sizechart__scroll">
            <table>
              <thead>
                <tr>{sizeChart.columns.map(c => <th key={c} scope="col">{c}</th>)}</tr>
              </thead>
              <tbody>
                {sizeChart.rows
                  /* only the sizes this garment is actually made in */
                  .filter(r => product.sizes.includes(r[0]))
                  .map(r => (
                    <tr key={r[0]}>
                      <th scope="row">{r[0]}</th>
                      {r.slice(1).map((cell, i) => <td key={i}>{cell}</td>)}
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
          {sizeChart.note && <p className="sizechart__note">{sizeChart.note}</p>}
        </div>
      )}

      {id === 'shipping' && (
        <div className="ptabs__prose" style={{ maxWidth: '72ch' }}>
          <p className="lead">
            {t('In-stock orders are processed within two business days from our New York warehouse, Monday to Friday. Regular delivery takes five to seven business days and costs {cost}, or nothing on orders of {amount} or more.', { cost: format(rules.standard), amount: format(rules.freeThreshold) })}
            {' '}{t('Need it sooner? Choose urgent delivery, within 2 business days, for {amount} more per item.', { amount: format(rules.urgentPerItem) })}
          </p>
          <p className="lead">
            {t('You have 30 days from shipment to return anything unworn and unwashed, with a free prepaid label. If a size is wrong, return it and reorder, or contact us and we will arrange the swap. Custom sizes are made to your measurements, so they cannot be returned.')}
          </p>
        </div>
      )}
    </>
  );

  return (
    <>
      {/* computers: tabs */}
      <div className="tabs ptabs-desk" role="tablist" aria-label={t('Product information')}>
        {tabs.map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            id={`tab-${id}`}
            aria-selected={active === id}
            aria-controls={`panel-${id}`}
            onClick={() => setActive(id)}
          >
            {label}
          </button>
        ))}
      </div>

      {/* keyed on the active tab so React replaces the node and the
          cross-fade replays on every switch, rather than only the first */}
      <div key={active} role="tabpanel" id={`panel-${active}`} aria-labelledby={`tab-${active}`}
           className="wrap--narrow ptabs-desk" style={{ marginInline: 0 }}>
        {body(active)}
      </div>

      {/* phones: every section a row with a chevron, all closed to start */}
      <div className="ptabs-acc">
        {tabs.map(([id, label]) => (
          <details key={id} className="ptabs-acc__item" id={id === 'reviews' ? 'acc-reviews' : undefined}>
            <summary>
              <span>{id === 'reviews' ? t('Reviews') : label}</span>
              {/* the score on the closed row, as "4.6 ★ (8)" */}
              {id === 'reviews' && reviews?.count > 0 && (
                <span className="ptabs-acc__score">
                  {reviews.average.toFixed(1)} <Icon name="star" size={13} filled stroke={0} /> ({reviews.count})
                </span>
              )}
              <Icon name="chevron" size={16} stroke={2} />
            </summary>
            <div className="ptabs-acc__body">{body(id)}</div>
          </details>
        ))}
      </div>
    </>
  );
}
