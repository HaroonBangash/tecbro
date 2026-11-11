import Link from '../lib/i18n/Link';
import Image from 'next/image';
import Icon from './Icon';
import Reveal from './Reveal';
import { imageUrl } from '../lib/format';
import { getT } from '../lib/i18n/server';

/**
 * Shop by job.
 *
 * This is the one category section on the page that is not a category section.
 * The other three cut the catalogue by what a garment IS -- coveralls, parkas,
 * gloves. This cuts it by where someone works, which is the question a buyer
 * actually arrives with: they know they run a freezer crew, not that they need
 * a bib overall.
 *
 * It is a real axis in the data, not a label: every product carries a `jobs`
 * array, and the public API already filters on it, so each tile goes to a live
 * /shop?job= listing rather than a page that has to be kept in step by hand.
 * Each tile says "Shop the range"; the product counts were taken off on request.
 *
 * Visually it has to stay distinct from the two sections above it. The
 * lifestyle section sets its copy BELOW the image; the studio row sets a
 * centred label ON a flat grey tile. This one is tall reportage photography
 * with the copy over the foot of the frame -- a different shape, a different
 * crop and a different kind of picture.
 *
 * Stays a server component; every interaction is CSS.
 */
export default async function ShopByJob({ block = {} }) {
  const items = (block.items || []).filter(j => j && j.slug && j.name);
  if (items.length < 2) return null;
  const t = await getT();

  return (
    <section className="section section--tight sbj" aria-label={block.heading || t('Shop by job')}>
      <div className="wrap">
        {(block.eyebrow || block.heading) && (
          <Reveal className="sbj__head" direction="none">
            {block.eyebrow && <p className="eyebrow">{block.eyebrow}</p>}
            {block.heading && <h2 className="h-section sbj__heading">{block.heading}</h2>}
          </Reveal>
        )}

        <Reveal className="sbj__grid" stagger={80}>
          {items.map(job => {
            return (
              <Link
                key={job.slug}
                href={`/shop?job=${job.slug}`}
                className="jtile"
                aria-label={t('Shop {name}', { name: job.name })}
              >
                <span className="jtile__media">
                  <Image
                    src={imageUrl(job.image)}
                    alt=""
                    width={900} height={1200}
                    /* well below the hero, so these must not compete with it */
                    loading="lazy"
                    sizes="(max-width: 767px) 84vw, (max-width: 1024px) 46vw, 24vw"
                  />
                  <span className="jtile__scrim" aria-hidden="true" />
                </span>

                <span className="jtile__body">
                  <span className="jtile__name">{job.name}</span>
                  {job.blurb && <span className="jtile__blurb">{job.blurb}</span>}
                  <span className="jtile__cta">
                    {/* no product count (taken off on request, Nov 2026) */}
                    {t('Shop the range')}
                    <Icon name="arrow" size={13} />
                  </span>
                </span>
              </Link>
            );
          })}
        </Reveal>
      </div>
    </section>
  );
}
