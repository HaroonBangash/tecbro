import Image from 'next/image';
import Link from '../lib/i18n/Link';
import Icon from './Icon';
import Reveal from './Reveal';
import { imageUrl } from '../lib/format';
import { getT } from '../lib/i18n/server';

/**
 * The sale band.
 *
 * One wide photograph with the offer set over its left third, which is why
 * the artwork is briefed with that third left open. Same footprint as the
 * reviews band above it, which is what was asked for.
 *
 * Everything in it is content: the headline, the line under it, the button and
 * its destination, and the badge. An empty `home.sale` block renders nothing
 * rather than an empty band, so turning the sale off is deleting the content
 * rather than editing the page.
 *
 * Server component.
 */
export default async function SaleBanner({ block = {} }) {
  if (!block.heading && !block.image) return null;
  const t = await getT();

  return (
    <section className="section sale" aria-label={block.heading || t('Sale')}>
      <div className="wrap">
        <Reveal className="sale__band" direction="none">
          <div className="sale__media">
            <Image
              src={imageUrl(block.image || 'art/page-banner.jpg')}
              alt=""
              width={1920} height={1080}
              loading="lazy"
              sizes="(max-width: 767px) 100vw, 1660px"
            />
          </div>

          <div className="sale__body">
            {block.badge && <span className="sale__badge">{block.badge}</span>}
            {block.eyebrow && <p className="eyebrow sale__eyebrow">{block.eyebrow}</p>}
            <h2 className="h-section sale__heading">{block.heading}</h2>
            {block.blurb && <p className="sale__blurb">{block.blurb}</p>}
            {block.ctaText && (
              <Link href={block.ctaHref || '/shop'} className="btn btn--light sale__cta">
                {block.ctaText}<Icon name="arrow" size={16} />
              </Link>
            )}
            {block.note && <p className="sale__note">{block.note}</p>}
          </div>
        </Reveal>
      </div>
    </section>
  );
}
