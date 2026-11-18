/**
 * What delivery costs, from the `shipping` content block (admin: Page
 * content, Site & navigation):
 *
 *   standard       regular delivery, charged once per order ($10)
 *   freeThreshold  regular delivery is free when the products come to this
 *                  much or more, after every discount and coupon ($50)
 *   urgentPerItem  urgent delivery, within 2 business days: added for each
 *                  item marked urgent, on top of the regular charge ($20)
 *
 * A number left empty in the admin falls back to these defaults; 0 turns a
 * charge off (standard 0 = regular delivery always free).
 */
import { getContent } from './db.js';

export const SHIPPING_DEFAULTS = { standard: 10, freeThreshold: 50, urgentPerItem: 20 };

const num = (v, fallback) =>
  (v === '' || v === null || v === undefined || !Number.isFinite(Number(v)) ? fallback : Math.max(0, Number(v)));

export function shippingRules() {
  const r = getContent('shipping') || {};
  return {
    standard: num(r.standard, SHIPPING_DEFAULTS.standard),
    freeThreshold: num(r.freeThreshold, SHIPPING_DEFAULTS.freeThreshold),
    urgentPerItem: num(r.urgentPerItem, SHIPPING_DEFAULTS.urgentPerItem),
    note: r.note || '',
  };
}

/** regular delivery for products worth `goods` (after discounts) */
export function regularShipping(goods, rules) {
  if (goods <= 0 || !rules.standard) return 0;
  if (rules.freeThreshold > 0 && goods >= rules.freeThreshold) return 0;
  return rules.standard;
}
