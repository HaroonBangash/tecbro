'use client';

import { useState } from 'react';
import Icon from './Icon';

export default function ProductTabs({ product, sizeChart }) {
  /* Only shown where it means something: a one-size product does not need a
     size chart, and an empty content block should not produce an empty tab. */
  const hasChart = !!sizeChart?.rows?.length && product.sizes?.length > 1;

  const tabs = [
    product.description?.length && ['description', 'Description'],
    product.features?.length && ['features', 'Features'],
    product.specs?.length && ['specs', 'Specifications'],
    hasChart && ['sizing', sizeChart.heading || 'Size chart'],
    ['shipping', 'Shipping & returns'],
  ].filter(Boolean);

  const [active, setActive] = useState(tabs[0][0]);

  return (
    <>
      <div className="tabs" role="tablist" aria-label="Product information">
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
      <div key={active} role="tabpanel" id={`panel-${active}`} aria-labelledby={`tab-${active}`} className="wrap--narrow" style={{ marginInline: 0 }}>
        {active === 'description' && (
          <div style={{ maxWidth: '78ch' }}>
            {product.description.map((para, i) => <p key={i} className="lead">{para}</p>)}
          </div>
        )}

        {active === 'features' && (
          <ul className="feature-list" style={{ maxWidth: '68ch' }}>
            {product.features.map(f => (
              <li key={f}><Icon name="check" size={16} />{f}</li>
            ))}
          </ul>
        )}

        {active === 'specs' && (
          <table className="spec-table" style={{ maxWidth: 680 }}>
            <tbody>
              {product.specs.map(([label, value]) => (
                <tr key={label}><th scope="row">{label}</th><td>{value}</td></tr>
              ))}
            </tbody>
          </table>
        )}

        {active === 'sizing' && hasChart && (
          <div className="sizechart">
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
            {sizeChart.note && <p className="sizechart__note">{sizeChart.note}</p>}
          </div>
        )}

        {active === 'shipping' && (
          <div style={{ maxWidth: '72ch' }}>
            <p className="lead">
              In-stock orders are processed within two business days from our New York warehouse,
              Monday to Friday. Standard shipping is free on every order to the continental US and
              typically takes five to seven business days.
            </p>
            <p className="lead">
              You have 30 days from shipment to return anything unworn and unwashed, with a free
              prepaid label. If a size is wrong, return it and reorder, or contact us and we will
              arrange the swap. Custom sizes are made to your measurements, so they cannot be
              returned.
            </p>
          </div>
        )}
      </div>
    </>
  );
}
