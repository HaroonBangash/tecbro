'use client';

import { useMemo, useState } from 'react';
import Image from 'next/image';
import Link from '../lib/i18n/Link';
import Icon from './Icon';
import { useCart } from '../lib/cart';
import { imageUrl } from '../lib/format';
import { unitPrice as saleUnit } from '../lib/bundles';
import { Money } from '../lib/currency';
import { useT } from '../lib/i18n/client';

/**
 * Make your own kit, on every product page (Nov 2026, at the shop's request):
 * one product from each category -- a coverall, a jacket, bib overalls,
 * gloves, headwear -- never two from the same one.
 *
 * The rule is the layout: one row per category, and each row holds a single
 * choice. The product being looked at fills its own category's row; every
 * other row is a list of that category's products, or none. Sizes (and a
 * colour, where a product has more than one) are chosen per row, and the whole
 * kit goes into the basket in one go.
 *
 * Nothing is priced here that the server does not price itself: the figures
 * are the products' own prices with the sale taken off, as the basket does.
 * A kit that happens to match one of the shop's bundles gets that bundle's
 * saving in the basket, worked out there (server/src/bundles.js).
 */

const cents = n => Math.round(n * 100);
const money = c => Math.round(c) / 100;

function optionsOf(p) {
  const sizes = (p.sizes || []).filter(s => p.variants.some(v => v.size === s && v.inStock));
  const colors = (p.colors || []).filter(c => p.variants.some(v => v.color === c.name && v.inStock));
  return { sizes, colors, needsSize: sizes.length > 1, needsColor: colors.length > 1 };
}

/** the variant for a row's choices, or null while one is still missing */
function variantOf(p, choice = {}) {
  const { sizes, colors, needsSize, needsColor } = optionsOf(p);
  if ((needsSize && !choice.size) || (needsColor && !choice.color)) return null;
  const size = needsSize ? choice.size : sizes[0];
  const color = needsColor ? choice.color : colors[0]?.name;
  return p.variants.find(v => v.inStock && (!size || v.size === size) && (!color || v.color === color)) || null;
}

function Options({ product, choice, onChange }) {
  const t = useT();
  const { sizes, colors, needsSize, needsColor } = optionsOf(product);
  if (!needsSize && !needsColor) return null;
  return (
    <span className="mkit__opts">
      {needsColor && (
        <select className="kit__size" value={choice.color || ''} onChange={e => onChange({ ...choice, color: e.target.value })}
                aria-label={t('Colour for {name}', { name: product.title })}>
          <option value="">{t('Choose a colour')}</option>
          {colors.map(c => <option key={c.name} value={c.name}>{t(c.name)}</option>)}
        </select>
      )}
      {needsSize && (
        <select className="kit__size" value={choice.size || ''} onChange={e => onChange({ ...choice, size: e.target.value })}
                aria-label={t('Size for {name}', { name: product.title })}>
          <option value="">{t('Choose a size')}</option>
          {sizes.map(s => <option key={s} value={s}>{s}</option>)}
        </select>
      )}
    </span>
  );
}

export default function MakeYourKit({ product, categories }) {
  const t = useT();
  const { addMany } = useCart();
  /* category slug -> the chosen product's id ('' = none from it) */
  const [picked, setPicked] = useState({});
  const [choice, setChoice] = useState({});      // product id -> { size, color }
  const [note, setNote] = useState('');

  const rows = useMemo(() => categories.map(c => {
    const own = c.slug === product.category;
    const chosen = own ? product : c.products.find(p => String(p.id) === String(picked[c.slug])) || null;
    return { ...c, own, chosen };
  }), [categories, picked, product]);

  const inKit = rows.filter(r => r.chosen);
  const price = p => variantOf(p, choice[p.id])?.price ?? p.minPrice;
  const lines = inKit.map(r => saleUnit(r.chosen, price(r.chosen)));
  const was = money(lines.reduce((n, u) => n + cents(u.list), 0));
  const off = money(lines.reduce((n, u) => n + cents(u.off), 0));
  const now = money(cents(was) - cents(off));

  const pick = (slug, id) => { setPicked(v => ({ ...v, [slug]: id })); setNote(''); };
  const setFor = (id, c) => { setChoice(v => ({ ...v, [id]: c })); setNote(''); };

  const add = () => {
    if (inKit.length < 2) { setNote(t('Choose at least one more product from another category.')); return; }
    const out = [];
    for (const r of inKit) {
      const p = r.chosen;
      const { needsSize, needsColor } = optionsOf(p);
      const c = choice[p.id] || {};
      if (needsColor && !c.color) { setNote(t('Choose a colour for the {name}.', { name: p.title })); return; }
      if (needsSize && !c.size) { setNote(t('Choose a size for the {name}.', { name: p.title })); return; }
      const v = variantOf(p, c);
      if (!v) { setNote(t('That option of the {name} is out of stock.', { name: p.title })); return; }
      out.push({ variantId: v.id, quantity: 1 });
    }
    setNote('');
    addMany(out, t('Your kit of {count} items was added', { count: out.length }));
  };

  return (
    /* folded by default, like Complete the kit above it */
    <details className="kit kit--fold mkit">
      <summary className="kit__head">
        <span className="kit__headtext">
          <h2 className="h-card">{t('Make your own kit')}</h2>
          <span className="kit__sub">{t('Pick one product from each category, choose the sizes, and add the whole kit to your basket at once.')}</span>
        </span>
        <Icon name="chevron" size={18} stroke={2} />
      </summary>

      <div className="kit__body">
        <ul className="kit__list">
          {rows.map(r => (
            <li key={r.slug} className={`kit__row mkit__row${r.own ? ' kit__row--this' : ''}${r.chosen ? '' : ' is-off'}`}>
              <span className="kit__thumb">
                {r.chosen
                  ? <Image src={imageUrl(r.chosen.image)} alt="" width={120} height={120} sizes="64px" loading="lazy" />
                  : <Icon name="plus" size={20} />}
              </span>
              <span className="kit__text">
                <span className="mkit__cat">{r.name}</span>
                {r.own ? (
                  <>
                    <b>{product.title}</b>
                    <i>{t('This item')}</i>
                  </>
                ) : (
                  <select className="kit__size mkit__pick" value={picked[r.slug] || ''} onChange={e => pick(r.slug, e.target.value)}
                          aria-label={t('Choose from {category}', { category: r.name })}>
                    <option value="">{t('None from {category}', { category: r.name.toLowerCase() })}</option>
                    {r.products.map(p => <option key={p.id} value={p.id}>{p.title}</option>)}
                  </select>
                )}
                {r.chosen && <Options product={r.chosen} choice={choice[r.chosen.id] || {}} onChange={c => setFor(r.chosen.id, c)} />}
                {r.chosen && !r.own && (
                  <Link href={`/product/${r.chosen.slug}`} className="mkit__view">{t('View product')}</Link>
                )}
              </span>
              <span className="kit__price">{r.chosen ? <Money usd={saleUnit(r.chosen, price(r.chosen)).now} /> : '—'}</span>
            </li>
          ))}
        </ul>

        <aside className="kit__quote">
          <div className="summary__row"><span>{t('Items in your kit')}</span><span>{inKit.length}</span></div>
          {off > 0 && (
            <>
              <div className="summary__row"><span>{t('Bought separately')}</span><span><Money usd={was} /></span></div>
              <div className="summary__row summary__row--save"><span>{t('Sale')}</span><span>−<Money usd={off} /></span></div>
            </>
          )}
          <div className="summary__row summary__row--total"><span>{t('Kit price')}</span><span><Money usd={now} /></span></div>
          <button type="button" className="btn btn--block btn--sm kit__cta" onClick={add}>
            {t('Add the kit to basket')}<Icon name="arrow" size={15} />
          </button>
          {note && <p className="kit__note" role="alert">{note}</p>}
          <p className="fineprint kit__fine">
            {t('One product per category. Any sale or kit saving is taken off in your basket.')}
          </p>
        </aside>
      </div>
    </details>
  );
}
