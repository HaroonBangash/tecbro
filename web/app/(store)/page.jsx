import Image from 'next/image';
import Link from 'next/link';
import { getContent, getCategories, getProducts, getArticles, block } from '../../lib/api';
import { imageUrl, price } from '../../lib/format';
import Icon from '../../components/Icon';
import Reveal from '../../components/Reveal';
import Marquee from '../../components/Marquee';
import Carousel from '../../components/Carousel';
import SplitText from '../../components/motion/SplitText';
import Parallax from '../../components/motion/Parallax';
import HeroSlider from '../../components/hero/HeroSlider';
import CategoryShowcase from '../../components/CategoryShowcase';
import ShopByCategory from '../../components/ShopByCategory';
import ShopByJob from '../../components/ShopByJob';
import ReviewMarquee from '../../components/ReviewMarquee';
import AutoScroll from '../../components/AutoScroll';
import ProductCard from '../../components/ProductCard';

export const revalidate = 30;

/* slides-per-view, copied from the template's own widget settings */
const PER_SPLIT = { desktop: 1.9, laptop: 2.1, tabletExtra: 2.1, tablet: 1.5, mobileExtra: 1.5, mobile: 1.5 };
const PER_KIT = { desktop: 3, laptop: 3, tabletExtra: 3, tablet: 3, mobileExtra: 3, mobile: 1.5 };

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

function SplitBand({ data, products, flip = false }) {
  if (!data.heading) return null;
  return (
    <Reveal className={`split${flip ? ' split--flip' : ''}`}>
      <div className="split__media" style={{ backgroundImage: `url(${imageUrl(data.image)})` }} role="presentation" />
      <div className="split__body">
        <h2 className="h-lg">{data.heading}</h2>
        <div style={{ marginTop: 36 }}>
          <Carousel label={data.heading} perView={PER_SPLIT}>
            {products.map(p => <ProductCard key={p.id} product={p} sizes="(max-width: 767px) 60vw, 26vw" />)}
          </Carousel>
        </div>
        <div className="split__foot">
          <p className="split__blurb">{data.blurb}</p>
          <Link href={data.ctaHref || '/shop'} className="btn">{data.ctaText}<Icon name="arrow" size={16} /></Link>
        </div>
      </div>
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
  const catsBlock = block(content, 'home.categories');
  const range = block(content, 'home.range');
  const splitOne = block(content, 'home.splitOne');
  const splitTwo = block(content, 'home.splitTwo');
  const about = block(content, 'home.about');
  const promises = block(content, 'home.promises').items || [];
  const kit = block(content, 'home.finishTheKit');
  const specs = block(content, 'home.specs');

  // one pass over the catalogue; each slider takes the slice it needs, which can
  // span several categories the way the template's sliders do
  const [featured, all] = await Promise.all([
    getProducts({ featured: '1', limit: 8 }),
    getProducts({}),
  ]);
  const catalogue = all.items || [];
  const inCategories = list => catalogue.filter(p => (list || []).includes(p.category)).slice(0, 8);

  const splitOneItems = { items: inCategories(splitOne.categories) };
  const splitTwoItems = { items: inCategories(splitTwo.categories) };
  const kitItems = { items: inCategories(kit.categories) };

  /* Counted from the catalogue this page already has, so the number under
     each job tile cannot drift from what its /shop?job= listing will show. */
  const jobCounts = catalogue.reduce((acc, p) => {
    for (const job of p.jobs || []) acc[job] = (acc[job] || 0) + 1;
    return acc;
  }, {});

  const bySlug = new Map(catalogue.map(p => [p.slug, p]));
  const specProducts = Object.fromEntries(
    (specs.items || []).filter(i => i.product).map(i => [i.product, bySlug.get(i.product) || null])
  );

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
          The rail scrolls itself now, the same way the reviews band does.
          These cards are interactive, unlike the review cards, so the strip
          stops the moment a pointer enters it -- a card sliding out from under
          the cursor as you reach for Quick View would be worse than no motion
          at all. The heading stays in the container; the strip is full-bleed,
          so the section has to clip. */}
      <section className="section arrivals">
        <div className="wrap">
          <SectionHead eyebrow={newArrivals.eyebrow} heading={newArrivals.heading} />
        </div>
        <AutoScroll
          label="new arrivals"
          className="ascroll--products"
          /* slower than the reviews: a product card carries more to read, and
             a price that hurries past is not a price anyone reads */
          secondsPerCard={7}
        >
          {(featured.items || []).map(p => (
            <ProductCard key={p.id} product={p} sizes="(max-width: 767px) 62vw, 24vw" />
          ))}
        </AutoScroll>
      </section>

      {/* -------------------------------------------------------- shop by job
          The one section that cuts the catalogue by where someone works rather
          than by what a garment is -- which is the question a buyer actually
          arrives with. Tall reportage frames, so it does not read as a third
          go at the category rows above. */}
      <ShopByJob block={block(content, 'home.shopByJob')} counts={jobCounts} />

      {/* --------------------------------------------------------- categories */}
      <section className="section section--tight section--tint">
        <div className="wrap">
          <SectionHead eyebrow={catsBlock.eyebrow} heading={catsBlock.heading} />
          {/* the tiles must be the flex children themselves, so the hovered one
              can grow and the rest give way the way the template's does */}
          <Reveal className="cat-grid">
            {categories.filter(c => c.count > 0).slice(0, 5).map(cat => (
              <Link key={cat.slug} href={`/category/${cat.slug}`} className="cat-tile">
                <div className="cat-tile__media">
                  <Image
                    src={imageUrl(cat.image)}
                    alt={cat.name}
                    width={800} height={1000}
                    sizes="(max-width: 1024px) 200px, 22vw"
                  />
                </div>
                <p className="cat-tile__label">{cat.name}<Icon name="arrow" size={14} /></p>
              </Link>
            ))}
          </Reveal>
        </div>
      </section>

      <Marquee items={block(content, 'home.marqueeOne').items || []} />

      {/* --------------------------------------------- range + the split bands
          Grouped into one tinted zone. Measured separately these were three
          consecutive white bands totalling ~2000px, which is most of why the
          middle of the page read as one undifferentiated stretch. */}
      <div className="zone zone--tint">
        <section className="section section--top">
          <div className="wrap">
            <SectionHead eyebrow={range.eyebrow} heading={range.heading} center />
          </div>
        </section>

        <SplitBand data={splitOne} products={splitOneItems.items || []} />
        <SplitBand data={splitTwo} products={splitTwoItems.items || []} flip />
      </div>

      <Marquee items={block(content, 'home.marqueeTwo').items || []} />

      {/* -------------------------------------------------------------- about */}
      {/* three columns - heading, the rotating badge, body - as the template lays it out */}
      <section className="section" style={{ paddingBottom: 0 }}>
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

      {/* ----------------------------------------------------------- promises */}
      <section className="section section--tint" style={{ paddingTop: 60 }}>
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

      {/* ------------------------------------------------------ finish the kit */}
      <section className="section section--tight">
        <div className="wrap">
          <SectionHead eyebrow={kit.eyebrow} heading={kit.heading} center />
          <Carousel label={kit.heading || 'Accessories'} perView={PER_KIT}>
            {(kitItems.items || []).map(p => <ProductCard key={p.id} product={p} />)}
          </Carousel>
        </div>
      </section>

      {/* -------------------------------------------------------------- specs */}
      <section className="section section--tight">
        <div className="wrap">
          <Reveal className="specs" style={{ backgroundImage: `url(${imageUrl(specs.background)})` }}>
            <div className="specs__head on-dark">
              <p className="eyebrow">{specs.eyebrow}</p>
              <h2 className="h-section">{specs.heading}</h2>
            </div>
            <div className="specs__cards">
              {(specs.items || []).map((item, i) => {
                const product = specProducts[item.product];
                return (
                  <div className="spec-card" key={i}>
                    <p className="spec-card__quote">“{item.quote}”</p>
                    <div className="spec-card__meta">
                      <p className="spec-card__source">{item.source}</p>
                      <p className="spec-card__note"><Icon name="check" size={13} />{item.note}</p>
                    </div>
                    {product && (
                      <Link href={`/product/${product.slug}`} className="spec-card__product">
                        <Image src={imageUrl(product.images[0])} alt="" width={42} height={42} />
                        <span>
                          <b>{product.categoryName}</b>
                          {price(product.minPrice)}
                        </span>
                      </Link>
                    )}
                  </div>
                );
              })}
            </div>
          </Reveal>
        </div>
      </section>

      <Marquee items={block(content, 'home.rangeMarquee').items || []} variant="small" />

      {/* ------------------------------------------------------------ journal
          Tinted: this was the last long white band before the footer, leaving
          the foot of the page reading as one stretch again. */}
      <section className="section section--tint">
        <div className="wrap">
          <SectionHead
            eyebrow={block(content, 'home.journal').eyebrow}
            heading={block(content, 'home.journal').heading}
            action={
              <Link href="/journal" className="btn btn--ghost">
                {block(content, 'home.journal').ctaText || 'see all posts'}<Icon name="arrow" size={15} />
              </Link>
            }
          />
          {/* one feature card beside a stacked list, as the template lays it out */}
          <div className="journal-feature">
            <Reveal className="journal-feature__main">
              {articles[0] && (
                <Link href={`/journal/${articles[0].slug}`} className="acard">
                  <div className="acard__media">
                    <Image
                      src={imageUrl(articles[0].image)}
                      alt={articles[0].title}
                      width={900} height={600}
                      sizes="(max-width: 900px) 92vw, 46vw"
                    />
                  </div>
                  <p className="acard__cat">{articles[0].category}</p>
                  <h2>{articles[0].title}</h2>
                  <p>{articles[0].excerpt}</p>
                </Link>
              )}
            </Reveal>

            <div className="journal-feature__list">
              {articles.slice(1, 4).map((a, i) => (
                <Reveal key={a.slug} delay={(i + 1) * 70}>
                  <Link href={`/journal/${a.slug}`} className="acard journal-row">
                    <div className="acard__media">
                      <Image
                        src={imageUrl(a.image)}
                        alt={a.title}
                        width={400} height={300}
                        sizes="(max-width: 560px) 30vw, 200px"
                      />
                    </div>
                    <div>
                      <h3>{a.title}</h3>
                      <p>{a.excerpt}</p>
                    </div>
                  </Link>
                </Reveal>
              ))}
            </div>
          </div>

        </div>
      </section>
    </>
  );
}
