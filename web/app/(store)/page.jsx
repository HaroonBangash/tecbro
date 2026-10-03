import Image from 'next/image';
import Link from 'next/link';
import { getContent, getCategories, getProducts, getArticles, block } from '../../lib/api';
import { imageUrl, formatDate } from '../../lib/format';
import Icon from '../../components/Icon';
import Reveal from '../../components/Reveal';
import Marquee from '../../components/Marquee';
import SplitText from '../../components/motion/SplitText';
import HeroSlider from '../../components/hero/HeroSlider';
import CategoryShowcase from '../../components/CategoryShowcase';
import ShopByCategory from '../../components/ShopByCategory';
import ShopByJob from '../../components/ShopByJob';
import BundleSection from '../../components/bundles/BundleSection';
import ReviewMarquee from '../../components/ReviewMarquee';
import ProductCard from '../../components/ProductCard';

export const revalidate = 30;

/* slides-per-view, copied from the template's own widget settings */

function SectionHead({ eyebrow, heading, center = false, action = null }) {
  return (
    <Reveal
      className={`section-head${center ? ' section-head--center' : ''}`}
      direction="none"
    >
      <div>
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        {heading && <h2 className="h-section"><SplitText text={heading} /></h2>}
      </div>
      {action}
    </Reveal>
  );
}

export default async function HomePage() {
  const [content, categories, articles] = await Promise.all([
    getContent(), getCategories(), getArticles(4),
  ]);

  const hero = block(content, 'home.hero');

  /* The hero is campaign-driven now: one object per campaign in the
     `home.heroSlides` content block, editable in the admin panel. The old
     single `home.hero` block is the fallback if that block is ever missing,
     so the homepage can never end up with no hero at all. */
  const heroBlock = block(content, 'home.heroSlides');
  const heroSlides = heroBlock.slides?.length ? heroBlock.slides : [{
    id: 'default',
    eyebrow: hero.eyebrow,
    title: hero.wordmark,
    description: hero.subtitle,
    ctaText: hero.ctaText,
    ctaHref: hero.ctaHref || '/shop',
    desktopImage: hero.background || 'art/hero-home.jpg',
    foreground: hero.foreground,
    variant: 'wordmark',
    textSide: 'center',
    overlay: 'soft',
    theme: 'light',
  }];
  const newArrivals = block(content, 'home.newArrivals');
  const about = block(content, 'home.about');
  const promises = block(content, 'home.promises').items || [];

  // one pass over the catalogue; each slider takes the slice it needs, which can
  const all = await getProducts({});
  const catalogue = all.items || [];

  /* One product per category for New Arrivals. The featured flag returned
     eight coveralls and jackets, which is a row of near-identical pictures
     rather than a look at the range. Featured wins within a category, so the
     choice is still the shop's. */
  const oneEach = [...catalogue.reduce((acc, p) => {
    if (!p.category) return acc;
    const held = acc.get(p.category);
    if (!held || (p.featured && !held.featured)) acc.set(p.category, p);
    return acc;
  }, new Map()).values()];

  /* Counted from the catalogue this page already has, so the number under
     each job tile cannot drift from what its /shop?job= listing will show. */
  const jobCounts = catalogue.reduce((acc, p) => {
    for (const job of p.jobs || []) acc[job] = (acc[job] || 0) + 1;
    return acc;
  }, {});


  return (
    <>
      {/* -------------------------------------------------------------- hero */}
      <HeroSlider slides={heroSlides} autoplayMs={heroBlock.autoplayMs || 6500} />

      {/* ------------------------------------------------- category discovery
          Sits between the hero and New Arrivals so the first question a
          visitor can answer is "what can I shop?" before "what's new?".
          New Arrivals below is untouched -- it simply moved down. */}
      <CategoryShowcase
        categories={categories}
        block={block(content, 'home.categoryShowcase')}
      />

      {/* ---------------------------------------------------- shop by category
          The fast route into the catalogue, after the editorial section above
          and before New Arrivals. Studio tiles with the name on the image --
          navigation, not a product listing. */}
      <ShopByCategory
        categories={categories}
        block={block(content, 'home.shopByCategory')}
      />

      {/* ----------------------------------------------------------- reviews
          Between the category row and New Arrivals: the last thing before the
          product carousels is other people saying the kit fits. Tinted, so it
          separates the two white sections rather than extending them. */}
      <ReviewMarquee block={block(content, 'home.reviews')} />

      {/* ------------------------------------------------------ new arrivals
          A still grid, not a moving strip. One product from each category
          rather than the whole catalogue: this is a sampler of the range, and
          the shop pages are where you see everything. */}
      <section className="section arrivals">
        <div className="wrap">
          <SectionHead eyebrow={newArrivals.eyebrow} heading={newArrivals.heading} />
          <Reveal className="arrivals__grid" stagger={70}>
            {oneEach.map(p => (
              <ProductCard key={p.id} product={p} sizes="(max-width: 767px) 86vw, (max-width: 1024px) 46vw, 23vw" />
            ))}
          </Reveal>
        </div>
      </section>

      {/* ----------------------------------------------------------- promises
          Moved up to sit directly under New Arrivals: shipping and returns are
          what a browser wants to know the moment a price has caught them. */}
      <section className="section section--tint">
        <div className="wrap">
          <Reveal className="promises">
            {promises.map(item => (
              <div className="promise" key={item.title}>
                <Icon name={item.icon} size={38} stroke={1.4} />
                <h3>{item.title}</h3>
                <p>{item.body}</p>
              </div>
            ))}
          </Reveal>
        </div>
      </section>

      {/* -------------------------------------------------------- shop by job
          The one section that cuts the catalogue by where someone works rather
          than by what a garment is -- which is the question a buyer actually
          arrives with. Tall reportage frames, so it does not read as a third
          go at the category rows above. */}
      <ShopByJob block={block(content, 'home.shopByJob')} counts={jobCounts} />

      {/* -------------------------------------------------------------- about
          Moved up from below the split bands, into the slot the old category
          strip held. That strip asked "what are you working in?" and answered
          it with garment categories, directly under Shop by job, which answers
          the same question properly -- so it was the third category row on the
          page and the one with the least to say.

          Tinted because the strip it replaces was: without that, New Arrivals,
          Shop by job and this would run together as one white stretch.

          Three columns -- heading, the rotating badge, body -- as the template
          lays it out. */}
      <section className="section section--tint">
        <div className="wrap about-row">
          <Reveal>
            <p className="eyebrow">{about.eyebrow}</p>
            <h2 className="h-panel">{about.heading}</h2>
          </Reveal>
          <Reveal delay={60} className="about-row__badge">
            {about.badge && <div className="about-badge">{about.badge.replace(/\s*✦\s*$/, '')}</div>}
          </Reveal>
          <Reveal delay={120} className="about-row__body">
            {(about.body || []).map((para, i) => <p key={i}>{para}</p>)}
            <Link href={about.ctaHref || '/about'} className="link-arrow" style={{ marginTop: 18 }}>
              {about.ctaText}<Icon name="arrow" size={14} />
            </Link>
          </Reveal>
        </div>
      </section>

      {/* The only marquee left on this stretch. The second one sat on the far
          side of the range zone that used to be here; with the zone gone the
          two would have stacked as a pair of identical accent bands. */}
      <Marquee items={block(content, 'home.marqueeOne').items || []} />

      {/* ------------------------------------------------------------ bundles
          Replaces the old "Finish the kit" accessory rail. That was another
          product carousel on a page that already has two; this sells a reason
          to buy more than one thing at once. The discount is not decoration --
          server/src/bundles.js derives it from the basket, so it survives the
          checkout. */}
      <BundleSection block={block(content, 'home.bundles')} catalogue={catalogue} />

      <Marquee items={block(content, 'home.rangeMarquee').items || []} />

      {/* ------------------------------------------------------------ journal
          An orange band rather than the usual grey tint. It is the last
          section before the footer, and the page had run through grey, white
          and black by this point without any colour in it. */}
      <section className="section section--orange">
        <div className="wrap">
          {/* Heading and the link to everything else, both centred, with three
              equal cards under them. The card is picture, date, headline and
              nothing else: an excerpt under each one is a third piece of text
              competing with the two that already say what the piece is. */}
          <Reveal className="jhead" direction="none">
            {block(content, 'home.journal').eyebrow && (
              <p className="eyebrow">{block(content, 'home.journal').eyebrow}</p>
            )}
            <h2 className="h-section"><SplitText text={block(content, 'home.journal').heading} /></h2>
            <Link href="/journal" className="btn btn--ghost jhead__cta">
              {block(content, 'home.journal').ctaText || 'View all'}
            </Link>
          </Reveal>

          <Reveal className="jgrid" stagger={80}>
            {articles.slice(0, 3).map(a => (
              <Link key={a.slug} href={`/journal/${a.slug}`} className="jcard">
                <span className="jcard__media">
                  <Image
                    src={imageUrl(a.image)}
                    alt={a.title}
                    width={900} height={560}
                    loading="lazy"
                    sizes="(max-width: 767px) 88vw, (max-width: 1024px) 46vw, 31vw"
                  />
                </span>
                <time className="jcard__date" dateTime={a.publishedAt}>{formatDate(a.publishedAt)}</time>
                <h3 className="jcard__title">{a.title}</h3>
              </Link>
            ))}
          </Reveal>
        </div>
      </section>
    </>
  );
}
