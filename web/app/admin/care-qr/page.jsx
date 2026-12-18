'use client';

/**
 * Care QR codes (Dec 2026): a QR code for a product's hang tag or care label
 * that opens its care page on the website (app/[lang]/care/[slug]; the code
 * itself is made by server/src/care-qr.js).
 *
 * This is how a garment sold on Amazon can bring its buyer to tecbro.co
 * within Amazon's rules: product information printed on the product, not a
 * coupon or "order from our website" card in the parcel. The page shows a
 * sample tag, the downloads for the printer, and those rules.
 */
import { useEffect, useMemo, useState } from 'react';
import { api } from '../../../lib/admin';

const qrSrc = (slug, format = 'svg', download = false) =>
  `/api/admin/care-qr/${encodeURIComponent(slug)}?format=${format}${format === 'png' ? '&width=1200' : ''}${download ? '&download=1' : ''}`;

export default function AdminCareQr() {
  const [products, setProducts] = useState(null);
  const [error, setError] = useState('');
  const [slug, setSlug] = useState('');
  const [link, setLink] = useState('');

  useEffect(() => {
    api.products()
      .then(list => {
        const live = list.filter(p => p.published);
        setProducts(live);
        if (live[0]) setSlug(s => s || live[0].slug);
      })
      .catch(err => setError(err.message));
  }, []);

  useEffect(() => {
    if (!slug) return;
    setLink('');
    api.careQrLink(slug).then(d => setLink(d.url)).catch(() => setLink(''));
  }, [slug]);

  const product = useMemo(() => products?.find(p => p.slug === slug), [products, slug]);

  function printTag() {
    document.body.classList.add('qr-printing');
    const done = () => { document.body.classList.remove('qr-printing'); window.removeEventListener('afterprint', done); };
    window.addEventListener('afterprint', done);
    window.print();
  }

  if (error) return <div className="notice notice--error">{error}</div>;
  if (!products) return <p className="adm-muted">Loading…</p>;

  return (
    <>
      <div className="adm-head">
        <div>
          <h1>Care QR codes</h1>
          <p className="adm-muted adm-justify">
            A QR code for the hang tag or care label. Scanned, it opens the product&apos;s care page on tecbro.co:
            how to wash it, what it is made of, its size chart and where to get help. It is how a customer who
            bought on Amazon finds the website, within Amazon&apos;s rules.
          </p>
        </div>
      </div>

      <div className="adm-panel">
        <h2>Choose the product</h2>
        <label className="adm-field" style={{ maxWidth: 520, display: 'block' }}>
          <span className="adm-label">Product</span>
          <select className="adm-select" value={slug} onChange={e => setSlug(e.target.value)}>
            {products.map(p => <option key={p.slug} value={p.slug}>{p.title}</option>)}
          </select>
        </label>

        {product && (
          <div className="qr-maker">
            {/* the sample tag: what the printed hang tag could look like */}
            <div className="qr-tag" aria-label="Sample hang tag">
              <span className="qr-tag__hole" aria-hidden="true" />
              <img className="qr-tag__logo" src="/img/brand/tecbro-logo-bar-v2.png" alt="Tecbro" />
              <p className="qr-tag__eyebrow">Care &amp; fit</p>
              <img className="qr-tag__code" src={qrSrc(product.slug)} alt={`QR code for the care page of ${product.title}`} />
              <p className="qr-tag__scan">Scan for washing instructions, materials and sizes</p>
              <p className="qr-tag__name">{product.title}</p>
              <p className="qr-tag__site">tecbro.co</p>
            </div>

            <div className="qr-maker__side">
              <h3>The QR code opens</h3>
              <p className="qr-maker__link">{link || '…'}</p>
              <p className="adm-muted adm-justify" style={{ margin: '6px 0 16px' }}>
                The code always points at the live website, even here. The end of the link
                (<code>utm_source=care-label</code>) lets Analytics count the scans: they show under
                Admin › Analytics › sources as <b>care-label</b>.
              </p>
              <div className="adm-row" style={{ flexWrap: 'wrap', gap: 10 }}>
                <a className="adm-btn" href={qrSrc(product.slug, 'svg', true)}>Download QR (SVG, for printing)</a>
                <a className="adm-btn adm-btn--ghost" href={qrSrc(product.slug, 'png', true)}>Download QR (PNG)</a>
                <button type="button" className="adm-btn adm-btn--ghost" onClick={printTag}>Print this sample tag</button>
                <a className="adm-btn adm-btn--ghost" href={`/care/${product.slug}`} target="_blank" rel="noopener noreferrer">Open the care page ↗</a>
              </div>
              <p className="adm-muted adm-justify" style={{ margin: '14px 0 0' }}>
                Give the printer the SVG: it stays sharp at any size. Print the code at least 2 cm (0.8 in) wide,
                black on white, and scan a printed proof with a phone before ordering the full run.
              </p>
            </div>
          </div>
        )}
      </div>

      <div className="adm-panel">
        <h2>Keeping it within Amazon&apos;s rules</h2>
        <ul className="qr-rules adm-justify">
          <li><b>On the product, not a card in the parcel.</b> Print the code on the hang tag, the care label or the packaging. A loose insert card is much riskier.</li>
          <li><b>Product information only.</b> The care page has no prices, no basket, no discount and no pop-ups. Keep it that way.</li>
          <li><b>No coupons or &ldquo;order from our website&rdquo; offers</b> for Amazon buyers, on the tag or anywhere in the parcel. Amazon can suspend the seller account for it.</li>
          <li><b>No review requests</b> next to the code, and never &ldquo;contact us instead of leaving a review&rdquo;.</li>
          <li><b>Amazon orders get their help on Amazon.</b> The care page tells Amazon buyers to message from Your Orders on Amazon.</li>
          <li><b>Ask Amazon first.</b> Before printing in bulk, ask Amazon Seller Support in writing whether a care-label QR code to your care page is fine, and keep their answer.</li>
        </ul>
      </div>
    </>
  );
}
