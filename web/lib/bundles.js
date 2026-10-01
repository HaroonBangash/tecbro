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
        return { product: p, cheapest, from: cheapest ? cheapest.price : 0 };
      });

      const unavailable = rows.filter(r => !r.cheapest).map(r => r.product.title);
      const was = money(rows.reduce((sum, r) => sum + cents(r.from), 0));
      const saving = money(Math.round(cents(was) * percent / 100));

      return {
        ...b,
        percent,
        products,
        rows,
        unavailable,
        was,
        saving,
        now: money(cents(was) - cents(saving)),
        href: `/bundle/${b.id}`,
      };
    })
    .filter(Boolean);
}

/** What a chosen set of variants costs. Used once sizes have been picked. */
export function quote(unitPrices, percent) {
  const was = unitPrices.reduce((sum, p) => sum + cents(p), 0);
  const saving = Math.round(was * percent / 100);
  return { was: money(was), saving: money(saving), now: money(was - saving) };
}
