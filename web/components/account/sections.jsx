'use client';

/**
 * The sections of the account page (AccountView.jsx shows one at a time).
 * Each gets what the page has already loaded -- orders, addresses, the
 * shop's products and offers -- and `go(tab)` to send the shopper to another.
 */
import { useEffect, useMemo, useState } from 'react';
import Image from 'next/image';
import Link from '../../lib/i18n/Link';
import { useT, useLocale } from '../../lib/i18n/client';
import { serverErrors } from '../../lib/i18n/config';
import Icon from '../Icon';
import ProductCard from '../ProductCard';
import { useAccount, accountApi } from '../../lib/account';
import { useShortlist } from '../../lib/shortlist';
import { useCart } from '../../lib/cart';
import { useProductsByIds } from '../../lib/useProductsByIds';
import { Money } from '../../lib/currency';
import { formatDate, imageUrl, price, customSummary } from '../../lib/format';
import { saleSummary } from '../../lib/sale';

/* -------------------------------------------------------------- shared */
export function Panel({ title, lead, action, children }) {
  return (
    <section className="acct__panel">
      <div className="acct__panelhead">
        <div>
          <h2 className="h-card">{title}</h2>
          {lead && <p className="acct__lead">{lead}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

export function Empty({ icon, title, text, children }) {
  return (
    <div className="acct__empty">
      <span className="acct__emptyicon"><Icon name={icon} size={26} /></span>
      <p className="acct__emptytitle">{title}</p>
      {text && <p className="muted">{text}</p>}
      {children}
    </div>
  );
}

const Saved = ({ show, children }) => (show ? <p className="acct__saved" role="status"><Icon name="check" size={15} />{children}</p> : null);

/* the size groups a shopper can save, by product category */
export const SIZE_GROUPS = [
  ['coveralls', 'Coveralls', ['XS', 'S', 'M', 'L', 'XL', '2XL', '3XL', '4XL', '5XL']],
  ['jackets-parkas', 'Jackets & Parkas', ['XS', 'S', 'M', 'L', 'XL', '2XL', '3XL', '4XL', '5XL']],
  ['bib-overalls', 'Bib Overalls', ['XS', 'S', 'M', 'L', 'XL', '2XL', '3XL', '4XL', '5XL']],
  ['gloves', 'Gloves', ['S', 'M', 'L', 'XL', '2XL']],
];

/* products on sale, and whether each comes in the shopper's saved size */
function useDeals(shop) {
  const { sizes } = useAccount();
  return useMemo(() => {
    const mine = p => sizes?.sizes?.[p.category];
    const fits = p => !!mine(p) && (p.variants || []).some(v => v.size === mine(p) && v.inStock);
    const onSale = (shop.products || []).filter(p => p.salePercent > 0 && p.inStock)
      .map(p => ({ ...p, fits: fits(p), mySize: mine(p) }))
      .sort((a, b) => Number(b.fits) - Number(a.fits));
    return { onSale, anySizes: !!Object.keys(sizes?.sizes || {}).length };
  }, [shop.products, sizes]);
}

function OrderList({ orders }) {
  const t = useT();
  const locale = useLocale();
  return (
    <ul className="acct__orders">
      {orders.map(o => (
        <li key={o.reference}>
          <Link href={`/order/${o.reference}`}>
            <b>{o.reference}</b>
            <span>{formatDate(o.createdAt, locale)} · {o.count === 1 ? t('1 item') : t('{count} items', { count: o.count })}</span>
            <span className={`account__status account__status--${o.status}`}>{t(o.status)}</span>
            <strong>{price(o.total)}</strong>
            <Icon name="chevron" size={16} />
          </Link>
        </li>
      ))}
    </ul>
  );
}

function AddressText({ a }) {
  return (
    <address className="acct__address">
      <strong>{a.firstName} {a.lastName}</strong><br />
      {a.address1}{a.address2 ? `, ${a.address2}` : ''}<br />
      {[a.city, a.region, a.postcode].filter(Boolean).join(', ')}<br />
      {a.country}{a.phone ? <><br />{a.phone}</> : null}
    </address>
  );
}

/* ------------------------------------------------------------ overview */
export function Overview({ orders, addresses, shop, go }) {
  const t = useT();
  const locale = useLocale();
  const { sizes } = useAccount();
  const { wishlist } = useShortlist();
  const cart = useCart();
  const { onSale } = useDeals(shop);
  const latest = orders?.[0];
  const home = addresses?.find(a => a.isDefault);
  const mySizes = SIZE_GROUPS.filter(([k]) => sizes?.sizes?.[k]).map(([k, label]) => `${t(label)} ${sizes.sizes[k]}`);

  const tiles = [
    ['orders', 'package', 'Orders', orders === null ? '…' : orders.length, orders?.length ? t('Last on {date}', { date: formatDate(latest.createdAt, locale) }) : t('None yet')],
    ['wishlist', 'heart', 'Wishlist', wishlist.length, wishlist.length === 1 ? t('1 saved product') : t('{n} saved products', { n: wishlist.length })],
    ['basket', 'cart', 'Basket', cart.count, cart.count ? <Money usd={cart.subtotal - (cart.discount || 0)} /> : t('Empty')],
    ['sizes', 'ruler', 'My sizes', mySizes.length || '–', mySizes.length ? mySizes.slice(0, 2).join(' · ') : t('Not saved yet')],
  ];

  return (
    <>
      <div className="acct__tiles">
        {tiles.map(([key, icon, label, big, small]) => (
          <button type="button" key={key} className="acct__tile" onClick={() => go(key)}>
            <span className="acct__tileicon"><Icon name={icon} size={20} /></span>
            <span className="acct__tilelabel">{t(label)}</span>
            <span className="acct__tilebig">{big}</span>
            <span className="acct__tilesmall">{small}</span>
          </button>
        ))}
      </div>

      <div className="acct__pair">
        <Panel title={t('Latest order')} action={orders?.length ? <button type="button" className="acct__more" onClick={() => go('orders')}>{t('All orders')}<Icon name="chevron" size={15} /></button> : null}>
          {orders === null ? <p className="muted">{t('Loading…')}</p> : latest ? <OrderList orders={[latest]} /> : (
            <Empty icon="package" title={t('No orders yet')} text={t('Orders you place while logged in will appear here.')}>
              <Link href="/shop" className="btn btn--sm">{t('Start shopping')}<Icon name="arrow" size={15} /></Link>
            </Empty>
          )}
        </Panel>

        <Panel title={t('Default delivery address')} action={<button type="button" className="acct__more" onClick={() => go('addresses')}>{home ? t('Manage') : t('Add')}<Icon name="chevron" size={15} /></button>}>
          {addresses === null ? <p className="muted">{t('Loading…')}</p> : home ? <AddressText a={home} /> : (
            <Empty icon="pin" title={t('No address saved')} text={t('Save one and checkout fills it in for you.')} />
          )}
        </Panel>
      </div>

      {onSale.length > 0 && (
        <Panel title={saleSummary(shop.sale).on ? t(saleSummary(shop.sale).uniform ? '{title}: {n}% off' : '{title}: up to {n}% off', { title: shop.sale.title || t('Sale'), n: saleSummary(shop.sale).percent }) : t('Deals for you')}
               lead={t('On now. Prices already reduced, no code needed.')}
               action={<button type="button" className="acct__more" onClick={() => go('deals')}>{t('All deals')}<Icon name="chevron" size={15} /></button>}>
          <DealStrip items={onSale.slice(0, 4)} />
        </Panel>
      )}
    </>
  );
}

function DealStrip({ items }) {
  const t = useT();
  return (
    <ul className="acct__deals">
      {items.map(p => (
        <li key={p.id}>
          <Link href={`/product/${p.slug}${p.fits ? `?size=${encodeURIComponent(p.mySize)}` : ''}`}>
            {/* a studio shot on its own grey fills the tile, on that grey, as the shop's cards do */}
            <span className={`acct__dealimg${p.cardPhoto?.bg && p.cardPhoto.bg !== '#ffffff' ? ' is-photo' : ''}`} style={{ background: p.cardPhoto?.bg || undefined }}>
              <Image src={imageUrl(p.images?.[0])} alt="" width={240} height={240} sizes="(max-width: 600px) 45vw, 180px" />
            </span>
            <span className="acct__dealname">{p.title}</span>
            <span className="acct__dealprice">
              <b><Money usd={p.saleMinPrice} /></b> <s><Money usd={p.minPrice} /></s> <em>−{p.salePercent}%</em>
            </span>
            {p.fits && <span className="acct__fits"><Icon name="check" size={13} />{t('In your size ({size})', { size: p.mySize })}</span>}
          </Link>
        </li>
      ))}
    </ul>
  );
}

/* -------------------------------------------------------------- orders */
export function Orders({ orders }) {
  const t = useT();
  const { customer } = useAccount();
  return (
    <Panel title={t('Your orders')} lead={t('Totals are in US dollars, the amounts charged.')}>
      {orders === null ? <p className="muted">{t('Loading…')}</p> : orders.length ? <OrderList orders={orders} /> : (
        <Empty icon="package" title={t('No orders yet')} text={t('Orders you place while logged in will appear here.')}>
          <Link href="/shop" className="btn btn--sm">{t('Start shopping')}<Icon name="arrow" size={15} /></Link>
        </Empty>
      )}
      {!customer?.verified && (
        <p className="fineprint">{t('Placed an order before you had an account?')} <Link href="/order-tracking">{t('Track it')}</Link> {t('with its reference and email.')}</p>
      )}
    </Panel>
  );
}

/* ------------------------------------------------------------ wishlist */
export function Wishlist() {
  const t = useT();
  const { wishlist, ready } = useShortlist();
  const { items, loading } = useProductsByIds(wishlist);
  return (
    <Panel title={t('Wishlist')} lead={t('Saved to your account, so it is here on any device you log in on.')}
           action={wishlist.length ? <Link href="/wishlist" className="acct__more">{t('Open wishlist')}<Icon name="chevron" size={15} /></Link> : null}>
      {!ready || (loading && wishlist.length) ? <p className="muted">{t('Loading…')}</p> : !items.length ? (
        <Empty icon="heart" title={t('Nothing saved yet')} text={t('Tap the heart on any product to keep it here.')}>
          <Link href="/shop" className="btn btn--sm">{t('Browse the shop')}<Icon name="arrow" size={15} /></Link>
        </Empty>
      ) : (
        <div className="shop-grid acct__grid">
          {items.map(p => <ProductCard key={p.id} product={p} sizes="(max-width: 600px) 45vw, 22vw" />)}
        </div>
      )}
    </Panel>
  );
}

/* -------------------------------------------------------------- basket */
export function Basket() {
  const t = useT();
  const cart = useCart();
  return (
    <Panel title={t('Basket')} lead={t('Saved to your account: start on your phone, finish on your computer.')}>
      {cart.loading && !cart.items.length ? <p className="muted">{t('Loading…')}</p> : !cart.items.length ? (
        <Empty icon="cart" title={t('Your basket is empty')} text={t('Anything you add will wait here until you are ready.')}>
          <Link href="/shop" className="btn btn--sm">{t('Browse the shop')}<Icon name="arrow" size={15} /></Link>
        </Empty>
      ) : (
        <>
          <ul className="acct__lines">
            {cart.items.map(i => (
              <li key={i.key}>
                <Link href={`/product/${i.productSlug}`} className="acct__lineimg">
                  <Image src={imageUrl(i.image)} alt="" width={120} height={120} sizes="72px" />
                </Link>
                <div className="acct__linetext">
                  <Link href={`/product/${i.productSlug}`}><b>{i.title}</b></Link>
                  <span>{i.custom ? customSummary(i.custom, t) : [i.size, i.color && t(i.color)].filter(Boolean).join(' / ')} · {t('Qty {n}', { n: i.quantity })}</span>
                </div>
                <strong><Money usd={i.lineTotal} /></strong>
                <button type="button" className="acct__remove" onClick={() => cart.remove(i.key)} aria-label={t('Remove {name}', { name: i.title })}>
                  <Icon name="trash" size={17} />
                </button>
              </li>
            ))}
          </ul>
          <div className="acct__total">
            {/* as the checkout has them: the subtotal, what comes off, and what is left before shipping */}
            <span>{t('Subtotal')}: <b><Money usd={cart.subtotal} /></b></span>
            {cart.discount > 0 && <span className="acct__saving">{t('Savings')}: <b>−<Money usd={cart.discount} /></b></span>}
            <span>{t('Total before shipping')}: <b><Money usd={cart.subtotal - (cart.discount || 0)} /></b></span>
          </div>
          <div className="acct__actions">
            <Link href="/cart" className="btn btn--ghost btn--sm">{t('View basket')}</Link>
            <Link href="/checkout" className="btn btn--sm">{t('Checkout')}<Icon name="arrow" size={15} /></Link>
          </div>
        </>
      )}
    </Panel>
  );
}

/* --------------------------------------------------------------- deals */
export function Deals({ shop, go }) {
  const t = useT();
  const { onSale, anySizes } = useDeals(shop);
  const bySlug = new Map((shop.products || []).map(p => [p.slug, p]));
  const tiers = { 2: 5, 3: 10, 4: 15 };
  return (
    <>
      <Panel title={saleSummary(shop.sale).on ? t(saleSummary(shop.sale).uniform ? '{title}: {n}% off' : '{title}: up to {n}% off', { title: shop.sale.title || t('Sale'), n: saleSummary(shop.sale).percent }) : t('On sale now')}
             lead={anySizes ? t('Prices already reduced, no code needed. Those in your sizes come first.') : t('Prices already reduced, no code needed.')}>
        {shop.products === null ? <p className="muted">{t('Loading…')}</p> : onSale.length ? <DealStrip items={onSale} /> : (
          <Empty icon="tag" title={t('No sale on right now')} text={t('When one starts, the reduced products show here.')} />
        )}
        {!anySizes && onSale.length > 0 && (
          <p className="fineprint"><button type="button" className="acct__inline" onClick={() => go('sizes')}>{t('Save your sizes')}</button> {t('and we will show you which deals come in them.')}</p>
        )}
      </Panel>

      {shop.bundles.length > 0 && (
        <Panel title={t('Kit deals')} lead={t('Buy the pieces of a kit together and the discount comes off at checkout.')}>
          <ul className="acct__kits">
            {shop.bundles.map(b => {
              const items = b.products.map(s => bySlug.get(s)).filter(Boolean);
              const off = Number(b.discountPercent) || tiers[b.products.length] || 0;
              return (
                <li key={b.id}>
                  <div className="acct__kithead">
                    <b>{b.title}</b>
                    {off > 0 && <em>{t('Save {n}%', { n: off })}</em>}
                  </div>
                  {b.description && <p className="muted">{b.description}</p>}
                  <div className="acct__kitimgs">
                    {items.map(p => (
                      <Link key={p.id} href={`/product/${p.slug}`} title={p.title}>
                        <Image src={imageUrl(p.images?.[0])} alt={p.title} width={120} height={120} sizes="64px" />
                      </Link>
                    ))}
                  </div>
                  <Link href={`/bundle/${b.id}`} className="acct__more">{t('See the kit')}<Icon name="chevron" size={15} /></Link>
                </li>
              );
            })}
          </ul>
        </Panel>
      )}
    </>
  );
}

/* ---------------------------------------------------------------- sizes */
const MEASURES = [
  ['height', 'Height', 'in'], ['weight', 'Weight', 'lb'], ['chest', 'Chest', 'in'],
  ['waist', 'Waist', 'in'], ['inseam', 'Inseam', 'in'], ['hand', 'Hand', 'in'],
];

export function Sizes() {
  const t = useT();
  const { sizes, setSizes } = useAccount();
  const [form, setForm] = useState({ fit: '', sizes: {}, measures: {} });
  const [errors, setErrors] = useState({});
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (sizes) setForm({ fit: sizes.fit || '', sizes: { ...sizes.sizes }, measures: { ...sizes.measures } }); }, [sizes]);

  const pickSize = (group, s) => { setSaved(false); setForm(f => ({ ...f, sizes: { ...f.sizes, [group]: f.sizes[group] === s ? '' : s } })); };
  const setMeasure = (k, v) => { setSaved(false); setErrors(e => ({ ...e, [k]: undefined })); setForm(f => ({ ...f, measures: { ...f.measures, [k]: v } })); };

  async function save(e) {
    e.preventDefault();
    setBusy(true); setErrors({});
    const r = await accountApi('saved/sizes', { method: 'PUT', body: { data: form } });
    setBusy(false);
    if (!r.ok) { setErrors(serverErrors(t, r.data.errors) || { form: t('Something went wrong. Please try again.') }); return; }
    setSizes(r.data.data);
    setSaved(true);
  }

  return (
    <Panel title={t('My sizes')} lead={t('Save your size for each kind of garment and the product pages choose it for you.')}
           action={<Link href="/size-guide" className="acct__more">{t('Size guide')}<Icon name="chevron" size={15} /></Link>}>
      <form onSubmit={save} className="acct__sizes" noValidate>
        <fieldset className="acct__fit">
          <legend>{t('Fit')}</legend>
          {[['men', "Men's"], ['women', "Women's"]].map(([v, label]) => (
            <label key={v} className="acct__radio">
              <input type="radio" name="fit" value={v} checked={form.fit === v} onChange={() => { setSaved(false); setForm(f => ({ ...f, fit: v })); }} />
              <span>{t(label)}</span>
            </label>
          ))}
        </fieldset>

        {SIZE_GROUPS.map(([group, label, options]) => (
          <div key={group} className="acct__sizerow">
            <p className="acct__sizelabel">{t(label)}{errors[group] && <span className="field__error"> {errors[group]}</span>}</p>
            <div className="swatches">
              {options.map(s => (
                <button key={s} type="button" className="swatch" aria-pressed={form.sizes[group] === s} onClick={() => pickSize(group, s)}>{s}</button>
              ))}
            </div>
          </div>
        ))}

        <p className="acct__sizelabel acct__measurehead">{t('Your measurements (optional)')}</p>
        <p className="muted acct__measurenote">{t('For a custom size, or to check a size against the chart. Measure over a base layer.')}</p>
        <div className="acct__measures">
          {MEASURES.map(([k, label, unit]) => (
            <label key={k} className={`field${errors[k] ? ' field--error' : ''}`}>
              <span>{t(label)} ({unit})</span>
              <input type="number" inputMode="decimal" step="0.5" value={form.measures[k] ?? ''} onChange={e => setMeasure(k, e.target.value)} />
              {errors[k] && <span className="field__error">{errors[k]}</span>}
            </label>
          ))}
        </div>

        {errors.form && <p className="notice notice--error" role="alert">{errors.form}</p>}
        <div className="acct__actions">
          <button type="submit" className="btn btn--sm" disabled={busy}>{busy ? t('Saving…') : t('Save sizes')}</button>
          <Saved show={saved}>{t('Saved. Product pages will pick these sizes for you.')}</Saved>
        </div>
      </form>
    </Panel>
  );
}

/* ------------------------------------------------------------ addresses */
const ADDRESS_FIELDS = [
  ['label', 'Label (e.g. Home, Work)', 'off', false, true],
  ['firstName', 'First name', 'given-name', true, false],
  ['lastName', 'Last name', 'family-name', true, false],
  ['address1', 'Address', 'address-line1', true, true],
  ['address2', 'Apartment, suite (optional)', 'address-line2', false, true],
  ['city', 'City', 'address-level2', true, false],
  ['region', 'State', 'address-level1', false, false],
  ['postcode', 'ZIP / postcode', 'postal-code', true, false],
  ['country', 'Country', 'country-name', false, false],
  ['phone', 'Phone (optional)', 'tel', false, true],
];

export function Addresses({ addresses, setAddresses }) {
  const t = useT();
  const [editing, setEditing] = useState(null);       // null, 'new' or an address id
  const [values, setValues] = useState({});
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  const open = a => { setEditing(a ? a.id : 'new'); setValues(a ? { ...a } : { country: 'United States', isDefault: !addresses?.length }); setErrors({}); };
  const set = (k, v) => { setValues(x => ({ ...x, [k]: v })); setErrors(e => ({ ...e, [k]: undefined })); };

  async function save(e) {
    e.preventDefault();
    setBusy(true);
    const r = editing === 'new'
      ? await accountApi('addresses', { method: 'POST', body: values })
      : await accountApi(`addresses/${editing}`, { method: 'PUT', body: values });
    setBusy(false);
    if (!r.ok) { setErrors(serverErrors(t, r.data.errors) || { form: t('Something went wrong. Please try again.') }); return; }
    setAddresses(r.data.addresses);
    setEditing(null);
  }
  const act = async (path, method) => {
    const r = await accountApi(path, { method });
    if (r.ok) setAddresses(r.data.addresses);
  };

  return (
    <Panel title={t('Addresses')} lead={t('Checkout fills in your default address, and offers the others.')}
           action={editing === null && (addresses?.length || 0) < 10 ? <button type="button" className="btn btn--sm" onClick={() => open(null)}><Icon name="plus" size={15} />{t('Add address')}</button> : null}>
      {editing !== null ? (
        <form onSubmit={save} className="acct__addrform" noValidate>
          <h3 className="acct__subhead">{editing === 'new' ? t('New address') : t('Edit address')}</h3>
          <div className="form-grid">
            {ADDRESS_FIELDS.map(([k, label, auto, required, full]) => (
              <label key={k} className={`field${full ? ' field--full' : ''}${errors[k] ? ' field--error' : ''}`}>
                <span>{t(label)}{required && ' *'}</span>
                <input name={k} autoComplete={auto} type={k === 'phone' ? 'tel' : 'text'} value={values[k] || ''} onChange={e => set(k, e.target.value)} aria-invalid={errors[k] ? 'true' : undefined} />
                {errors[k] && <span className="field__error">{errors[k]}</span>}
              </label>
            ))}
            <label className="acct__check field--full">
              <input type="checkbox" checked={!!values.isDefault} onChange={e => set('isDefault', e.target.checked)} />
              <span>{t('Use as my default delivery address')}</span>
            </label>
          </div>
          {errors.form && <p className="notice notice--error" role="alert">{errors.form}</p>}
          <div className="acct__actions">
            <button type="submit" className="btn btn--sm" disabled={busy}>{busy ? t('Saving…') : t('Save address')}</button>
            <button type="button" className="btn btn--ghost btn--sm" onClick={() => setEditing(null)}>{t('Cancel')}</button>
          </div>
        </form>
      ) : addresses === null ? <p className="muted">{t('Loading…')}</p> : !addresses.length ? (
        <Empty icon="pin" title={t('No address saved')} text={t('Save one and checkout fills it in for you.')}>
          <button type="button" className="btn btn--sm" onClick={() => open(null)}><Icon name="plus" size={15} />{t('Add address')}</button>
        </Empty>
      ) : (
        <ul className="acct__addrs">
          {addresses.map(a => (
            <li key={a.id} className={a.isDefault ? 'is-default' : ''}>
              <div className="acct__addrtop">
                <b>{a.label || t('Address')}</b>
                {a.isDefault && <em>{t('Default')}</em>}
              </div>
              <AddressText a={a} />
              <div className="acct__addrbtns">
                <button type="button" onClick={() => open(a)}>{t('Edit')}</button>
                {!a.isDefault && <button type="button" onClick={() => act(`addresses/${a.id}/default`, 'POST')}>{t('Make default')}</button>}
                <button type="button" onClick={() => { if (window.confirm(t('Remove this address?'))) act(`addresses/${a.id}`, 'DELETE'); }}>{t('Remove')}</button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

/* ------------------------------------------------------ payment methods */
const ACCEPTED = ['Visa', 'Mastercard', 'American Express', 'Discover', 'PayPal', 'Apple Pay', 'Google Pay'];

export function Payments() {
  const t = useT();
  const [state, setState] = useState(null);
  useEffect(() => { accountApi('payment-methods').then(r => setState(r.ok ? r.data : { methods: [] })); }, []);
  return (
    <Panel title={t('Payment methods')} lead={t('Cards you choose to save when you pay at checkout appear here.')}>
      {state === null ? <p className="muted">{t('Loading…')}</p> : state.methods.length ? (
        <ul className="acct__cards">
          {state.methods.map(m => (
            <li key={m.id}>
              <Icon name="card" size={22} />
              <b>{m.brand.charAt(0).toUpperCase() + m.brand.slice(1)} •••• {m.last4}</b>
              <span>{t('Expires {date}', { date: `${String(m.expMonth).padStart(2, '0')}/${String(m.expYear).slice(-2)}` })}</span>
            </li>
          ))}
        </ul>
      ) : (
        <Empty icon="card" title={t('No saved cards')} text={t('When you pay by card, you can choose to save it for next time.')} />
      )}
      <div className="acct__secure">
        <Icon name="lock" size={18} />
        <p>{t('Your full card number is held by our payment processor, never by Tecbro. Saved cards show here only by brand, last four digits and expiry.')}</p>
      </div>
      <p className="acct__sizelabel">{t('We accept')}</p>
      <ul className="acct__accepted">{ACCEPTED.map(a => <li key={a}>{a}</li>)}</ul>
      <Link href="/payment-options" className="acct__more">{t('Payment options')}<Icon name="chevron" size={15} /></Link>
    </Panel>
  );
}

/* --------------------------------------------------------------- details */
const PROVIDER = { google: 'Google', facebook: 'Facebook', apple: 'Apple' };

export function Details() {
  const t = useT();
  const { customer, setCustomer } = useAccount();
  const [name, setName] = useState(customer.name || '');
  const [nameState, setNameState] = useState({});
  const [pw, setPw] = useState({ current: '', password: '', confirm: '' });
  const [pwState, setPwState] = useState({});
  const ways = [customer.hasPassword && t('Email and password'), ...customer.linked.map(p => PROVIDER[p])].filter(Boolean);

  async function saveName(e) {
    e.preventDefault();
    const r = await accountApi('details', { method: 'PUT', body: { name } });
    if (!r.ok) { setNameState({ errors: serverErrors(t, r.data.errors) }); return; }
    setCustomer(r.data.customer);
    setNameState({ saved: true });
  }
  async function savePassword(e) {
    e.preventDefault();
    if (pw.password !== pw.confirm) { setPwState({ errors: { confirm: t('The two passwords do not match.') } }); return; }
    const r = await accountApi('password', { method: 'PUT', body: { current: pw.current, password: pw.password } });
    if (!r.ok) { setPwState({ errors: serverErrors(t, r.data.errors) || { form: t('Something went wrong. Please try again.') } }); return; }
    setCustomer(r.data.customer);
    setPw({ current: '', password: '', confirm: '' });
    setPwState({ saved: true });
  }
  const err = (s, k) => s.errors?.[k] && <span className="field__error">{s.errors[k]}</span>;

  return (
    <>
      <Panel title={t('Account details')}>
        <form onSubmit={saveName} className="acct__detailform" noValidate>
          <label className={`field${nameState.errors?.name ? ' field--error' : ''}`}>
            <span>{t('Name')}</span>
            <input value={name} autoComplete="name" onChange={e => { setName(e.target.value); setNameState({}); }} />
            {err(nameState, 'name')}
          </label>
          <div className="field">
            <span>{t('Email')}</span>
            <p className="acct__readonly">{customer.email}</p>
          </div>
          <div className="field">
            <span>{t('Signs in with')}</span>
            <p className="acct__readonly">{ways.join(', ')}</p>
          </div>
          <div className="acct__actions">
            <button type="submit" className="btn btn--sm" disabled={!name.trim() || name.trim() === customer.name}>{t('Save name')}</button>
            <Saved show={nameState.saved}>{t('Saved.')}</Saved>
          </div>
        </form>
      </Panel>

      <Panel title={customer.hasPassword ? t('Change password') : t('Add a password')}
             lead={customer.hasPassword ? t('Changing it logs you out everywhere else.') : t('Then you can also log in with your email and a password.')}>
        <form onSubmit={savePassword} className="acct__detailform" noValidate>
          {customer.hasPassword && (
            <label className={`field${pwState.errors?.current ? ' field--error' : ''}`}>
              <span>{t('Current password')}</span>
              <input type="password" autoComplete="current-password" value={pw.current} onChange={e => { setPw(p => ({ ...p, current: e.target.value })); setPwState({}); }} />
              {err(pwState, 'current')}
            </label>
          )}
          <label className={`field${pwState.errors?.password ? ' field--error' : ''}`}>
            <span>{t('New password')}</span>
            <input type="password" autoComplete="new-password" value={pw.password} onChange={e => { setPw(p => ({ ...p, password: e.target.value })); setPwState({}); }} />
            {err(pwState, 'password') || <span className="field__hint">{t('At least 8 characters.')}</span>}
          </label>
          <label className={`field${pwState.errors?.confirm ? ' field--error' : ''}`}>
            <span>{t('Confirm new password')}</span>
            <input type="password" autoComplete="new-password" value={pw.confirm} onChange={e => { setPw(p => ({ ...p, confirm: e.target.value })); setPwState({}); }} />
            {err(pwState, 'confirm')}
          </label>
          {pwState.errors?.form && <p className="notice notice--error" role="alert">{pwState.errors.form}</p>}
          <div className="acct__actions">
            <button type="submit" className="btn btn--sm" disabled={!pw.password}>{customer.hasPassword ? t('Change password') : t('Add password')}</button>
            <Saved show={pwState.saved}>{t('Password saved.')}</Saved>
          </div>
        </form>
      </Panel>
    </>
  );
}
