/**
 * Turning the `home.bundles` content block into something renderable.
 *
 * Shared by the homepage section and the bundle page so the two can never
 * disagree about what a bundle contains or what it costs. No price is written
 * in the content: the discount is a percentage, and every figure here is
 * arithmetic on live variant prices.
 *
 * None of this decides what is charged. The server re-derives the discount
 * from the basket (server/src/bundles.js); this only previews the answer it
 * will reach.
 */

const cents = n => Math.round(n * 100);
const money = c => Math.round(c) / 100;

/**
 * What one unit of a product costs right now.
 *
 * `salePercent` is attached by the API from the same content priceBasket()
 * prices against, so this is the figure the basket will use. Quoting the list
 * price here while the server charges the sale price is the whole reason to
 * have this in one function rather than four.
 */
export function unitPrice(product, listPrice) {
  const list = listPrice ?? product.minPrice ?? 0;
  if (!(product.salePercent > 0)) return { list, now: list, off: 0 };
  /* whole dollars, rounded down: as the server charges it (server/src/sale.js) */
  const reduced = Math.round(cents(list) * (100 - product.salePercent) / 100);
  const now = money(Math.floor(reduced / 100) * 100 || reduced);
  return { list, now, off: money(cents(list) - cents(now)) };
}

/** The cheapest buyable variant of a product, or null if there is none. */
export function cheapestVariant(product) {
  return product.variants
    .filter(v => v.inStock)
    .sort((a, b) => a.price - b.price)[0] || null;
}

/**
 * Resolves the block against the catalogue.
 *
 * A bundle naming a product that is missing or unpublished is dropped rather
 * than rendered half-built. One whose products exist but are out of stock is
 * kept, flagged, because that is information a customer wants.
 */
export function resolveBundles(block = {}, catalogue = []) {
  const bySlug = new Map(catalogue.map(p => [p.slug, p]));
  const tiers = block.tiers || { 2: 5, 3: 10, 4: 15 };

  return (block.items || [])
    .map(b => {
      const slugs = [...new Set((b.products || []).filter(Boolean))];
      const products = slugs.map(s => bySlug.get(s)).filter(Boolean);
      if (products.length !== slugs.length || products.length < 2) return null;

      const percent = Number(b.discountPercent) > 0
        ? Number(b.discountPercent)
        : Number(tiers[products.length]) || 0;
      if (!percent) return null;

      const rows = products.map(p => {
        const cheapest = cheapestVariant(p);
        const list = cheapest ? cheapest.price : 0;
        const unit = unitPrice(p, list);
        return { product: p, cheapest, from: list, unit };
      });

      const unavailable = rows.filter(r => !r.cheapest).map(r => r.product.title);
      /* List first, then the sale, then the bundle ladder on what is left --
         the same order priceBasket() uses, so the figures agree. Running the
         ladder on the list price instead would promise a bigger saving than
         the basket gives. */
      const was = money(rows.reduce((sum, r) => sum + cents(r.from), 0));
      const saleOff = money(rows.reduce((sum, r) => sum + cents(r.unit.off), 0));
      const afterSale = money(cents(was) - cents(saleOff));
      const bundleOff = money(Math.round(cents(afterSale) * percent / 100));
      const saving = money(cents(saleOff) + cents(bundleOff));

      return {
        ...b,
        percent,
        products,
        rows,
        unavailable,
        was,
        saleOff,
        bundleOff,
        saving,
        now: money(cents(was) - cents(saving)),
        href: `/bundle/${b.id}`,
      };
    })
    .filter(Boolean);
}

/**
 * What a chosen set of variants costs, once sizes have been picked.
 *
 * `picked` is [{ product, price }] so the sale can be worked out per line --
 * a bundle can hold a product that is in the sale alongside one that is not.
 */
export function quote(picked, percent) {
  let was = 0, saleOff = 0;
  for (const { product, price } of picked) {
    const u = unitPrice(product, price);
    was += cents(u.list);
    saleOff += cents(u.off);
  }
  const afterSale = was - saleOff;
  const bundleOff = Math.round(afterSale * percent / 100);
  const saving = saleOff + bundleOff;
  return {
    was: money(was), saleOff: money(saleOff), bundleOff: money(bundleOff),
    saving: money(saving), now: money(was - saving),
  };
}
