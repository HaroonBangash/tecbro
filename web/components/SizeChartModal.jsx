'use client';

import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import Link from '../lib/i18n/Link';
import Icon from './Icon';
import { lockScroll, unlockScroll } from '../lib/scroll-lock';
import { useT } from '../lib/i18n/client';

/**
 * The size chart, as a dialog on the product page.
 *
 * The same table as the Sizing tab further down, in front of the size buttons
 * rather than below the fold -- the moment someone needs it is the moment they
 * are deciding between an L and an XL, and that is here.
 *
 * Only the sizes this garment is made in. The chart in the content block runs
 * XS to 5XL for every product; showing a row for a size that cannot be bought
 * invites someone to measure themselves into a size that does not exist.
 *
 * The note is not decoration. These are general US workwear measurements, not
 * this garment's own, and anyone sizing a crew off them needs to know that
 * before they order twenty.
 */
export default function SizeChartModal({ product, chart, onClose }) {
  const panel = useRef(null);
  const t = useT();

  useEffect(() => {
    const onKey = e => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    // the page behind must not scroll; lockScroll also stops Lenis, which
    // hiding body overflow alone does not
    lockScroll();
    return () => {
      document.removeEventListener('keydown', onKey);
      unlockScroll();
    };
  }, [onClose]);

  // take focus off the button that opened this, so a keyboard user follows it
  useEffect(() => { panel.current?.focus(); }, []);

  const rows = (chart.rows || []).filter(r => !product.sizes?.length || product.sizes.includes(r[0]));

  return createPortal(
    <div
      className="szm"
      role="presentation"
      onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div
        ref={panel}
        className="szm__panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="szm-title"
        tabIndex={-1}
      >
        <header className="szm__head">
          <div>
            <h2 className="h-card" id="szm-title">{t(chart.heading || 'Size chart')}</h2>
            <p className="szm__for">{product.title}</p>
          </div>
          <button type="button" className="szm__close" onClick={onClose} aria-label={t('Close the size chart')}>
            <Icon name="close" size={18} />
          </button>
        </header>

        <div className="szm__body">
          <div className="sizechart">
            <div className="sizechart__scroll">
              <table>
                <thead>
                  <tr>{(chart.columns || []).map(c => <th key={c} scope="col">{c}</th>)}</tr>
                </thead>
                <tbody>
                  {rows.map(r => (
                    <tr key={r[0]}>
                      <th scope="row">{r[0]}</th>
                      {r.slice(1).map((cell, i) => <td key={i}>{cell}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {chart.note && <p className="sizechart__note">{chart.note}</p>}
            {product.slug && (
              <Link href={`/size-guide?product=${product.slug}`} className="link-arrow szm__advisor" onClick={onClose}>
                {t('Find my size')}<Icon name="arrow" size={14} />
              </Link>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
