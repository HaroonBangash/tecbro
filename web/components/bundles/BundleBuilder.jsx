'use client';

import { useMemo, useState } from 'react';
import Image from 'next/image';
import Link from '../../lib/i18n/Link';
import Icon from '../Icon';
import { useCart } from '../../lib/cart';
import { imageUrl } from '../../lib/format';
import { quote } from '../../lib/bundles';
import { Money, useCurrency } from '../../lib/currency';
import { useT } from '../../lib/i18n/client';

/**
 * Choosing sizes for a bundle, and buying it.
 *
 * This is the work that used to sit inside the homepage card. It needs room:
 * three or four garments, each with its own size run and sometimes a colour,
 * is a page rather than a tile.
 *
 * The totals here recalculate as choices are made, because a 5XL coverall
 * costs more than an XS and a bundle cannot advertise one number. What it never
 * does is send a price anywhere -- the server re-derives the discount from the
 * basket lines, so this is a preview of an answer the backend reaches on its
 * own, not an instruction to it.
 */

function options(product) {
  const sizes = product.sizes.filter(s => product.variants.some(v => v.size === s));
  const colors = (product.colors || []).filter(c => product.variants.some(v => v.color === c.name));
  return { sizes, colors, needsSize: sizes.length > 1, needsColor: colors.length > 1 };
}

function resolve(product, choice) {
  const { sizes, colors, needsSize, needsColor } = options(product);
  const size = needsSize ? choice.size : (sizes[0] || '');
  const color = needsColor ? choice.color : (colors[0]?.name || '');
  const variant = product.variants.find(v =>
    (!sizes.length || v.size === size) && (!colors.length || v.color === color));
  return { sizes, colors, needsSize, needsColor, size, color, variant };
}

export default function BundleBuilder({ bundle }) {
  const { format } = useCurrency();
  const t = useT();
  const { addMany } = useCart();
  const [choices, setChoices] = useState(() =>
    Object.fromEntries(bundle.products.map(p => [p.id, { size: '', color: '' }])));
  const [error, setError] = useState('');

  const state = useMemo(() => {
    const rows = bundle.products.map(p => {
      const r = resolve(p, choices[p.id] || { size: '', color: '' });
      const chosen = (!r.needsSize || r.size) && (!r.needsColor || r.color) ? r.variant : null;
      const cheapest = p.variants.filter(v => v.inStock).sort((a, b) => a.price - b.price)[0];
      return { product: p, ...r, chosen, cheapest, unit: chosen ? chosen.price : cheapest?.price ?? 0 };
    });

    const unavailable = rows.filter(r => !r.cheapest).map(r => r.product.title);
    // the product goes with the price so the sale can be applied per line
    const q = quote(rows.map(r => ({ product: r.product, price: r.unit })), bundle.percent);

    return {
      rows, unavailable, ...q,
      ready: rows.every(r => r.chosen && r.chosen.inStock),
      allChosen: rows.every(r => (!r.needsSize || r.size) && (!r.needsColor || r.color)),
    };
  }, [bundle, choices]);

  const broken = state.unavailable.length > 0;

  const setChoice = (id, next) => {
    setChoices(c => ({ ...c, [id]: next }));
    setError('');
  };

  const onAdd = () => {
    if (broken) return;
    const missing = state.rows.find(r => !r.chosen);
    if (missing) {
      setError(t('Choose a size for the {name}.', { name: missing.product.name.toLowerCase() }));
      return;
    }
    const oos = state.rows.find(r => !r.chosen.inStock);
    if (oos) {
      setError(t('That size of the {name} is out of stock.', { name: oos.product.name.toLowerCase() }));
      return;
    }
    setError('');
    addMany(
      state.rows.map(r => ({ variantId: r.chosen.id, quantity: 1 })),
      t('{name} bundle added — you saved {amount}', { name: bundle.title, amount: format(state.saving) }),
    );
  };

  return (
    <div className="bbuild">
      <div className="bbuild__items">
        {state.rows.map(r => {
          const sizeOk = s => r.product.variants.some(v =>
            v.size === s && (!r.color || v.color === r.color) && v.inStock);
          const colorOk = c => r.product.variants.some(v =>
            v.color === c && (!r.size || v.size === r.size) && v.inStock);

          return (
            <section className="bitem" key={r.product.id} aria-labelledby={`item-${r.product.id}`}>
              <Link href={`/product/${r.product.slug}`} className="bitem__media" aria-label={r.product.title}>
                <Image
                  src={imageUrl(r.product.images[0])}
                  alt={r.product.title}
                  width={400} height={400}
                  sizes="(max-width: 767px) 90px, 150px"
                />
              </Link>

              <div className="bitem__body">
                <div className="bitem__top">
                  <h2 className="bitem__name" id={`item-${r.product.id}`}>
                    <Link href={`/product/${r.product.slug}`}>{r.product.title}</Link>
                  </h2>
                  {/* the chosen size's code once picked */}
                  <span className="sku">{t('SKU {sku}', { sku: r.chosen?.sku || r.product.sku })}</span>
                  <span className="bitem__price"><Money usd={r.unit} /></span>
                </div>
                {r.product.tagline && <p className="bitem__tag">{r.product.tagline}</p>}

                {!r.cheapest && <p className="bitem__gone">{t('Out of stock')}</p>}

                {r.cheapest && r.needsSize && (
                  <div className="bitem__pick">
                    <span className="bitem__picklabel" id={`s-${r.product.id}`}>{t('Size')}</span>
                    <div className="bitem__swatches" role="group" aria-labelledby={`s-${r.product.id}`}>
                      {r.sizes.map(s => (
                        <button
                          key={s}
                          type="button"
                          className="bswatch"
                          aria-pressed={r.size === s}
                          disabled={!sizeOk(s)}
                          title={sizeOk(s) ? undefined : t('Out of stock')}
                          onClick={() => setChoice(r.product.id,
                            { ...choices[r.product.id], size: r.size === s ? '' : s })}
                        >{s}</button>
                      ))}
                    </div>
                  </div>
                )}

                {r.cheapest && r.needsColor && (
                  <div className="bitem__pick">
                    <span className="bitem__picklabel" id={`c-${r.product.id}`}>{t('Colour')}</span>
                    <div className="bitem__swatches" role="group" aria-labelledby={`c-${r.product.id}`}>
                      {r.colors.map(c => (
                        <button
                          key={c.name}
                          type="button"
                          className="bswatch"
                          aria-pressed={r.color === c.name}
                          disabled={!colorOk(c.name)}
                          title={colorOk(c.name) ? undefined : t('Out of stock')}
                          onClick={() => setChoice(r.product.id,
                            { ...choices[r.product.id], color: r.color === c.name ? '' : c.name })}
                        >{t(c.name)}</button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </section>
          );
        })}
      </div>

      {/* the summary follows on a phone and sticks alongside on a desktop */}
      <aside className="bbuild__sum">
        <h2 className="h-card">{t('Bundle total')}</h2>

        <div className="summary__row"><span>{t('Bought separately')}</span><span><Money usd={state.was} /></span></div>
        {/* Two lines when part of the set is in the sale, because that is two
            discounts and the basket itemises them the same way. */}
        {state.saleOff > 0 && (
          <div className="summary__row summary__row--save">
            <span>{t('Sale')}</span><span>−<Money usd={state.saleOff} /></span>
          </div>
        )}
        <div className="summary__row summary__row--save">
          <span>{t('Bundle saving · {percent}%', { percent: bundle.percent })}</span><span>−<Money usd={state.bundleOff} /></span>
        </div>
        <div className="summary__row summary__row--total"><span>{t('Bundle price')}</span><span><Money usd={state.now} /></span></div>

        {!state.allChosen && !broken && (
          <p className="fineprint" style={{ marginTop: 10 }}>
            {t('Prices from. Pick every size for the exact total.')}
          </p>
        )}

        <button
          type="button"
          className="btn btn--block bbuild__cta"
          onClick={onAdd}
          disabled={broken || !state.ready}
        >
          {broken ? t('Currently unavailable') : t('Add bundle to cart')}
          {!broken && <Icon name="arrow" size={16} />}
        </button>

        {broken && (
          <p className="bcard__err" role="status">
            {state.unavailable.length > 1
              ? t('{names} are out of stock, so this bundle cannot be bought complete.', { names: state.unavailable.join(` ${t('and')} `) })
              : t('{names} is out of stock, so this bundle cannot be bought complete.', { names: state.unavailable.join(` ${t('and')} `) })}
          </p>
        )}
        {error && <p className="bcard__err" role="alert">{error}</p>}

        <p className="fineprint" style={{ marginTop: 16 }}>
          {t('The saving is applied in your basket and at checkout, not just here.')}
        </p>
      </aside>
    </div>
  );
}
