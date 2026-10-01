'use client';

import { useMemo, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import Icon from '../Icon';
import { useCart } from '../../lib/cart';
import { imageUrl, price } from '../../lib/format';

/**
 * One bundle offer.
 *
 * The prices shown here are arithmetic on real variant prices, recalculated as
 * sizes are chosen -- a 5XL coverall costs more than an XS, so a bundle cannot
 * advertise one number. What it never does is send a price anywhere: the
 * server re-derives the discount from the basket lines, so this is a preview
 * of an answer the backend will reach on its own.
 *
 * Every product gets its own size and colour pickers, with options that exist
 * but are out of stock shown disabled rather than hidden -- the same rule the
 * product page uses. "Add bundle to cart" stays disabled until every required
 * choice is made, so the basket can never receive a guess.
 */

/** The variants of one product that match the current size/colour choice. */
function resolve(product, choice) {
  const sizes = product.sizes.filter(s => product.variants.some(v => v.size === s));
  const colors = (product.colors || []).filter(c => product.variants.some(v => v.color === c.name));
  const needsSize = sizes.length > 1;
  const needsColor = colors.length > 1;

  const size = needsSize ? choice.size : (sizes[0] || '');
  const color = needsColor ? choice.color : (colors[0]?.name || '');

  const variant = product.variants.find(v =>
    (!sizes.length || v.size === size) && (!colors.length || v.color === color));

  return { sizes, colors, needsSize, needsColor, size, color, variant };
}

function Picker({ product, choice, onChange }) {
  const { sizes, colors, needsSize, needsColor, size, color } = resolve(product, choice);

  const sizeOk = s => product.variants.some(v =>
    v.size === s && (!color || v.color === color) && v.inStock);
  const colorOk = c => product.variants.some(v =>
    v.color === c && (!size || v.size === size) && v.inStock);

  if (!needsSize && !needsColor) return null;

  return (
    <div className="bprod__picks">
      {needsSize && (
        <div className="bprod__pick">
          <span className="bprod__picklabel" id={`size-${product.id}`}>Size</span>
          <div className="bprod__swatches" role="group" aria-labelledby={`size-${product.id}`}>
            {sizes.map(s => (
              <button
                key={s}
                type="button"
                className="bswatch"
                aria-pressed={size === s}
                disabled={!sizeOk(s)}
                title={sizeOk(s) ? undefined : 'Out of stock'}
                onClick={() => onChange({ ...choice, size: size === s ? '' : s })}
              >{s}</button>
            ))}
          </div>
        </div>
      )}
      {needsColor && (
        <div className="bprod__pick">
          <span className="bprod__picklabel" id={`color-${product.id}`}>Colour</span>
          <div className="bprod__swatches" role="group" aria-labelledby={`color-${product.id}`}>
            {colors.map(c => (
              <button
                key={c.name}
                type="button"
                className="bswatch"
                aria-pressed={color === c.name}
                disabled={!colorOk(c.name)}
                title={colorOk(c.name) ? undefined : 'Out of stock'}
                onClick={() => onChange({ ...choice, color: color === c.name ? '' : c.name })}
              >{c.name}</button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export default function BundleCard({ bundle, products }) {
  const { addMany } = useCart();
  const [choices, setChoices] = useState(() =>
    Object.fromEntries(products.map(p => [p.id, { size: '', color: '' }])));
  const [error, setError] = useState('');

  const state = useMemo(() => {
    const rows = products.map(p => {
      const r = resolve(p, choices[p.id] || { size: '', color: '' });
      const chosen = (!r.needsSize || r.size) && (!r.needsColor || r.color) ? r.variant : null;
      // before a size is picked, quote the cheapest buyable variant
      const cheapest = p.variants.filter(v => v.inStock).sort((a, b) => a.price - b.price)[0];
      return { product: p, ...r, chosen, cheapest, unit: chosen ? chosen.price : cheapest?.price ?? 0 };
    });

    const unavailable = rows.filter(r => !r.cheapest).map(r => r.product.title);
    const ready = rows.every(r => r.chosen && r.chosen.inStock);
    const was = Math.round(rows.reduce((sum, r) => sum + r.unit, 0) * 100) / 100;
    const saving = Math.round(was * bundle.percent) / 100;

    return {
      rows, unavailable, ready, was,
      saving: Math.round(saving * 100) / 100,
      now: Math.round((was - saving) * 100) / 100,
      // true once at least one real choice has been made, so the card can say
      // whether the figures are "from" prices or the ones actually selected
      chosenAny: rows.some(r => r.needsSize ? r.size : r.needsColor ? r.color : false),
      allChosen: rows.every(r => (!r.needsSize || r.size) && (!r.needsColor || r.color)),
    };
  }, [products, choices, bundle.percent]);

  const broken = state.unavailable.length > 0;

  const onAdd = () => {
    if (broken) return;
    const missing = state.rows.find(r => !r.chosen);
    if (missing) { setError(`Choose a size for the ${missing.product.name.toLowerCase()}.`); return; }
    const oos = state.rows.find(r => !r.chosen.inStock);
    if (oos) { setError(`That size of the ${oos.product.name.toLowerCase()} is out of stock.`); return; }
    setError('');
    addMany(
      state.rows.map(r => ({ variantId: r.chosen.id, quantity: 1 })),
      `${bundle.title} bundle added — you saved ${price(state.saving)}`,
    );
  };

  return (
    <article className="bcard" aria-labelledby={`bundle-${bundle.id}`}>
      <div className="bcard__head">
        <h3 className="bcard__title" id={`bundle-${bundle.id}`}>{bundle.title}</h3>
        {bundle.badge && <span className="bcard__badge">{bundle.badge}</span>}
      </div>

      {/* the contents, as pictures, with plus signs between them */}
      <div className="bcard__strip">
        {state.rows.map((r, i) => (
          <div className="bcard__slot" key={r.product.id}>
            {i > 0 && <span className="bcard__plus" aria-hidden="true">+</span>}
            <Link href={`/product/${r.product.slug}`} className="bprod__thumb" aria-label={r.product.title}>
              <Image
                src={imageUrl(r.product.images[0])}
                alt={r.product.title}
                width={240} height={240}
                loading="lazy"
                sizes="110px"
              />
            </Link>
          </div>
        ))}
      </div>

      <p className="bcard__desc">{bundle.description}</p>

      <ul className="bcard__list">
        {state.rows.map(r => (
          <li className="bprod" key={r.product.id}>
            <div className="bprod__row">
              <Link href={`/product/${r.product.slug}`} className="bprod__name">{r.product.title}</Link>
              <span className="bprod__price">
                {price(r.unit)}
                {!r.chosen && r.cheapest && <i aria-hidden="true">+</i>}
              </span>
            </div>
            {r.cheapest
              ? <Picker product={r.product} choice={choices[r.product.id]}
                        onChange={next => { setChoices(c => ({ ...c, [r.product.id]: next })); setError(''); }} />
              : <p className="bprod__gone">Out of stock</p>}
          </li>
        ))}
      </ul>

      <div className="bcard__foot">
        <div className="bcard__prices">
          <s className="bcard__was" aria-label={`Bought separately, ${price(state.was)}`}>{price(state.was)}</s>
          <strong className="bcard__now">{price(state.now)}</strong>
          <span className="bcard__save">Save {price(state.saving)} · {bundle.percent}%</span>
        </div>
        {!state.allChosen && !broken && (
          <p className="bcard__note">Prices from. Pick your sizes for the exact total.</p>
        )}

        <button
          type="button"
          className="btn bcard__cta"
          onClick={onAdd}
          disabled={broken || !state.ready}
          aria-describedby={error ? `bundle-err-${bundle.id}` : undefined}
        >
          {broken ? 'Currently unavailable' : 'Add bundle to cart'}
          {!broken && <Icon name="arrow" size={15} />}
        </button>

        {broken && (
          <p className="bcard__err" role="status">
            {state.unavailable.join(' and ')} {state.unavailable.length > 1 ? 'are' : 'is'} out of stock,
            so this bundle cannot be bought complete.
          </p>
        )}
        {error && <p className="bcard__err" id={`bundle-err-${bundle.id}`} role="alert">{error}</p>}
      </div>
    </article>
  );
}
