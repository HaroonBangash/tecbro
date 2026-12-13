/**
 * The carriers, for the admin's shipment box: names, tracking links and a
 * guess at the carrier from the number. The same as server/src/carriers.js,
 * which is what the customer's emails and pages use -- keep the two in step.
 * `home` is the carrier's tracking page with nothing filled in (Track your
 * order's "track with the courier" buttons, when no number is typed).
 */
export const CARRIERS = {
  fedex: { name: 'FedEx', home: 'https://www.fedex.com/en-us/tracking.html', url: n => `https://www.fedex.com/fedextrack/?trknbr=${encodeURIComponent(n)}` },
  ups:   { name: 'UPS',   home: 'https://www.ups.com/track?loc=en_US', url: n => `https://www.ups.com/track?loc=en_US&tracknum=${encodeURIComponent(n)}` },
  usps:  { name: 'USPS',  home: 'https://tools.usps.com/go/TrackConfirmAction_input', url: n => `https://tools.usps.com/go/TrackConfirmAction?tLabels=${encodeURIComponent(n)}` },
  dhl:   { name: 'DHL',   home: 'https://www.dhl.com/us-en/home/tracking.html', url: n => `https://www.dhl.com/us-en/home/tracking.html?tracking-id=${encodeURIComponent(n)}&submit=1` },
};

export const cleanNumber = n => {
  const s = String(n || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 40);
  /* a USPS barcode scanned off the label starts "420" + the ZIP code: keep the tracking number */
  return (s.match(/^420\d{5}(9[1-5]\d{19,21})$/) || s.match(/^420\d{9}(9[1-5]\d{19,21})$/) || [])[1] || s;
};

export function guessCarrier(number) {
  const n = cleanNumber(number);
  if (!n) return '';
  if (/^1Z[0-9A-Z]{16}$/.test(n)) return 'ups';
  if (/^9[2-5]\d{18,20}$/.test(n) || /^[A-Z]{2}\d{9}US$/.test(n)) return 'usps';
  if (/^96\d{20}$/.test(n) || /^\d{12}$/.test(n) || /^\d{15}$/.test(n)) return 'fedex';
  if (/^\d{10}$/.test(n) || /^JJD\d+$/.test(n)) return 'dhl';
  return '';
}
