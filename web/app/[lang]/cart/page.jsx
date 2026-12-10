'use client';

import Image from 'next/image';
import Link from '../../../lib/i18n/Link';
import Icon from '../../../components/Icon';
import { useCart } from '../../../lib/cart';
import { imageUrl, customSummary } from '../../../lib/format';
import { ChargedInUsd, Money } from '../../../lib/currency';
import { useT } from '../../../lib/i18n/client';
import { serverText } from '../../../lib/i18n/config';
import { UrgentToggle, useShortMoney } from '../../../components/DeliveryChoice';
import { shippingRules } from '../../../lib/shipping';

export default function CartPage() {
  const { items, subtotal, discount, discounts, shipping, total, count, loading, problems,
          urgentFee, urgentCount, coupon, rules: priced, setUrgent, removeCoupon,
          setQuantity, remove, clear } = useCart();
  const t = useT();
  const format = useShortMoney();
  const rules = shippingRules(priced);

  return (
    <section className="section">
      <div className="wrap">
        <div className="section-head">
          <h1 className="h-section">{t('Your basket')}</h1>
          {count > 0 && (
            <button type="button" className="link-arrow" onClick={clear}>{t('Empty basket')}</button>
          )}
        </div>

        {!!problems?.length && (
          <div className="notice notice--error" style={{ marginBottom: 24 }} role="alert">
            {problems.map(p => serverText(t, p)).join(' ')}
          </div>
        )}

        {loading && !items.length ? (
          <p className="lead muted">{t('Loading your basket…')}</p>
        ) : !items.length ? (
          <div className="empty">
            <h2 className="h-panel">{t('Nothing in here yet')}</h2>
            <p className="lead" style={{ margin: '14px 0 26px' }}>
              {t('Insulated coveralls, parkas, gloves and headwear, rated and ready.')}
            </p>
            <Link href="/shop" className="btn">{t('Start shopping')}<Icon name="arrow" size={16} /></Link>
          </div>
        ) : (
          <div className="cart-layout">
            <div>
              {items.map(item => (
                <div className="cart-line" key={item.key}>
                  <Link href={`/product/${item.productSlug}`} className="cart-line__media">
                    <Image src={imageUrl(item.image)} alt="" width={120} height={120} />
                  </Link>
                  <div>
                    <h2 className="cart-line__title">
                      <Link href={`/product/${item.productSlug}`}>{item.title}</Link>
                    </h2>
                    {item.sku && <span className="sku">SKU {item.sku}</span>}
                    <p className="cart-line__meta">
                      {[item.size, item.color && t(item.color)].filter(Boolean).join(' / ')} · <Money usd={item.price} /> {t('each')}
                    </p>
                    {item.custom && <p className="line-custom">{t('Made to measure: {sizes} · not returnable', { sizes: customSummary(item.custom, t) })}</p>}
                    <UrgentToggle item={item} rules={rules} onChange={setUrgent} />
                    <div className="qty">
                      <button type="button" onClick={() => setQuantity(item.key, item.quantity - 1)} aria-label={t('Decrease quantity of {title}', { title: item.title })}>
                        <Icon name="minus" size={15} />
                      </button>
                      <input
                        type="number" min="1" max="99" value={item.quantity}
                        onChange={e => setQuantity(item.key, e.target.value)}
                        aria-label={t('Quantity of {title}', { title: item.title })}
                      />
                      <button type="button" onClick={() => setQuantity(item.key, item.quantity + 1)} aria-label={t('Increase quantity of {title}', { title: item.title })}>
                        <Icon name="plus" size={15} />
                      </button>
                    </div>
                    <button type="button" className="cart-line__remove" onClick={() => remove(item.key)}>
                      {t('Remove')}
                    </button>
                  </div>
                  <p className="cart-line__total"><Money usd={item.lineTotal} /></p>
                </div>
              ))}
            </div>

            <aside className="summary">
              <h2 className="h-card">{t('Summary')}</h2>
              <div className="summary__row"><span>{t('Subtotal')}</span><span><Money usd={subtotal} /></span></div>
              {discount > 0 && (
                <>
                  {/* "Savings", not "Bundle saving": a basket can now carry
                      the shop's sale as well as a bundle, and calling the total
                      after both a bundle saving named the wrong one. */}
                  <div className="summary__row summary__row--save">
                    <span>{t('Savings')}</span><span>−<Money usd={discount} /></span>
                  </div>
                  {/* what matched, so the figure is explained rather than
                      just appearing */}
                  <ul className="summary__bundles">
                    {(discounts || []).map(d => (
                      <li key={d.id}>
                        <span>{d.title}{d.times > 1 ? ` ×${d.times}` : ''} · {d.uniform === false ? t('up to {n}%', { n: d.percent }) : `${d.percent}%`}</span>
                        <span>−<Money usd={d.amount} /></span>
                      </li>
                    ))}
                  </ul>
                </>
              )}
              {coupon && (
                <div className="summary__row summary__row--save">
                  <span>
                    {/* the sign-up offer (welcome.js) by its name; applied by itself it has
                        nothing to remove -- typing another code replaces it */}
                    {coupon.signup
                      ? t('Sign-up offer ({offer})', { offer: coupon.kind === 'percent' ? `${coupon.value}%` : `$${coupon.value}` })
                      : <>{t('Coupon')} <code className="coupon__code">{coupon.code}</code></>}
                    {!coupon.auto && <>{' '}<button type="button" className="coupon__remove" onClick={removeCoupon}>{t('Remove')}</button></>}
                  </span>
                  <span>−<Money usd={coupon.amount} /></span>
                </div>
              )}
              <div className="summary__row">
                <span>{t('Shipping')}</span>
                <span>{shipping > 0 ? <Money usd={shipping} /> : t('Free')}</span>
              </div>
              {urgentFee > 0 && (
                <div className="summary__row">
                  <span>{(urgentCount === 1 ? t('Urgent delivery (1 item)') : t('Urgent delivery ({n} items)', { n: urgentCount }))}</span><span><Money usd={urgentFee} /></span>
                </div>
              )}
              <div className="summary__row summary__row--total"><span>{t('Total')}</span><span><Money usd={total} /></span></div>
              <ChargedInUsd total={total} />
              <Link href="/checkout" className="btn btn--block">
                {t('Checkout')}<Icon name="arrow" size={16} />
              </Link>
              <p className="fineprint" style={{ marginTop: 16 }}>
                {t('Free shipping on orders of {amount} or more. 30-day free returns. Coupon codes go in at checkout.', { amount: format(rules.freeThreshold) })}
              </p>
            </aside>
          </div>
        )}
      </div>
    </section>
  );
}
