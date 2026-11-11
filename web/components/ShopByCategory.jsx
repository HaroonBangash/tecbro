import Link from '../lib/i18n/Link';
import Image from 'next/image';
import Icon from './Icon';
import Reveal from './Reveal';
import { imageUrl } from '../lib/format';
import { getT } from '../lib/i18n/server';

/**
 * Category navigation, as a row of labelled tiles.
 *
 * Deliberately a different object from the lifestyle section above it. That one
 * is editorial -- full-bleed photography of people at work, with a description
 * under each. This one is the fast route: studio product shots on a tinted
 * tile, the category name set straight onto the image, nothing else. No price,
 * no product name, no metadata; it is navigation, not a product listing.
 *
 * The label is dark on a light scrim rather than the usual white-on-dark,
 * because these images are white-background cutouts. A dark overlay strong
 * enough to carry white text would swamp a picture that is mostly white, and a
 * solid box behind the label would hide the garment it is naming.
 *
 * Data-driven from the categories the page already fetched: the slug picks the
 * name and destination, and only the tile image is stated per entry -- the
 * category's own image is the lifestyle one used above, and reusing it here
 * would make the two sections look like the same thing twice.
 *
 * Stays a server component; every interaction is CSS.
 */
export default async function ShopByCategory({ categories = [], block = {} }) {
  const t = await getT();
  const items = block.items?.length ? block.items : [];
  const bySlug = new Map(categories.map(c => [c.slug, c]));

  const tiles = items
    .map(item => {
      const cat = bySlug.get(item.slug);
      if (!cat) return null;
      return { ...item, name: item.label || cat.name, href: `/category/${cat.slug}` };
    })
    .filter(Boolean);

  if (tiles.length < 2) return null;

  return (
    <section className="section section--tight sbc" aria-label={block.heading || t('Shop by category')}>
      <div className="wrap">
        {block.heading && (
          <Reveal className="sbc__head" direction="none">
            <h2 className="h-mid sbc__heading">{block.heading}</h2>
          </Reveal>
        )}

        <Reveal className="sbc__grid" stagger={70}>
          {tiles.map(tile => (
            <Link key={tile.slug} href={tile.href} className="sbctile" aria-label={t('Shop {name}', { name: tile.name })}>
              <span className="sbctile__media">
                <Image
                  src={imageUrl(tile.image)}
                  alt=""
                  width={600}
                  height={600}
                  // Well below the hero, so these must not compete with it.
                  loading="lazy"
                  sizes="(max-width: 767px) 82vw, (max-width: 1024px) 46vw, 19vw"
                />
              </span>
              <span className="sbctile__label">
                {tile.name}
                <Icon name="arrow" size={13} />
              </span>
            </Link>
          ))}
        </Reveal>
      </div>
    </section>
  );
}
