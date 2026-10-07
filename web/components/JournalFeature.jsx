import Image from 'next/image';
import Link from 'next/link';
import Icon from './Icon';
import Reveal from './Reveal';
import SplitText from './motion/SplitText';
import { imageUrl } from '../lib/format';

/**
 * Tips and inspiration: the journal on the homepage, as one panel.
 *
 * Copy on the left -- a pill, the heading, a line on what the journal covers
 * and the way in -- and the pictures on the right: one wide tile holding two
 * articles side by side, each named by a small callout, over a row of three
 * more. Every picture is a link to its article.
 *
 * Which articles appear is content, not code: `home.journal.featured` lists
 * slugs in order (the first two share the wide tile, the next three are the
 * row), each with an optional short `label` for its callout and an optional
 * `image` cropped to the garment (made by journal-trims.mjs). Anything missing
 * or unpublished is filled from the latest articles, so the panel is always
 * complete.
 *
 * The journal's photographs are product shots, most of them on white. In the
 * wide tile they are blended into the tile's tint (multiply), so the garments
 * stand on the tile rather than in white squares.
 *
 * Server component.
 */

function pick(block, articles) {
  const bySlug = new Map(articles.map(a => [a.slug, a]));
  const chosen = [];
  for (const f of block.featured || []) {
    const slug = typeof f === 'string' ? f : f?.slug;
    const a = bySlug.get(slug);
    // `image` on the entry is a copy cropped to the garment (journal-trims.mjs)
    if (a && !chosen.some(c => c.slug === a.slug)) chosen.push({ ...a, label: f?.label || a.title, image: f?.image || a.image });
  }
  for (const a of articles) {
    if (chosen.length >= 5) break;
    if (!chosen.some(c => c.slug === a.slug)) chosen.push({ ...a, label: a.title });
  }
  return chosen.slice(0, 5);
}

export default function JournalFeature({ block = {}, articles = [] }) {
  const items = pick(block, articles);
  if (!items.length) return null;
  const pair = items.slice(0, 2);
  const row = items.slice(2, 5);

  return (
    <section className="section jfeat" aria-labelledby="jfeat-heading">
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
            <div className={`jfeat__wide jfeat__wide--${pair.length}`}>
              {pair.map(a => (
                <Link key={a.slug} href={`/journal/${a.slug}`} className="jfeat__item" aria-label={a.title}>
                  <span className="jfeat__callout">
                    <span className="jfeat__callout-text">{a.label}</span>
                    <span className="jfeat__callout-tick" aria-hidden="true" />
                  </span>
                  <span className="jfeat__shot">
                    <Image
                      src={imageUrl(a.image)}
                      alt=""
                      fill
                      loading="lazy"
                      sizes="(max-width: 767px) 46vw, (max-width: 1024px) 40vw, 300px"
                    />
                  </span>
                </Link>
              ))}
            </div>

            {row.length > 0 && (
              <div className="jfeat__row">
                {row.map(a => (
                  <Link key={a.slug} href={`/journal/${a.slug}`} className="jfeat__thumb" aria-label={a.title}>
                    <Image
                      src={imageUrl(a.image)}
                      alt=""
                      fill
                      loading="lazy"
                      sizes="(max-width: 767px) 30vw, (max-width: 1024px) 26vw, 220px"
                    />
                    <span className="jfeat__thumb-title">{a.label}</span>
                  </Link>
                ))}
              </div>
            )}
          </Reveal>
        </div>
      </div>
    </section>
  );
}
