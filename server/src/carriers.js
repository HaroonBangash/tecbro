/**
 * The shipping carriers an order can go with (admin › Orders › Shipment, Dec 2026).
 *
 * The shop buys the label from the carrier itself (FedEx, UPS, USPS or DHL)
 * and types the carrier and the tracking number into the order. From then on
 * the customer is pointed at the carrier's own public tracking page -- the
 * shipping email's button, the order page, the Track your order page and the
 * chat all show the same carrier, number and link. The customer never has to
 * know or pick the carrier themselves: they look the order up by its
 * reference and email, as before.
 *
 * "Other" is for a local courier: the shop types its name and, if it has one,
 * a tracking link.
 *
 * Links checked Dec 2026 against the carriers' own code and redirects and the
 * templates WooCommerce and Spree use (UPS publishes none; DHL sends its old
 * Express link to tracking.html). If a carrier changes its site, change it
 * here and in web/lib/carriers.js.
 *
 * Live tracking events on the shop's own pages would need an account and API
 * keys with each carrier, or a tracking service (AfterShip, EasyPost ...);
 * not done -- the carrier's page is always the most up to date.
 */

export const CARRIERS = {
  fedex: { name: 'FedEx', url: n => `https://www.fedex.com/fedextrack/?trknbr=${encodeURIComponent(n)}` },
  ups:   { name: 'UPS',   url: n => `https://www.ups.com/track?loc=en_US&tracknum=${encodeURIComponent(n)}` },
  usps:  { name: 'USPS',  url: n => `https://tools.usps.com/go/TrackConfirmAction?tLabels=${encodeURIComponent(n)}` },
  dhl:   { name: 'DHL',   url: n => `https://www.dhl.com/us-en/home/tracking.html?tracking-id=${encodeURIComponent(n)}&submit=1` },
};
export const CARRIER_IDS = [...Object.keys(CARRIERS), 'other'];

/** a tracking number as carriers print it, without the spaces and dashes people copy along */
export const cleanNumber = n => {
  const s = String(n || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 40);
  /* a USPS barcode scanned off the label starts "420" + the ZIP code: keep the tracking number */
  return (s.match(/^420\d{5}(9[1-5]\d{19,21})$/) || s.match(/^420\d{9}(9[1-5]\d{19,21})$/) || [])[1] || s;
};

/* what each carrier's numbers usually look like -- only to warn about a typo
   or the wrong carrier, never to refuse one */
const SHAPES = {
  ups:   [/^1Z[0-9A-Z]{16}$/, /^T\d{10}$/, /^\d{9}$/, /^\d{26}$/],
  usps:  [/^9[1-5]\d{18,24}$/, /^82\d{8}$/, /^[A-Z]{2}\d{9}[A-Z]{2}$/, /^420\d{5,9}9\d{19,25}$/],
  fedex: [/^\d{12}$/, /^\d{15}$/, /^\d{20}$/, /^96\d{20}$/, /^\d{22}$/, /^\d{34}$/],
  dhl:   [/^\d{10,11}$/, /^JJD\d{8,20}$/, /^JVGL\d+$/, /^GM\d{16,20}$/, /^(LX|RX|LV|LZ)\d{9}[A-Z]{2}$/, /^\d{20,22}$/],
};
const fits = (carrier, n) => (SHAPES[carrier] || []).some(r => r.test(n));

/** the carrier a number most likely belongs to, or '' when it could be several */
export function guessCarrier(number) {
  const n = cleanNumber(number);
  if (!n) return '';
  if (/^1Z[0-9A-Z]{16}$/.test(n)) return 'ups';
  if (/^9[2-5]\d{18,20}$/.test(n) || /^[A-Z]{2}\d{9}US$/.test(n)) return 'usps';
  if (/^96\d{20}$/.test(n) || /^\d{12}$/.test(n) || /^\d{15}$/.test(n)) return 'fedex';
  if (/^\d{10}$/.test(n) || /^JJD\d+$/.test(n)) return 'dhl';
  return '';
}

/** a gentle warning for the admin, or '' */
export function numberWarning(carrier, number) {
  const n = cleanNumber(number);
  if (!n || !CARRIERS[carrier]) return '';
  if (fits(carrier, n)) return '';
  const likely = guessCarrier(n);
  if (likely && likely !== carrier) return `This looks like a ${CARRIERS[likely].name} number, not ${CARRIERS[carrier].name}. Check the carrier.`;
  return `This does not look like a usual ${CARRIERS[carrier].name} tracking number. Check it for a typo.`;
}

const safeLink = u => (/^https:\/\/[^\s"'<>]+$/i.test(String(u || '').trim()) ? String(u).trim().slice(0, 500) : '');

/**
 * An order's shipment as the customer sees it, or null before there is one:
 * { carrier, carrierName, number, url, shippedAt }
 */
export function shipmentOf(row) {
  if (!row || !row.carrier) return null;
  const number = cleanNumber(row.tracking_number);
  if (row.carrier === 'other') {
    const name = String(row.carrier_other || '').trim();
    if (!name) return null;
    return { carrier: 'other', carrierName: name, number, url: safeLink(row.tracking_url), shippedAt: row.shipped_at || '' };
  }
  const c = CARRIERS[row.carrier];
  if (!c) return null;
  return { carrier: row.carrier, carrierName: c.name, number, url: number ? c.url(number) : '', shippedAt: row.shipped_at || '' };
}

/** what the admin sent, made safe to store */
export function cleanShipment(body = {}) {
  const carrier = CARRIER_IDS.includes(body.carrier) ? body.carrier : '';
  return {
    carrier,
    tracking_number: carrier ? cleanNumber(body.trackingNumber) : '',
    carrier_other: carrier === 'other' ? String(body.carrierOther || '').trim().slice(0, 60) : '',
    tracking_url: carrier === 'other' ? safeLink(body.trackingUrl) : '',
  };
}
