'use client';

import { useEffect, useMemo, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { api } from '../../../lib/admin';
import { imageUrl, priceRange } from '../../../lib/format';
import { useFlash } from '../../../components/admin/Flash';

export default function AdminProducts() {
  const [products, setProducts] = useState(null);
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');
  const [flashNode, say] = useFlash();

  const load = () => api.products().then(setProducts).catch(err => setError(err.message));
  useEffect(() => { load(); }, []);

  const shown = useMemo(() => {
    if (!products) return [];
    const q = search.trim().toLowerCase();
    if (!q) return products;
    return products.filter(p =>
      p.title.toLowerCase().includes(q) ||
      p.sku.toLowerCase().includes(q) ||
      (p.categoryName || '').toLowerCase().includes(q));
  }, [products, search]);

  async function remove(product) {
    if (!window.confirm(`Delete "${product.title}" and all of its variants? This cannot be undone.`)) return;
    try {
      await api.deleteProduct(product.id);
      say(`${product.title} deleted`);
      load();
    } catch (err) {
      say(err.message, true);
    }
  }

  if (error) return <div className="notice notice--error">{error}</div>;

  return (
    <>
      {flashNode}
      <div className="adm-head">
        <div>
          <h1>Products</h1>
          <p className="adm-muted">{products ? `${products.length} products` : 'Loading…'}</p>
        </div>
        <div className="adm-row">
          <input
            className="adm-input adm-search"
            placeholder="Search name, SKU or category"
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
          <Link href="/admin/products/new" className="adm-btn">+ New product</Link>
        </div>
      </div>

      <div className="adm-panel">
        {!products ? <p className="adm-muted">Loading…</p> : shown.length === 0 ? (
          <p className="adm-empty">Nothing matches that search.</p>
        ) : (
          <div className="adm-scroll">
            <table className="adm-table">
              <thead>
                <tr>
                  <th style={{ width: 62 }}></th>
                  <th>Product</th><th>SKU</th><th>Category</th><th>Price</th><th>Sale</th>
                  <th>Variants</th><th>Status</th><th></th>
                </tr>
              </thead>
              <tbody>
                {shown.map(p => (
                  <tr key={p.id}>
                    <td>
                      <Image src={imageUrl(p.images[0])} alt="" width={44} height={44} />
                    </td>
                    <td>
                      <Link href={`/admin/products/${p.id}`}><strong>{p.title}</strong></Link>
                      {p.featured ? <span className="adm-pill adm-pill--shipped" style={{ marginLeft: 8 }}>featured</span> : null}
                    </td>
                    <td><code>{p.sku}</code></td>
                    <td>{p.categoryName || '—'}</td>
                    <td>{priceRange(p.minPrice, p.maxPrice)}</td>
                    <td>{p.salePercent > 0
                      ? <span className="adm-pill ps__pill" title={`On sale: ${priceRange(p.saleMinPrice, p.saleMaxPrice)}`}>−{p.salePercent}%</span>
                      : <span className="adm-muted">—</span>}</td>
                    <td>
                      {p.variants.length}
                      {/* out: switched off, or counted down to 0; and the pieces counted */}
                      {p.variants.some(v => !v.inStock || v.quantity === 0) && (
                        <span className="adm-muted"> · {p.variants.filter(v => !v.inStock || v.quantity === 0).length} out</span>
                      )}
                      {p.variants.some(v => v.quantity !== null && v.quantity !== undefined) && (
                        <span className="adm-muted"> · {p.variants.reduce((n, v) => n + (v.quantity || 0), 0)} pcs</span>
                      )}
                    </td>
                    <td>
                      <span className={`adm-pill adm-pill--${p.published ? 'completed' : 'draft'}`}>
                        {p.published ? 'live' : 'draft'}
                      </span>
                    </td>
                    <td>
                      <div className="adm-row">
                        <Link href={`/admin/products/${p.id}`} className="adm-btn adm-btn--ghost">Edit</Link>
                        <button type="button" className="adm-btn adm-btn--danger" onClick={() => remove(p)}>Delete</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
