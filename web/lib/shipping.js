/**
 * The delivery rules from the `shipping` content block, with the same
 * defaults as the server (server/src/shipping.js), which is what charges:
 * this only says what it will charge.
 */
export const SHIPPING_DEFAULTS = { standard: 10, freeThreshold: 50, urgentPerItem: 20 };

const num = (v, fallback) =>
  (v === '' || v === null || v === undefined || !Number.isFinite(Number(v)) ? fallback : Math.max(0, Number(v)));

export function shippingRules(block = {}) {
  const r = block || {};
  return {
    standard: num(r.standard, SHIPPING_DEFAULTS.standard),
    freeThreshold: num(r.freeThreshold, SHIPPING_DEFAULTS.freeThreshold),
    urgentPerItem: num(r.urgentPerItem, SHIPPING_DEFAULTS.urgentPerItem),
  };
}
