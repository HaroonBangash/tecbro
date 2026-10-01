import Reveal from '../Reveal';
import SplitText from '../motion/SplitText';
import BundleCard from './BundleCard';

/**
 * Bundle offers, in place of the old "Finish the kit" rail.
 *
 * Data-driven from the `home.bundles` content block: each entry names real
 * catalogue slugs and the discount comes from a ladder by product count. No
 * price is written here or in the content -- server/src/bundles.js derives the
 * discount from live variant prices, so changing a price in the admin panel
 * moves the bundle with it.
 *
 * A bundle naming a product that is missing or unpublished is dropped rather
 * than rendered half-built. One whose products exist but are out of stock is
 * still shown, saying so, because that is information a customer wants.
 *
 * Server component; only the cards hydrate.
 */
export default function BundleSection({ block = {}, catalogue = [] }) {
  const bySlug = new Map(catalogue.map(p => [p.slug, p]));
  const tiers = block.tiers || { 2: 5, 3: 10, 4: 15 };

  const bundles = (block.items || [])
    .map(b => {
      const slugs = [...new Set((b.products || []).filter(Boolean))];
      const products = slugs.map(s => bySlug.get(s)).filter(Boolean);
      if (products.length !== slugs.length || products.length < 2) return null;
      const percent = Number(b.discountPercent) > 0
        ? Number(b.discountPercent)
        : Number(tiers[products.length]) || 0;
      if (!percent) return null;
      return { bundle: { ...b, percent }, products };
    })
    .filter(Boolean);

  if (!bundles.length) return null;

  return (
    <section className="section section--tight bundles" aria-label={block.heading || 'Shop the bundle'}>
      <div className="wrap">
        <Reveal className="bundles__head" direction="none">
          {block.eyebrow && <p className="eyebrow">{block.eyebrow}</p>}
          {block.heading && <h2 className="h-section"><SplitText text={block.heading} /></h2>}
          {block.blurb && <p className="bundles__blurb">{block.blurb}</p>}
        </Reveal>

        <Reveal className={`bundles__grid bundles__grid--${Math.min(bundles.length, 4)}`} stagger={80}>
          {bundles.map(({ bundle, products }) => (
            <BundleCard key={bundle.id} bundle={bundle} products={products} />
          ))}
        </Reveal>
      </div>
    </section>
  );
}
