'use client';

import { useMemo, useState } from 'react';
import Image from 'next/image';
import Link from '../lib/i18n/Link';
import Icon from './Icon';
import { useCart } from '../lib/cart';
import { imageUrl } from '../lib/format';
import { Money } from '../lib/currency';

const CM_PER_IN = 2.54;
const round1 = n => Math.round(n * 10) / 10;

/**
 * The custom-size form: one box for each measurement in the product's size
 * chart (`fields`, from customFields()), in inches or centimetres, an
 * optional note, the colour where there is a choice, and the quantity.
 *
 * Priced as the product's largest size in that colour -- the dearest variant,
 * which the server charges whatever is sent from here. Each box says the
 * range our own sizes cover, and refuses a figure that can only be a slip
 * (under half the smallest, or over half again the largest), the same bounds
 * the server holds the order to.
 */
export default function CustomSizeForm({ product, fields }) {
  const { addCustom } = useCart();
  const colors = product.colors || [];
  const [color, setColor] = useState(colors[0]?.name || '');
  const [unit, setUnit] = useState('in');
  const [values, setValues] = useState({});
  const [note, setNote] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [errors, setErrors] = useState({});
  const [added, setAdded] = useState(false);

  /* the largest size: the dearest variant in the colour chosen */
  const variant = useMemo(() => (product.variants || [])
    .filter(v => !colors.length || v.color === color)
    .sort((a, b) => b.price - a.price || b.id - a.id)[0], [product.variants, colors.length, color]);
  const sale = product.salePercent > 0 ? product.salePercent : 0;
  const unitPrice = variant ? Math.round(variant.price * (100 - sale)) / 100 : 0;

  const scale = unit === 'cm' ? CM_PER_IN : 1;
  const bounds = f => [round1((f.min / 2) * scale), round1(f.max * 1.5 * scale)];
  const shown = n => round1(n * scale);

  /* switching units converts what is already typed, so nothing is lost */
  const switchUnit = next => {
    if (next === unit) return;
    const k = next === 'cm' ? CM_PER_IN : 1 / CM_PER_IN;
    setValues(v => Object.fromEntries(Object.entries(v).map(([n, x]) => [n, x === '' ? '' : String(round1(Number(x) * k))])));
    setErrors({});
    setUnit(next);
  };

  const check = () => {
    const out = {};
    for (const f of fields) {
      const raw = values[f.name];
      const v = Number(raw);
      const [low, high] = bounds(f);
      if (raw === undefined || raw === '' || !Number.isFinite(v) || v <= 0) out[f.name] = `Enter your ${f.name.toLowerCase()}.`;
      else if (v < low || v > high) out[f.name] = `That looks off: between ${low} and ${high} ${unit}.`;
    }
    return out;
  };

  const submit = e => {
    e.preventDefault();
    const found = check();
    setErrors(found);
    if (Object.keys(found).length) {
      document.getElementById(`csz-${fields.find(f => found[f.name]).name}`)?.focus();
      return;
    }
    if (!variant) return;
    addCustom(variant.id, quantity, {
      unit,
      values: Object.fromEntries(fields.map(f => [f.name, round1(Number(values[f.name]))])),
      ...(note.trim() ? { note: note.trim() } : {}),
    }, `${product.title}, custom size, added to your basket`);
    setAdded(true);
  };

  return (
    <form className="csz__grid" onSubmit={submit} noValidate>
      {/* ------------------------------------------------ what is being made */}
      <aside className="csz__product">
        <Link href={`/product/${product.slug}`} className="csz__shot">
          <Image src={imageUrl(product.images?.[0])} alt="" width={480} height={480} sizes="(max-width: 767px) 40vw, 360px" />
        </Link>
        <div className="csz__product-text">
          {product.categoryName && <p className="csz__cat">{product.categoryName}</p>}
          <h2 className="csz__title"><Link href={`/product/${product.slug}`}>{product.title}</Link></h2>
          <p className="csz__price">
            {sale > 0 && variant && <s><Money usd={variant.price} /></s>}
            <Money usd={unitPrice} />
          </p>
          <p className="csz__fine">Custom sizes are priced as our largest size.</p>
        </div>
      </aside>

      {/* ------------------------------------------------- the measurements */}
      <div className="csz__form">
        {colors.length > 1 && (
          <fieldset className="csz__set">
            <legend className="pdp__label">Colour</legend>
            <div className="swatches">
              {colors.map(c => (
                <button key={c.name} type="button" className="swatch" aria-pressed={color === c.name}
                        onClick={() => setColor(c.name)}>
                  {c.name}
                </button>
              ))}
            </div>
          </fieldset>
        )}

        <div className="csz__head">
          <h2 className="csz__h">Your measurements</h2>
          <div className="csz__units" role="group" aria-label="Units">
            {[['in', 'Inches'], ['cm', 'Centimetres']].map(([u, label]) => (
              <button key={u} type="button" aria-pressed={unit === u} onClick={() => switchUnit(u)}>{label}</button>
            ))}
          </div>
        </div>
        <p className="csz__lead">
          Body measurements, taken with a soft tape over one thin layer: see{' '}
          <a href="#how-to-measure">how to measure</a> below. We add the room the garment needs.
        </p>

        <div className="csz__fields">
          {fields.map(f => (
            <div className={`csz__field${errors[f.name] ? ' has-error' : ''}`} key={f.name}>
              <label htmlFor={`csz-${f.name}`}>{f.name}</label>
              <div className="csz__input">
                <input
                  id={`csz-${f.name}`} type="number" inputMode="decimal" step="0.1" min="0"
                  value={values[f.name] ?? ''}
                  onChange={e => { setValues(v => ({ ...v, [f.name]: e.target.value })); setAdded(false); }}
                  aria-invalid={!!errors[f.name]}
                  aria-describedby={`csz-${f.name}-hint`}
                />
                <span className="csz__unit" aria-hidden="true">{unit}</span>
              </div>
              <p className="csz__hint" id={`csz-${f.name}-hint`}>
                {errors[f.name] || `Our sizes run ${shown(f.min)} to ${shown(f.max)} ${unit}.`}
              </p>
              {f.how && <p className="csz__how">{f.how}</p>}
            </div>
          ))}
        </div>

        <div className="csz__field csz__field--note">
          <label htmlFor="csz-note">Anything else? <span>(optional)</span></label>
          <textarea id="csz-note" rows={3} maxLength={300} value={note} onChange={e => setNote(e.target.value)}
                    placeholder="For example: a longer leg, or room for a thick layer underneath" />
        </div>

        <p className="csz__final">
          <Icon name="return" size={16} />
          <span>
            <b>Custom sizes cannot be returned.</b> Each one is made to your measurements, for you
            alone, so please measure carefully. <Link href="/returns-policy">Returns policy</Link>
          </span>
        </p>

        <div className="csz__buy">
          <div className="qty">
            <button type="button" onClick={() => setQuantity(q => Math.max(1, q - 1))} aria-label="Decrease quantity">
              <Icon name="minus" size={15} />
            </button>
            <input type="number" min="1" max="99" value={quantity} aria-label="Quantity"
                   onChange={e => setQuantity(Math.max(1, Math.min(99, Number(e.target.value) || 1)))} />
            <button type="button" onClick={() => setQuantity(q => Math.min(99, q + 1))} aria-label="Increase quantity">
              <Icon name="plus" size={15} />
            </button>
          </div>
          <button type="submit" className="btn btn--primary csz__add" disabled={!variant}>
            <Icon name="bag" size={18} />Add to basket
          </button>
        </div>
        {added && (
          <p className="csz__done" role="status">
            <Icon name="check" size={16} /> Added. <Link href="/cart">View basket</Link> or <Link href={`/product/${product.slug}`}>back to the product</Link>.
          </p>
        )}
      </div>
    </form>
  );
}
