import Reveal from '../Reveal';
import SplitText from '../motion/SplitText';
import BundleCard from './BundleCard';
import { resolveBundles } from '../../lib/bundles';
import { getT } from '../../lib/i18n/server';

/**
 * Bundle offers, in place of the old "Finish the kit" rail.
 *
 * Data-driven from the `home.bundles` content block: each entry names real
 * catalogue slugs and the discount comes from a ladder by product count. No
 * price is written here or in the content -- server/src/bundles.js derives the
 * discount from live variant prices, so changing a price in the admin panel
 * moves the bundle with it.
 *
 * The resolving is in lib/bundles.js because the bundle page does the same
 * work, and the two must not be able to disagree about what is in an offer.
 *
 * Nothing here hydrates. Choosing sizes happens on the bundle page.
 */
export default async function BundleSection({ block = {}, catalogue = [] }) {
  const bundles = resolveBundles(block, catalogue);
  if (!bundles.length) return null;
  const t = await getT();

  return (
    <section className="section section--tight bundles" aria-label={block.heading || t('Shop the bundle')}>
      <div className="wrap">
        <Reveal className="bundles__head" direction="none">
          {block.eyebrow && <p className="eyebrow">{block.eyebrow}</p>}
          {block.heading && <h2 className="h-section"><SplitText text={block.heading} /></h2>}
          {block.blurb && <p className="bundles__blurb">{block.blurb}</p>}
        </Reveal>

        <Reveal className={`bundles__grid bundles__grid--${Math.min(bundles.length, 4)}`} stagger={80}>
          {bundles.map(bundle => <BundleCard key={bundle.id} bundle={bundle} />)}
        </Reveal>
      </div>
    </section>
  );
}
