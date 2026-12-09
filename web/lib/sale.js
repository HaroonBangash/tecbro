/**
 * The running sale, read from the `shop.sale` content block the same way the
 * server reads it (server/src/db.js saleDefinition): the products in it, each
 * at its own discount (`percents[slug]`, set on the product's admin page) or
 * the sale's `percent`. For the banners, popup and notes that talk about the
 * sale as a whole:
 *   on        any product is reduced
 *   percent   the biggest discount
 *   uniform   every product has the same one (else say "up to")
 *   count     how many products
 */
const valid = n => (Number.isInteger(Number(n)) && Number(n) >= 1 && Number(n) <= 90 ? Number(n) : null);

export function saleSummary(sale) {
  const base = Number(sale?.percent);
  const own = sale?.percents && typeof sale.percents === 'object' ? sale.percents : {};
  const all = [...new Set((sale?.products || []).filter(Boolean))]
    .map(slug => valid(own[slug]) ?? (base > 0 && base < 100 ? base : null))
    .filter(Boolean);
  if (!all.length) return { on: false, percent: 0, uniform: true, count: 0 };
  return { on: true, percent: Math.max(...all), uniform: all.every(n => n === all[0]), count: all.length };
}
