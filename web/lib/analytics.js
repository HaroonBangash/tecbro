/**
 * Shop events from the storefront, sent to Google Analytics in the names
 * GA4's ecommerce reports expect (view_item, add_to_cart, begin_checkout,
 * purchase ...), and the ones worth finding a recording by to Microsoft
 * Clarity as well.
 *
 * Nothing reaches either until components/Analytics.jsx has set up its tag,
 * which it does only when that tag's ID is set in the admin -- so calling
 * these anywhere costs nothing on a site without analytics.
 * Prices are sent in US dollars, the currency orders are charged in, whatever
 * currency the shopper is browsing in.
 */
export const CURRENCY = 'USD';

/* Not set up yet: a page's own effects run before the layout's, so the first
   page's events would otherwise be lost. Analytics.jsx sends these once it
   has set up; with no analytics they simply stay here. */
function later(queue, item) {
  const waiting = (window[queue] ||= []);
  if (waiting.length < 50) waiting.push(item);
}

/** A call to Clarity's client API ("set", "event", "upgrade", "identify" ...). */
export function clarity(...args) {
  if (typeof window === 'undefined') return;
  if (typeof window.clarity === 'function') window.clarity(...args);
  else later('__clarityWaiting', args);
}

// to Clarity: the steps towards an order, so its recordings can be filtered by them
const CLARITY_EVENTS = new Set(['add_to_cart', 'remove_from_cart', 'begin_checkout', 'purchase']);
// and these sessions are always kept, even when Clarity has to sample recordings
const KEEP_RECORDING = new Set(['add_to_cart', 'begin_checkout', 'purchase']);

export function track(event, params = {}) {
  if (typeof window === 'undefined') return;
  if (typeof window.gtag === 'function') window.gtag('event', event, params);
  else later('__gaWaiting', [event, params]);

  if (CLARITY_EVENTS.has(event)) {
    clarity('event', event);
    if (KEEP_RECORDING.has(event)) clarity('upgrade', event);
    if (event === 'begin_checkout') clarity('set', 'reached_checkout', 'yes');
    if (event === 'purchase') clarity('set', 'purchased', 'yes');
  }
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
