import Link from '../../../../lib/i18n/Link';
import { notFound } from 'next/navigation';
import Icon from '../../../../components/Icon';
import { price, formatDate, customSummary } from '../../../../lib/format';
import TrackPurchase from '../../../../components/TrackPurchase';

export const dynamic = 'force-dynamic';

const API = process.env.API_URL || process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:4000';

export const metadata = { title: 'Order confirmed', robots: { index: false } };

export default async function OrderPage({ params }) {
  const { reference } = await params;

  let order = null;
  try {
    const res = await fetch(`${API}/api/orders/${encodeURIComponent(reference)}`, { cache: 'no-store' });
    if (res.ok) order = await res.json();
  } catch { /* the API is down; fall through to notFound */ }

  if (!order) notFound();

  return (
    <section className="section">
      <TrackPurchase order={order} />
      <div className="wrap order-done">
        <Icon name="check" size={48} style={{ margin: '0 auto 20px', color: 'var(--primary)' }} />
        <h1 className="h-section">Thank you</h1>
        <p className="lead" style={{ margin: '16px 0 8px' }} data-clarity-mask="true">
          Your order is in. We have emailed a confirmation to {order.email}.
        </p>
        <p className="order-done__ref">{order.reference}</p>
        <p className="fineprint" style={{ marginTop: 6 }}>Placed {formatDate(order.placedAt)}</p>

        {order.paymentState !== 'paid' && (
          <div className="notice" style={{ marginTop: 26, textAlign: 'left' }}>
            This store is running the <b>{order.provider}</b> payment provider, so no card was charged.
            The order is recorded and visible in the admin panel. Connect Stripe in{' '}
            <code>server/src/payments/provider.js</code> to take real payments.
          </div>
        )}

        <div className="summary" style={{ marginTop: 34, textAlign: 'left', position: 'static' }}>
          <h2 className="h-card">What you ordered</h2>
          <div className="stack" style={{ '--gap': '12px', marginBottom: 18 }}>
            {order.items.map((item, i) => (
              <div className="row row--between" key={item.key || i} style={{ gap: 14 }}>
                <span style={{ flex: 1 }}>
                  {item.title}
                  <span className="muted"> · {[item.size, item.color].filter(Boolean).join(' / ')} × {item.quantity}</span>
                  {item.custom && <span className="line-custom">Made to measure: {customSummary(item.custom)} · not returnable</span>}
                </span>
                <span>{price(item.lineTotal)}</span>
              </div>
            ))}
          </div>
          <div className="summary__row"><span>Subtotal</span><span>{price(order.subtotal)}</span></div>
          {order.discount > 0 && (
            <div className="summary__row summary__row--save">
              <span>Savings</span><span>−{price(order.discount)}</span>
            </div>
          )}
          <div className="summary__row"><span>Shipping</span><span>{order.shipping > 0 ? price(order.shipping) : 'Free'}</span></div>
          <div className="summary__row summary__row--total"><span>Total</span><span>{price(order.total)}</span></div>
          <p className="fineprint" style={{ marginTop: 18 }} data-clarity-mask="true">Shipping to {order.address}</p>
        </div>

        <div className="row" style={{ justifyContent: 'center', marginTop: 32 }}>
          <Link href="/shop" className="btn btn--ghost">Keep shopping</Link>
          <Link href="/order-tracking" className="btn">Track this order<Icon name="arrow" size={16} /></Link>
        </div>
      </div>
    </section>
  );
}
