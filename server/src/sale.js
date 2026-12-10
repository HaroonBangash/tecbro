/**
 * The sale.
 *
 * Which products are reduced, and by how much, is content -- so the shop owner
 * turns the sale on, off, and changes what is in it without a deploy. There is
 * no `sale` column on a product: a sale is a thing the shop is running, not a
 * property of a garment, and it ends.
 *
 * The discount is derived here, inside priceBasket(), for the same reason
 * bundles are: the browser sends variant ids and quantities and nothing else,
 * so nothing the customer can edit decides what comes off the price. The
 * storefront shows a reduced price by doing this same arithmetic on the way
 * out; this is what the basket and the order actually charge.
 *
 * Order matters. The sale comes off first and the bundle ladder is then worked
 * out on the reduced prices, so a product that is both in the sale and in a
 * bundle is discounted once at the sale price rather than twice. That is the
 * conservative way round -- it can only ever discount less than doing it the
 * other way, never more.
 */
import { saleDefinition } from './db.js';

export { saleDefinition };

const cents = n => Math.round(n * 100);
const money = c => Math.round(c) / 100;

/** Is this slug reduced right now? */
export function onSale(slug, def = saleDefinition()) {
  return !!def && !!def.percents[slug];
}

/**
 * What comes off a priced basket, and the per-unit prices the rest of the
 * pricing should use.
 *
 * Returns the discount, a line for the receipt, and `adjusted` -- the same
 * items with sale prices in place, which is what the bundle ladder then runs
 * on so the two cannot stack.
 */
export function applySale(items, def = saleDefinition()) {
  if (!def || !items.length) return { discount: 0, applied: null, adjusted: items };

  let off = 0;
  let units = 0;
  const used = new Set();   // the discounts in this basket, for the receipt line
  const adjusted = items.map(line => {
    const pct = def.percents[line.productSlug];   /* each product its own discount (db.js saleDefinition) */
    if (!pct) return line;
    used.add(pct);
    const unit = cents(line.price);
    /* a custom size's extra is not reduced: the sale is on the garment */
    /* the garment's sale price is whole dollars, rounded down (db.js salePart) */
    const garment = unit - cents(line.customExtra || 0);
    const reduced = Math.round(garment * (100 - pct) / 100);
    const cut = garment - (Math.floor(reduced / 100) * 100 || reduced);
    off += cut * line.quantity;
    units += line.quantity;
    return { ...line, price: money(unit - cut), lineTotal: money((unit - cut) * line.quantity) };
  });

  if (!off) return { discount: 0, applied: null, adjusted: items };

  return {
    discount: money(off),
    /* one discount across the basket: "Winter sale · 20%"; several: "up to 30%" */
    applied: { id: 'sale', title: def.title, percent: Math.max(...used), uniform: used.size === 1, units, amount: money(off) },
    adjusted,
  };
}
