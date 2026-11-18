/**
 * One-off (18 Nov 2026): the shop's own words for the new delivery charges
 * ($10 regular delivery, free from $50, urgent delivery at $20 per item) and
 * the stronger made-to-measure wording in the Returns Policy and Terms.
 *
 *   node scripts/delivery-coupons-content.mjs data/tecbro.db          (dry run: what would change)
 *   node scripts/delivery-coupons-content.mjs data/tecbro.db --write  (change it)
 *
 * Only exact sentences are swapped, so anything the admin has reworded is
 * left alone (and listed as not found). Safe to run twice. The Spanish for
 * every new sentence is in src/i18n/es.json.
 */
import { DatabaseSync } from 'node:sqlite';

const [file, flag] = process.argv.slice(2);
if (!file) { console.error('usage: node scripts/delivery-coupons-content.mjs <db> [--write]'); process.exit(1); }
const write = flag === '--write';
const db = new DatabaseSync(file);

const UPDATED = 'November 18, 2026';

/* whole strings, wherever they appear in the content */
const SWAP = new Map([
  ['Free standard shipping across the continental US.', 'Free shipping on orders over $50 across the continental US.'],
  ['Free standard shipping to the continental US', 'Free shipping on orders over $50'],
  ['Free US shipping', 'Free shipping over $50'],
  ['Standard shipping is free on every order to the continental US.',
   'Shipping is free on orders of $50 or more to the continental US. Need it sooner? Urgent delivery arrives within 2 business days.'],
  ['Free standard shipping · 30-day returns', 'Free shipping over $50 · 30-day returns'],
  ['Taken off at the basket · Free standard shipping · 30-day returns', 'Taken off at the basket · Free shipping over $50 · 30-day returns'],
  ['The range runs from one-piece coveralls and bib overalls through parkas, jackets, gloves and headwear, in sizes XS to 5XL. Every order ships from our New York warehouse within two business days, with free standard shipping across the continental US and 30 days to return anything unworn.',
   'The range runs from one-piece coveralls and bib overalls through parkas, jackets, gloves and headwear, in sizes XS to 5XL. Every order ships from our New York warehouse within two business days, with free shipping on orders over $50 across the continental US and 30 days to return anything unworn.'],
  ['Standard shipping is free on every order within the United States, excluding Alaska and Hawaii. Expedited delivery is available at checkout for orders that need to arrive sooner. Our Shipping Policy has the details.',
   'Regular delivery within the United States, excluding Alaska and Hawaii, is free on orders of $50 or more and $10 on smaller orders. Need it sooner? Urgent delivery, within 2 business days, is $20 more per item: choose it on the product page or at checkout. Our Shipping Policy has the details.'],
  ['In-stock orders are processed within two business days from our New York warehouse, Monday to Friday. Standard delivery is then five to seven business days via USPS, UPS or FedEx; expedited is three to four business days in total.',
   'In-stock orders are processed within two business days from our New York warehouse, Monday to Friday. Regular delivery is then five to seven business days via USPS, UPS or FedEx; urgent delivery arrives within 2 business days. Made-to-measure items take about 3 weeks to make before they ship.'],
  ['Returns are free. Any item from an order that shipped within the last 30 days may be returned, provided it has not been altered, washed, misused or neglected. Email us with your order number and we will send a prepaid return label. Custom-size items are made to your measurements and cannot be returned.',
   'Returns are free. Any item from an order that shipped within the last 30 days may be returned, provided it has not been altered, washed, misused or neglected. Email us with your order number and we will send a prepaid return label. Custom-size items are made to your measurements and are final sale: they cannot be returned or exchanged.'],
]);

/* sections rewritten in place, found by their heading */
const SHIPPING_CHARGES = {
  heading: 'Shipping charges',
  body: ['Regular delivery is free on orders of $50 or more delivered within the United States, excluding Alaska and Hawaii, unless a specific promotion states otherwise; orders under $50 are charged a flat $10. The $50 is counted on the products after any sale, bundle or coupon discount. Orders to Alaska and Hawaii are shipped via FedEx SmartPost. Free shipping offers apply to consumer purchases within the United States only.'],
};
const METHODS = [
  'Regular, 5 to 7 business days: $10, or free on orders of $50 or more. Shipped via USPS, UPS or FedEx Economy. Allow up to 2 business days for processing; orders arrive 5 to 7 business days after purchase. Saturday and Sunday delivery is not available.',
  'Urgent, within 2 business days: $20 per item, on top of the regular charge. Choose it on the product page, in the basket or at checkout. Shipped via FedEx 2Day or UPS. Saturday and Sunday delivery is not available.',
  'Made to measure: custom-size items are made for you in about 3 weeks and then sent by regular delivery; urgent delivery is not available for them.',
  'Priority, overnight for orders placed by 12 p.m. EST: temporarily unavailable.',
];
const CUSTOM = {
  heading: 'Custom (made-to-measure) orders are final sale',
  body: [
    'Custom-size items are made to your own measurements, for you alone. They are final sale: they cannot be returned, exchanged or refunded, including for a wrong size, a change of mind or measurements that were taken incorrectly.',
    'Please take great care when you place a custom order. Measure carefully (our size guide shows how), check every figure before you submit the form, and contact us at info@tecbro.co before ordering if you are unsure about anything.',
    'A custom order cannot be placed until you have read and agreed to the made-to-measure terms on the custom-size form, confirming that the measurements are your own and accurate and that the order cannot be changed, cancelled or returned once it is in production. By placing a custom order you also agree to this Returns Policy and to our Terms & Conditions.',
    'If a custom item arrives damaged or defective, or is not made to the measurements you gave us, contact our customer service team at info@tecbro.co and we will put it right.',
  ],
};
const TERMS_CUSTOM = 'Custom-size (made-to-measure) products are made to the measurements you give us, for you alone. Before ordering one you must read and agree to the made-to-measure terms on the custom-size form, and you are responsible for the accuracy of the measurements you provide. Once a custom order is in production it cannot be changed or cancelled, and custom products cannot be returned, exchanged or refunded, except where they arrive damaged or defective or are not made to the measurements given, as set out in our Returns Policy.';

const SHIPPING = {
  standard: 10, freeThreshold: 50, urgentPerItem: 20,
  note: 'Regular delivery is free on orders of $50 or more to the continental US, and $10 on smaller orders. Urgent delivery, within 2 business days, is $20 more per item.',
};

const seen = new Set();
function swap(v) {
  if (typeof v === 'string') {
    if (SWAP.has(v)) { seen.add(v); return SWAP.get(v); }
    return v;
  }
  if (Array.isArray(v)) return v.map(swap);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, swap(x)]));
  return v;
}

const report = [];
const rows = db.prepare('SELECT key, value FROM content').all();
for (const { key, value } of rows) {
  const before = JSON.parse(value);
  let after = swap(before);

  if (key === 'shipping') after = SHIPPING;

  if (key === 'page.shipping-policy' && Array.isArray(after.sections)) {
    after = { ...after, updated: UPDATED, sections: after.sections.map(s => {
      if (s.heading === 'Free shipping' || s.heading === SHIPPING_CHARGES.heading) return { ...s, ...SHIPPING_CHARGES };
      if (s.heading === 'Shipping methods and delivery times') return { ...s, list: METHODS };
      return s;
    }) };
  }

  if (key === 'page.returns-policy' && Array.isArray(after.sections)) {
    after = { ...after, updated: UPDATED, sections: after.sections.map(s =>
      (s.heading === 'Custom sizes' || s.heading === CUSTOM.heading ? { ...s, ...CUSTOM } : s)) };
  }

  if (key === 'page.terms-conditions' && Array.isArray(after.sections)) {
    after = { ...after, sections: after.sections.map(s => {
      if (s.heading !== '5. Products' || (s.body || []).includes(TERMS_CUSTOM)) return s;
      return { ...s, body: [...(s.body || []), TERMS_CUSTOM] };
    }) };
    if (JSON.stringify(after) !== JSON.stringify(before)) after.updated = UPDATED;
  }

  if (JSON.stringify(after) !== JSON.stringify(before)) {
    report.push(key);
    if (write) db.prepare("UPDATE content SET value = ?, updated_at = datetime('now') WHERE key = ?").run(JSON.stringify(after), key);
  }
}

console.log(`${write ? 'Changed' : 'Would change'}: ${report.join(', ') || 'nothing'}`);
const missing = [...SWAP.keys()].filter(k => !seen.has(k));
if (missing.length) console.log('Not found (already changed, or reworded in the admin):\n - ' + missing.join('\n - '));
