import Link from '../../../../lib/i18n/Link';
import { notFound } from 'next/navigation';
import Icon from '../../../../components/Icon';
import { price, formatDate, customSummary } from '../../../../lib/format';
import TrackPurchase from '../../../../components/TrackPurchase';
import ClearBasket from '../../../../components/ClearBasket';
import ShipmentCard from '../../../../components/ShipmentCard';
import { getT } from '../../../../lib/i18n/server';
import { LOCALES } from '../../../../lib/i18n/config';

export const dynamic = 'force-dynamic';

const API = process.env.API_URL || process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:4000';

export async function generateMetadata() {
  const t = await getT();
  return { title: t('Order confirmed'), robots: { index: false } };
}

export default async function OrderPage({ params }) {
  const { reference } = await params;
  const t = await getT();

  let order = null;
  try {
    const res = await fetch(`${API}/api/orders/${encodeURIComponent(reference)}`, { cache: 'no-store' });
    if (res.ok) order = await res.json();
  } catch { /* the API is down; fall through to notFound */ }

  if (!order) notFound();

  /* sentences with a code-styled part: split where the part goes, so the
     Spanish can put it where its word order needs */
  const paid = order.paymentState === 'paid';
  const failed = ['expired', 'failed'].includes(order.paymentState);
  const waiting = !paid && !failed && order.provider === 'stripe';

  return (
    <section className="section">
      {paid && <TrackPurchase order={order} />}
      {order.provider === 'demo' && <TrackPurchase order={order} />}
      <ClearBasket when={paid} />
      <div className="wrap order-done">
        <Icon name={failed ? 'close' : 'check'} size={48} style={{ margin: '0 auto 20px', color: failed ? '#c0392b' : 'var(--primary)' }} />
        <h1 className="h-section">{failed ? t('Payment not completed') : t('Thank you')}</h1>
        <p className="lead" style={{ margin: '16px 0 8px' }} data-clarity-mask="true">
          {t('Your order is in. We have emailed a confirmation to {email}.', { email: order.email })}
        </p>
        <p className="order-done__ref">{order.reference}</p>
        <p className="fineprint" style={{ marginTop: 6 }}>{t('Placed {date}', { date: formatDate(order.placedAt, LOCALES[t.lang]) })}</p>

        {paid && order.provider === 'stripe' && (
          <div className="notice notice--success" style={{ marginTop: 26 }}>{t('Payment received. Thank you!')}</div>
        )}
        {waiting && (
          <div className="notice" style={{ marginTop: 26, textAlign: 'left' }}>
            {t('We are waiting for Stripe to confirm your payment. This usually takes a few seconds; refresh this page to see it.')}
          </div>
        )}
        {failed && (
          <div className="notice notice--error" style={{ marginTop: 26, textAlign: 'left' }}>
            {t('The payment for this order was not completed, so nothing was charged and the order is cancelled.')}{' '}
            <Link href="/checkout">{t('Back to checkout')}</Link>
          </div>
        )}
        {!paid && order.provider === 'demo' && (
          <div className="notice" style={{ marginTop: 26, textAlign: 'left' }}>
            {t('This store is running in demo mode, so no card was charged. The order is recorded and visible in the admin panel.')}
          </div>
        )}

        {/* once it has shipped: the carrier, tracking number and the carrier's tracking page */}
        {order.shipment && order.status !== 'cancelled' && (
          <div style={{ marginTop: 26, textAlign: 'left' }}><ShipmentCard shipment={order.shipment} status={order.status} /></div>
        )}

        <div className="summary" style={{ marginTop: 34, textAlign: 'left', position: 'static' }}>
          <h2 className="h-card">{t('What you ordered')}</h2>
          <div className="stack" style={{ '--gap': '12px', marginBottom: 18 }}>
            {order.items.map((item, i) => (
              <div className="row row--between" key={item.key || i} style={{ gap: 14 }}>
                <span style={{ flex: 1 }}>
                  {item.title}
                  <span className="muted"> · {[item.size, item.color && t(item.color)].filter(Boolean).join(' / ')} × {item.quantity}</span>
                  {item.custom && <span className="line-custom">{t('Made to measure: {sizes} · not returnable', { sizes: customSummary(item.custom, t) })}</span>}
                  {item.urgent && <span className="line-urgent">{t('Urgent delivery')}</span>}
                </span>
                <span>{price(item.lineTotal)}</span>
              </div>
            ))}
          </div>
          <div className="summary__row"><span>{t('Subtotal')}</span><span>{price(order.subtotal)}</span></div>
          {order.discount > 0 && (
            <div className="summary__row summary__row--save">
              <span>{t('Savings')}</span><span>−{price(order.discount)}</span>
            </div>
          )}
          {order.couponDiscount > 0 && (
            <div className="summary__row summary__row--save">
              <span>{t('Coupon')} <code className="coupon__code">{order.couponCode}</code></span><span>−{price(order.couponDiscount)}</span>
            </div>
          )}
          <div className="summary__row"><span>{t('Shipping')}</span><span>{order.shipping > 0 ? price(order.shipping) : t('Free')}</span></div>
          {order.urgentFee > 0 && (
            <div className="summary__row"><span>{t('Urgent delivery')}</span><span>{price(order.urgentFee)}</span></div>
          )}
          <div className="summary__row summary__row--total"><span>{t('Total')}</span><span>{price(order.total)}</span></div>
          <p className="fineprint" style={{ marginTop: 18 }} data-clarity-mask="true">{t('Shipping to {address}', { address: order.address })}</p>
        </div>

        <div className="row" style={{ justifyContent: 'center', marginTop: 32 }}>
          <Link href="/shop" className="btn btn--ghost">{t('Keep shopping')}</Link>
          <Link href={`/order-tracking?ref=${encodeURIComponent(order.reference)}`} className="btn">{t('Track this order')}<Icon name="arrow" size={16} /></Link>
        </div>
      </div>
    </section>
  );
}
