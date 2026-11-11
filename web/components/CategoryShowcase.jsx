import Link from '../lib/i18n/Link';
import Image from 'next/image';
import Icon from './Icon';
import Reveal from './Reveal';
import { imageUrl } from '../lib/format';
import { getT } from '../lib/i18n/server';

/**
 * Category discovery, directly under the hero.
 *
 * Data-driven, but not from a second copy of the catalogue: it takes the
 * categories the page already fetched and picks the featured ones by slug, in
 * the order given. So the name, blurb and image each card shows are the same
 * ones the admin panel already edits -- change a category's blurb once and it
 * changes here, on its own archive page, and anywhere else it appears.
 *
 * Stays a server component. The card is a plain link and every interaction is
 * CSS, so this section ships no JavaScript at all.
 */
export default async function CategoryShowcase({ categories = [], block = {} }) {
  const t = await getT();
  const slugs = block.slugs?.length
    ? block.slugs
    : ['coveralls', 'jackets-parkas', 'bib-overalls', 'gloves'];

  const bySlug = new Map(categories.map(c => [c.slug, c]));
  const featured = slugs.map(s => bySlug.get(s)).filter(Boolean);

  if (featured.length < 2) return null;

  // The heading block renders only if there is something to put in it. With
  // both cleared the wrapper would otherwise still occupy its bottom margin,
  // leaving a gap where a heading used to be. The section keeps an accessible
  // name either way, since without a heading it would have none.
  const hasHead = Boolean(block.eyebrow || block.heading);

  return (
    <section
      className={`section section--tight catshow${hasHead ? '' : ' catshow--bare'}`}
      aria-label={block.heading || t('Shop by category')}
    >
      <div className="wrap">
        {hasHead && (
          <Reveal className="catshow__head" direction="none">
            {block.eyebrow && <p className="eyebrow">{block.eyebrow}</p>}
            {block.heading && <h2 className="h-mid catshow__heading">{block.heading}</h2>}
          </Reveal>
        )}

        {/* The rail is a plain scroller on phones and a grid from tablet up, so
            the same markup serves both without a carousel library. */}
        <Reveal className="catshow__grid" stagger={80}>
          {featured.map((cat, i) => (
            <Link
              key={cat.slug}
              href={`/category/${cat.slug}`}
              className="ccard"
              // The card is one link, so the name is enough for the whole thing
              // and the image below can stay decorative.
              aria-label={`${cat.name}: ${cat.blurb || t('shop the category')}`}
            >
              <span className="ccard__media">
                <Image
                  src={imageUrl(cat.image)}
                  alt=""
                  width={800}
                  height={1000}
                  // The hero is the above-the-fold priority; these sit just
                  // under it and must not compete for bandwidth with it.
                  loading="lazy"
                  sizes="(max-width: 767px) 78vw, (max-width: 1024px) 46vw, 23vw"
                />
              </span>
              <span className="ccard__body">
                <span className="ccard__title">
                  {cat.name}
                  <Icon name="arrow" size={14} />
                </span>
                {cat.blurb && <span className="ccard__blurb">{cat.blurb}</span>}
              </span>
            </Link>
          ))}
        </Reveal>
      </div>
    </section>
  );
}
