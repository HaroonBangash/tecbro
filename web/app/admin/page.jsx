'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { api } from '../../lib/admin';
import { price, formatDate } from '../../lib/format';

export default function AdminDashboard() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api.summary().then(setData).catch(err => setError(err.message));
  }, []);

  if (error) return <div className="notice notice--error">{error}</div>;
  if (!data) return <p className="adm-muted">Loading…</p>;

  const cards = [
    ['Products', data.products, `${data.published} published`],
    ['Variants', data.variants, `${data.outOfStock} out of stock`],
    ['Orders', data.orders, `${data.pendingOrders} pending`],
    ['Revenue', price(data.revenue), 'all time'],
    ['Articles', data.articles, 'in the journal'],
    ['Messages', data.messages, 'unread'],
    ['Subscribers', data.subscribers, 'newsletter'],
  ];

  return (
    <>
      <div className="adm-head">
        <div>
          <h1>Dashboard</h1>
          <p className="adm-muted">Everything on the storefront, in one place.</p>
        </div>
        <Link href="/admin/products" className="adm-btn">Manage products</Link>
      </div>

      <div className="adm-cards">
        {cards.map(([label, value, note]) => (
          <div className="adm-card" key={label}>
            <b>{value}</b>
            <span>{label}</span>
            <p className="adm-muted" style={{ marginTop: 6 }}>{note}</p>
          </div>
        ))}
      </div>

      <div className="adm-panel">
        <h2>Recent orders</h2>
        {data.recentOrders.length ? (
          <div className="adm-scroll">
            <table className="adm-table">
              <thead>
                <tr><th>Reference</th><th>Customer</th><th>Total</th><th>Status</th><th>Placed</th></tr>
              </thead>
              <tbody>
                {data.recentOrders.map(o => (
                  <tr key={o.reference}>
                    <td><Link href="/admin/orders"><code>{o.reference}</code></Link></td>
                    <td>{o.first_name} {o.last_name}</td>
                    <td>{price(o.total)}</td>
                    <td><span className={`adm-pill adm-pill--${o.status}`}>{o.status}</span></td>
                    <td className="adm-muted">{formatDate(o.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="adm-empty">No orders yet. Place one on the storefront to see it here.</p>
        )}
      </div>
    </>
  );
}
