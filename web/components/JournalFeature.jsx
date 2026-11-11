import Image from 'next/image';
import Link from '../lib/i18n/Link';
import Icon from './Icon';
import Reveal from './Reveal';
import SplitText from './motion/SplitText';
import { imageUrl } from '../lib/format';
import { getT } from '../lib/i18n/server';

/**
 * Tips and inspiration: a full-width industrial hero.
 *
 * One photograph edge to edge, darkened a little; over it, centred, a frosted
 * glass card with the pill, the heading, a line on what the journal covers
 * and the way in; under the card, four thumbnails, each a way into one
 * article.
 *
 * All of it is content (`home.journal`): `background` (and `backgroundFocus`)
 * is the hero photograph; `featured` lists the four thumbnails in order, each
 * with its article `slug`, a short `label`, its own `image` and a `focus` --
 * where the subject sits, as an object-position, so the crop keeps it in
 * frame. journal-feature.mjs installs the supplied photographs. A thumbnail
 * whose article is missing or unpublished is filled from the latest articles,
 * so the row is always complete.
 *
 * Server component.
 */

const COUNT = 4;

function pick(block, articles) {
  const bySlug = new Map(articles.map(a => [a.slug, a]));
  const chosen = [];
  for (const f of block.featured || []) {
    const slug = typeof f === 'string' ? f : f?.slug;
    const a = bySlug.get(slug);
    if (a && !chosen.some(c => c.slug === a.slug)) {
      chosen.push({ ...a, label: f?.label || a.title, image: f?.image || a.image, focus: f?.focus });
    }
  }
  for (const a of articles) {
    if (chosen.length >= COUNT) break;
    if (!chosen.some(c => c.slug === a.slug)) chosen.push({ ...a, label: a.title });
  }
  return chosen.slice(0, COUNT);
}

export default async function JournalFeature({ block = {}, articles = [] }) {
  const items = pick(block, articles);
  const background = block.background || items[0]?.image;
  if (!items.length && !background) return null;
  const t = await getT();

  return (
    <section className="section jfeat" aria-labelledby="jfeat-heading" data-header-theme="dark">
      {/* the band is the hero: the photograph, its overlay, and the content */}
      <div className="jfeat__band jfeat__hero">
        {background && (
          <div className="jfeat__bg" aria-hidden="true">
            <Image
              src={imageUrl(background)}
              alt=""
              fill
              loading="lazy"
              sizes="100vw"
              style={block.backgroundFocus ? { objectPosition: block.backgroundFocus } : undefined}
            />
          </div>
        )}

        <div className="wrap jfeat__inner">
          <Reveal className="jfeat__glass" direction="none">
            <header className="jfeat__glass-head">
              {block.eyebrow && (
                <p className="jfeat__pill">
                  <span className="jfeat__pill-mark" aria-hidden="true" />
                  {block.eyebrow}
                </p>
              )}
              <h2 className="jfeat__heading" id="jfeat-heading">
                {/* word by word, like the other section headings */}
                <SplitText text={block.heading || t('Tips and inspiration')} />
              </h2>
            </header>
            {block.blurb && <p className="jfeat__blurb">{block.blurb}</p>}
            <Link href={block.ctaHref || '/journal'} className="jfeat__cta">
              {block.ctaText || t('See all posts')}<Icon name="chevron" size={16} />
            </Link>
          </Reveal>

          {items.length > 0 && (
            <Reveal className="jfeat__thumbs" stagger={70}>
              {items.map(a => (
                <article className="jfeat__thumb" key={a.slug}>
                  <Link href={`/journal/${a.slug}`} className="jfeat__thumb-link" aria-label={`${a.label}: ${a.title}`}>
                    <Image
                      src={imageUrl(a.image)}
                      alt=""
                      fill
                      loading="lazy"
                      sizes="(max-width: 767px) 46vw, (max-width: 1024px) 46vw, 220px"
                      style={a.focus ? { objectPosition: a.focus } : undefined}
                    />
                    <span className="jfeat__thumb-label">{a.label}</span>
                  </Link>
                </article>
              ))}
            </Reveal>
          )}
        </div>
      </div>
    </section>
  );
}
