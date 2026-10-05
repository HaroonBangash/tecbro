import Image from 'next/image';
import Link from 'next/link';
import { getContent, getCategories, getProducts, getArticles, block } from '../../lib/api';
import { imageUrl, formatDate } from '../../lib/format';
import Icon from '../../components/Icon';
import Reveal from '../../components/Reveal';
import Marquee from '../../components/Marquee';
import SplitText from '../../components/motion/SplitText';
import HeroSlider from '../../components/hero/HeroSlider';
import ShopByCategory from '../../components/ShopByCategory';
import Rail from '../../components/Rail';
import VideoBand from '../../components/VideoBand';
import ShopByJob from '../../components/ShopByJob';
import SaleBanner from '../../components/SaleBanner';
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

      {/* ------------------------------------------------------ new arrivals
          First after the hero, in the slot the category showcase held. That
          showcase was four reportage photographs captioned with the same four
          category names Shop by category gives below -- the same question
          answered twice, once with scenery and once with the garments.

          A rail, not a grid: the products run across a row that scrolls
          sideways, so the section is one band deep at any width and there is
          room for more than fits. One product from each category rather than
          the whole catalogue -- a sampler, with the shop pages for the rest. */}
      <section className="section arrivals">
        <div className="wrap">
          <SectionHead eyebrow={newArrivals.eyebrow} heading={newArrivals.heading} />
          {/* The row scrolls natively, which is what a phone and a trackpad
              want. Rail adds what a mouse has no other way to do: drag it, or
              step it a screenful at a time with the buttons. */}
          <Rail label="New arrivals">
            <Reveal className="arrivals__grid" stagger={70}>
              {oneEach.map(p => (
                <ProductCard key={p.id} product={p} sizes="(max-width: 767px) 68vw, (max-width: 1024px) 42vw, 23vw" />
              ))}
            </Reveal>
          </Rail>
        </div>
      </section>

      {/* ---------------------------------------------------------- the film
          Between the products and the way into the catalogue: it is the one
          place on the page where the gear is shown being worn rather than
          photographed, and it earns its weight there more than it would
          further down. Full width at its own 16:9, because the titles in it
          are placed for that frame. */}
      <VideoBand block={block(content, 'home.video')} />

      {/* ----------------------------------------------------------- reviews
          Straight after the film. The film is the shop talking about its own
          gear; this is the people who bought it, which is the right thing to
          follow a claim with. Tinted, so it separates the white band above it
          from the white one below rather than extending either. */}
      <ReviewMarquee block={block(content, 'home.reviews')} catalogue={catalogue} />

      {/* ---------------------------------------------------- shop by category
          The fast route into the catalogue, after the case for it has been
          made. Studio tiles with the name on the image -- navigation, not a
          product listing, which is why it is a row of four like Shop by job
          rather than a block of large squares. */}
      <ShopByCategory
        categories={categories}
        block={block(content, 'home.shopByCategory')}
      />

      {/* ----------------------------------------------------------- promises
          Shipping and returns, before Shop by job. It used to sit directly
          under New Arrivals; New Arrivals has moved to the top of the page and
          this band stayed where it was rather than following it up there. */}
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

      {/* The only marquee left on this stretch. The second one sat on the far
          side of the range zone that used to be here; with the zone gone the
          two would have stacked as a pair of identical accent bands. */}
      <Marquee items={block(content, 'home.marqueeOne').items || []} />

      {/* --------------------------------------------------------------- sale
          Same shape as the reviews band above it, which is what was asked
          for: one wide photograph with the offer over it. The bundle section
          that used to sit here moved to the product page, where a
          recommendation can be about the thing you are actually looking at. */}
      <SaleBanner block={block(content, 'home.sale')} />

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

      {/* -------------------------------------------------------------- about
          Last on the page, after the journal. It sat between Shop by job and
          the marquee, which put a block of company copy in the middle of the
          run of things to buy; who the company is reads better once someone
          has seen the range and the writing.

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
    </>
  );
}
