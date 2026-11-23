'use client';

import { useState } from 'react';
import Image from 'next/image';
import Link from '../lib/i18n/Link';
import Icon from './Icon';
import { useCart } from '../lib/cart';
import { imageUrl } from '../lib/format';
import { unitPrice as saleUnit } from '../lib/bundles';
import { Money, useCurrency } from '../lib/currency';
import { useT } from '../lib/i18n/client';

/**
 * Complete the kit, on a product page.
 *
 * This is what the homepage bundle section became. A recommendation is worth
 * more here than there: it can be about the thing you are actually looking at,
 * rather than four offers you have to read before one of them applies.
 *
 * The discount is not invented here. server/src/bundles.js derives it from
 * whatever is in the basket, so adding these products gets the same saving as
 * assembling them any other way, and it survives the checkout. The figures
 * below are a preview of an answer the backend reaches on its own.
 *
 * That preview has to agree with the backend, which constrains two things:
 *
 *  - The product being looked at is PART of the kit and is added with the
 *    rest. applyBundles() takes `Math.min(...available)` across the bundle's
 *    products, so a basket missing one of them earns nothing at all. Leaving
 *    the viewed product out would quote a saving the basket could never pay.
 *  - The saving only exists while the whole set is there, which is why
 *    unticking one says so rather than quietly charging full price.
 */

const cents = n => Math.round(n * 100);
const money = c => Math.round(c) / 100;

/** The sizes a product actually has in stock, in wearing order. */
function sizesOf(p) {
  const run = p.sizes.filter(s => p.variants.some(v => v.size === s && v.inStock));
  return run.length > 1 ? run : [];     // one size needs no choosing
}

/** Can this be bought at all? Deliberately not "has a size been picked yet". */
const inStock = p => p.variants.some(v => v.inStock);

/** A size run, or nothing where the garment comes one way only. */
function SizeSelect({ product, value, onChange, disabled }) {
  const t = useT();
  const run = sizesOf(product);
  if (!run.length) return null;
  return (
    <select
      className="kit__size"
      value={value || ''}
      disabled={disabled}
      onChange={e => onChange(e.target.value)}
      aria-label={t('Size for {name}', { name: product.title })}
    >
      <option value="">{t('Choose a size')}</option>
      {run.map(s => <option key={s} value={s}>{s}</option>)}
    </select>
  );
}

export default function CompleteTheKit({ product, bundle, suggestions }) {
  const { format } = useCurrency();
  const t = useT();
  const { addMany } = useCart();
  const [on, setOn] = useState(() => new Set(suggestions.filter(inStock).map(s => s.id)));
  const [size, setSize] = useState({});
  const [note, setNote] = useState('');

  const chosen = suggestions.filter(s => on.has(s.id));
  /* what would go in the basket: the kit is this product plus what is ticked */
  const basket = [product, ...chosen];

  const toggle = id => {
    setNote('');
    setOn(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const setSizeFor = (id, value) => { setSize(v => ({ ...v, [id]: value })); setNote(''); };

  /**
   * The variant to add. A product with a size run needs one chosen -- picking
   * the cheapest on someone's behalf is how a kit arrives in the wrong size.
   */
  const pick = p => {
    const stock = p.variants.filter(v => v.inStock);
    const run = sizesOf(p);
    if (!run.length) return [...stock].sort((a, b) => a.price - b.price)[0] || null;
    const want = size[p.id];
    return want ? stock.find(v => v.size === want) || null : null;
  };

  /**
   * What a row costs: the chosen size's price, not the cheapest one.
   *
   * Sizes are not all one price -- the big end of the run costs more -- and the
   * server prices the variant that actually goes in the basket. Quoting
   * `minPrice` after someone has picked a 3XL promises a total the basket will
   * not honour, so the preview follows the selection and only falls back to
   * "from" pricing while no size has been chosen.
   */
  const unitPrice = p => pick(p)?.price ?? p.minPrice;

  /* List, then the sale, then the bundle ladder on what is left -- the order
     priceBasket() uses. Running the ladder on the list price promises a saving
     the basket does not give: with a sale on it under-promised by thirty-four
     dollars on a three-product kit. */
  const lines = basket.map(p => saleUnit(p, unitPrice(p)));
  const was = money(lines.reduce((sum, u) => sum + cents(u.list), 0));
  const saleOff = money(lines.reduce((sum, u) => sum + cents(u.off), 0));
  const afterSale = money(cents(was) - cents(saleOff));

  // the ladder only pays out on a complete set
  const complete = chosen.length === suggestions.length;
  const percent = complete ? bundle.percent : 0;
  const bundleOff = money(Math.round(cents(afterSale) * percent / 100));
  const saving = money(cents(saleOff) + cents(bundleOff));
  const quote = {
    was, saleOff, bundleOff, saving,
    now: money(cents(was) - cents(saving)), percent, complete,
  };

  const addKit = () => {
    const lines = [];
    for (const p of basket) {
      if (!inStock(p)) { setNote(t('{name} is out of stock.', { name: p.title })); return; }
      if (sizesOf(p).length && !size[p.id]) {
        setNote(t('Choose a size for the {name}.', { name: (p.name || p.title).toLowerCase() }));
        return;
      }
      const v = pick(p);
      if (!v) { setNote(t('That size of the {name} is out of stock.', { name: (p.name || p.title).toLowerCase() })); return; }
      lines.push({ variantId: v.id, quantity: 1 });
    }
    setNote('');
    addMany(lines, quote.complete
      ? t('Kit added — you saved {amount}', { amount: format(quote.saving) })
      : lines.length > 1 ? t('{count} items added', { count: lines.length }) : t('1 item added'));
  };

  return (
    /* Folded by default (Nov 2026): the open panel took a screen of its own
       on the product page, so it is one row -- title, offer, chevron -- like
       the Description and Reviews rows on a phone, and opens on a click. */
    <details className="kit kit--fold">
      <summary className="kit__head">
        <span className="kit__headtext">
          <h2 className="h-card">{t('Complete the kit')}</h2>
          <span className="kit__sub">
            {t('Add the rest of the {name} and {percent}% comes off the set.', { name: bundle.title.toLowerCase(), percent: bundle.percent })}
          </span>
        </span>
        <Icon name="chevron" size={18} stroke={2} />
      </summary>

      <div className="kit__body">
        <ul className="kit__list">
          {/* the product being looked at: always in the kit, so no tick to
              clear -- but it still needs a size like anything else */}
          <li className="kit__row kit__row--this">
            <span className="kit__thumb">
              <Image src={imageUrl(product.images[0])} alt="" width={120} height={120} sizes="64px" />
            </span>
            <span className="kit__text">
              <b>{product.title}</b>
              {product.sku && <span className="sku">{t('SKU {sku}', { sku: product.sku })}</span>}
              <i>{t('This item')}</i>
              <SizeSelect product={product} value={size[product.id]}
                          onChange={v => setSizeFor(product.id, v)} />
            </span>
            <span className="kit__price"><Money usd={unitPrice(product)} /></span>
          </li>

          {suggestions.map(s => {
            const checked = on.has(s.id);
            const available = inStock(s);
            return (
              <li className={`kit__row${checked ? '' : ' is-off'}`} key={s.id}>
                <label className="kit__tick">
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={!available}
                    onChange={() => toggle(s.id)}
                    aria-label={t('Include {name}', { name: s.title })}
                  />
                  <span aria-hidden="true"><Icon name="check" size={13} /></span>
                </label>
                <span className="kit__thumb">
                  <Image src={imageUrl(s.images[0])} alt="" width={120} height={120} loading="lazy" sizes="64px" />
                </span>
                <span className="kit__text">
                  <Link href={`/product/${s.slug}`}><b>{s.title}</b></Link>
                  {s.sku && <span className="sku">{t('SKU {sku}', { sku: s.sku })}</span>}
                  {sizesOf(s).length
                    ? <SizeSelect product={s} value={size[s.id]}
                                  onChange={v => setSizeFor(s.id, v)} disabled={!checked} />
                    : <i>{available ? s.categoryName : t('Out of stock')}</i>}
                </span>
                <span className="kit__price"><Money usd={unitPrice(s)} /></span>
              </li>
            );
          })}
        </ul>

        <aside className="kit__quote">
          <div className="summary__row"><span>{t('Bought separately')}</span><span><Money usd={quote.was} /></span></div>
          {quote.saleOff > 0 && (
            <div className="summary__row summary__row--save">
              <span>{t('Sale')}</span><span>−<Money usd={quote.saleOff} /></span>
            </div>
          )}
          <div className={`summary__row${quote.bundleOff ? ' summary__row--save' : ''}`}>
            <span>{t('Kit saving')}{quote.percent ? ` · ${quote.percent}%` : ''}</span>
            <span>{quote.bundleOff ? <>−<Money usd={quote.bundleOff} /></> : '—'}</span>
          </div>
          <div className="summary__row summary__row--total"><span>{t('Kit price')}</span><span><Money usd={quote.now} /></span></div>

          {!quote.complete && (
            <p className="fineprint kit__warn">
              {t('The {percent}% applies to the whole set. Add the rest to claim it.', { percent: bundle.percent })}
            </p>
          )}

          <button type="button" className="btn btn--block btn--sm kit__cta" onClick={addKit}>
            {quote.complete ? t('Add the kit') : basket.length === 1 ? t('Add 1 item') : t('Add {count} items', { count: basket.length })}
            <Icon name="arrow" size={15} />
          </button>
          {note && <p className="kit__note" role="alert">{note}</p>}
          <p className="fineprint kit__fine">
            {t('Sizes are chosen per product. The saving is applied in your basket and at checkout.')}
          </p>
          {/* The bundle page is the long form of this panel -- every product
              with its own size picker. It lost its way in when the homepage
              section went, so the kit is what links to it now. */}
          <Link href={bundle.href} className="kit__more">
            {t('See the whole {name}', { name: bundle.title.toLowerCase() })}
            <Icon name="arrow" size={13} />
          </Link>
        </aside>
      </div>
    </details>
  );
}
