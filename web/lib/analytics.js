/**
 * Google Analytics events from the storefront, in the names GA4's ecommerce
 * reports expect (view_item, add_to_cart, begin_checkout, purchase ...).
 *
 * Nothing reaches Google until components/Analytics.jsx has set up its tag,
 * which it does only when a measurement ID is set in the admin -- so calling
 * these anywhere costs nothing on a site without analytics.
 * Prices are sent in US dollars, the currency orders are charged in, whatever
 * currency the shopper is browsing in.
 */
export const CURRENCY = 'USD';

export function track(event, params = {}) {
  if (typeof window === 'undefined') return;
  if (typeof window.gtag === 'function') { window.gtag('event', event, params); return; }
  /* Not set up yet: a page's own effects run before the layout's, so the
     first page's events would otherwise be lost. Analytics.jsx sends these
     once it has set up; with no analytics they simply stay here. */
  const waiting = (window.__gaWaiting ||= []);
  if (waiting.length < 50) waiting.push([event, params]);
}

/** A basket line or order line as a GA4 item. */
export const gaItem = (line, quantity = line.quantity) => ({
  item_id: line.sku || line.productSlug || String(line.variantId || ''),
  item_name: line.title,
  item_variant: [line.color, line.size].filter(Boolean).join(' / ') || undefined,
  item_category: line.categoryName || undefined,
  price: Number(line.price) || 0,
  quantity: Number(quantity) || 1,
});

/** A product, as the product page has it. */
export const gaProduct = product => ({
  item_id: product.sku || product.slug,
  item_name: product.title,
  item_category: product.categoryName || undefined,
  price: Number(product.saleMinPrice ?? product.minPrice) || 0,   // from-price, after any sale
  quantity: 1,
});
