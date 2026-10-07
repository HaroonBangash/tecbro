import Image from 'next/image';
import Link from 'next/link';
import Icon from './Icon';
import Reveal from './Reveal';
import SplitText from './motion/SplitText';
import { imageUrl } from '../lib/format';

/**
 * Tips and inspiration: the journal on the homepage, as a full-width orange
 * band -- the orange of the strip at the top of the site.
 *
 * Copy on the left -- a pill, the heading, a line on what the journal covers
 * and the way in -- and the pictures on the right: one wide poster over a row
 * of three equal tiles. Every picture is a link to its article.
 *
 * Which articles appear is content, not code: `home.journal.featured` lists
 * them in order (the first is the poster, the next three the row), each with
 * an optional `image` of its own for the panel (journal-feature.mjs installs
 * the supplied photographs), a `focus` -- where its subject sits, as an
 * object-position, so the crop keeps the person in frame -- and, for the
 * poster, a short `label`. Anything missing or unpublished is filled from the
 * latest articles, so the panel is always complete.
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

export default function JournalFeature({ block = {}, articles = [] }) {
  const items = pick(block, articles);
  if (!items.length) return null;
  const [poster, ...row] = items;

  return (
    <section className="section jfeat" aria-labelledby="jfeat-heading">
      <div className="jfeat__band">
      <div className="wrap">
        <div className="jfeat__panel">
          <Reveal className="jfeat__copy" direction="none">
            {block.eyebrow && (
              <p className="jfeat__pill">
                <span className="jfeat__pill-mark" aria-hidden="true" />
                {block.eyebrow}
              </p>
            )}
            <h2 className="jfeat__heading" id="jfeat-heading">
              {/* word by word, like the other section headings */}
              <SplitText text={block.heading || 'Tips and inspiration'} />
            </h2>
            {block.blurb && <p className="jfeat__blurb">{block.blurb}</p>}
            <Link href={block.ctaHref || '/journal'} className="btn jfeat__cta">
              {block.ctaText || 'See all posts'}<Icon name="arrow" size={16} />
            </Link>
          </Reveal>

          <Reveal className="jfeat__media" stagger={70}>
            <Link href={`/journal/${poster.slug}`} className="jfeat__poster" aria-label={poster.title}>
              <Image
                src={imageUrl(poster.image)}
                alt=""
                fill
                loading="lazy"
                sizes="(max-width: 767px) 92vw, (max-width: 1024px) 48vw, 680px"
                style={poster.focus ? { objectPosition: poster.focus } : undefined}
              />
              <span className="jfeat__label">{poster.label}</span>
            </Link>

            {row.length > 0 && (
              <div className="jfeat__row">
                {row.map(a => (
                  <Link key={a.slug} href={`/journal/${a.slug}`} className="jfeat__thumb" aria-label={a.title}>
                    <Image
                      src={imageUrl(a.image)}
                      alt=""
                      fill
                      loading="lazy"
                      sizes="(max-width: 767px) 30vw, (max-width: 1024px) 16vw, 230px"
                      style={a.focus ? { objectPosition: a.focus } : undefined}
                    />
                    <span className="jfeat__thumb-title">{a.label}</span>
                  </Link>
                ))}
              </div>
            )}
          </Reveal>
        </div>
      </div>
      </div>
    </section>
  );
}
