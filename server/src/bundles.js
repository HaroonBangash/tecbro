/**
 * Bundle discounts.
 *
 * The browser sends nothing but variant ids and quantities, so the discount
 * has to be *derived* here from what is actually in the basket. Nothing the
 * customer can edit decides what comes off the price. That is also why this
 * runs inside priceBasket(): /api/cart and /api/orders both go through that
 * one function, so the cart, the checkout and the stored order cannot disagree
 * about the total.
 *
 * A side effect of deriving it rather than flagging it: someone who assembles
 * the same three products by hand gets the same discount as someone who
 * pressed "add bundle". That is the correct behaviour for a bundle offer, and
 * it means there is no "bundle state" to lose between the homepage and
 * checkout.
 */
import { getContent } from './db.js';

/** Fallback ladder, used when the content block does not state its own. */
const DEFAULT_TIERS = { 2: 5, 3: 10, 4: 15 };

const cents = n => Math.round(n * 100);
const money = c => Math.round(c) / 100;

/** The configured bundles, or [] when none are set up. */
export function bundleDefinitions() {
  const block = getContent('home.bundles') || {};
  const tiers = block.tiers && typeof block.tiers === 'object' ? block.tiers : DEFAULT_TIERS;

  return (Array.isArray(block.items) ? block.items : [])
    .map(b => {
      // a product listed twice would otherwise be counted twice toward the tier
      const products = [...new Set((b.products || []).filter(Boolean))];
      const stated = Number(b.discountPercent);
      const percent = Number.isFinite(stated) && stated > 0
        ? stated
        : Number(tiers[products.length]) || 0;
      return { id: b.id || '', title: b.title || '', products, percent };
    })
    .filter(b => b.products.length >= 2 && b.percent > 0);
}

/**
 * Works out what comes off a priced basket.
 *
 * Bundles are tried best-first and each unit can only be claimed once, so two
 * overlapping bundles cannot both discount the same coverall. Within a product,
 * the cheapest unit is claimed first: that is the conservative choice, and it
 * means a basket holding both an XS and a 5XL of the same garment can never
 * discount more than the bundle is worth at its stated price.
 *
 * @param {Array} items  priced lines from priceBasket
 * @param {Array} defs   bundle definitions
 * @returns {{discount: number, applied: Array}}
 */
export function applyBundles(items, defs = bundleDefinitions()) {
  if (!items.length || !defs.length) return { discount: 0, applied: [] };

  /* One entry per unit, grouped by product, cheapest first. Quantities are
     expanded because a basket of three coveralls and three pairs of gloves is
     three bundles, not one. */
  const pool = new Map();
  for (const line of items) {
    const units = pool.get(line.productSlug) || [];
    for (let i = 0; i < line.quantity; i++) units.push(cents(line.price));
    pool.set(line.productSlug, units);
  }
  for (const units of pool.values()) units.sort((a, b) => a - b);

  const applied = [];
  let discount = 0;

  for (const def of [...defs].sort((a, b) => b.percent - a.percent)) {
    const available = def.products.map(slug => (pool.get(slug) || []).length);
    const times = Math.min(...available);
    if (!times) continue;

    let base = 0;
    for (const slug of def.products) base += pool.get(slug).slice(0, times).reduce((a, b) => a + b, 0);

    const amount = Math.round(base * def.percent / 100);
    if (amount <= 0) continue;

    // claim the units so a second bundle cannot discount them again
    for (const slug of def.products) pool.set(slug, pool.get(slug).slice(times));

    applied.push({
      id: def.id,
      title: def.title,
      percent: def.percent,
      times,
      amount: money(amount),
    });
    discount += amount;
  }

  return { discount: money(discount), applied };
}

/**
 * What a bundle costs on its own, from real variant prices. Used by the
 * homepage card so the figure it advertises is produced by the same arithmetic
 * the basket will use, rather than being typed in alongside it.
 */
export function quoteBundle(def, unitPrices) {
  const base = unitPrices.reduce((sum, p) => sum + cents(p), 0);
  const amount = Math.round(base * def.percent / 100);
  return { was: money(base), now: money(base - amount), saving: money(amount), percent: def.percent };
}
