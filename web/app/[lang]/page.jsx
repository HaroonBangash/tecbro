import { Suspense } from 'react';
import Link from '../../lib/i18n/Link';
import { getContent, getCategories, getProducts, getArticles, getRail, block, freeFrom } from '../../lib/api';
import AboutBadge from '../../components/AboutBadge';
import Icon from '../../components/Icon';
import Reveal from '../../components/Reveal';
import PartnerStrip from '../../components/PartnerStrip';
import SplitText from '../../components/motion/SplitText';
import HeroSlider from '../../components/hero/HeroSlider';
import SaleShowcase from '../../components/SaleShowcase';
import ShopByCategory from '../../components/ShopByCategory';
import Rail from '../../components/Rail';
import VideoBand from '../../components/VideoBand';
import ShopByJob from '../../components/ShopByJob';
import SaleBanner from '../../components/SaleBanner';
import ReviewCards from '../../components/ReviewCards';
import StatsCounter from '../../components/StatsCounter';
import JournalFeature from '../../components/JournalFeature';
import ColdKit from '../../components/ColdKit';
import ProductCard from '../../components/ProductCard';
import ProductRing from '../../components/ProductRing';
import HangingRail from '../../components/HangingRail';
import ArrivalsFit from '../../components/ArrivalsFit';
import HomeSection from '../../components/home/HomeSection';
import { resolveLayout } from '../../lib/homeLayout';
import { getT } from '../../lib/i18n/server';
import { alternates, og, organizationJsonLd, ldJson } from '../../lib/seo';
import { saleSummary } from '../../lib/sale';

/* the words people search for, on the page Google sends most of them to */
export async function generateMetadata() {
  const [t, content] = await Promise.all([getT(), getContent()]);
  const title = t('Insulated Freezer Suits, Coveralls & Cold Workwear | Tecbro');
  const description = t('CHILL-BLOC® insulated coveralls, parkas, bib overalls and gloves rated to −50°F for freezers, cold storage and job sites. Free US shipping over {amount}, free returns.', { amount: freeFrom(content) });
  return {
    title: { absolute: title },
    description,
    alternates: alternates('/', t.lang),
    openGraph: og('/', t.lang, { type: 'website', title, description, images: [{ url: '/img/art/hero-home.jpg', alt: 'Tecbro' }] }),
  };
}

export const revalidate = 30;

/* the numbers band until `home.stats` is saved in the admin */
const STATS_DEFAULT = { items: [
  { figure: '1,000+', label: 'Happy customers' },
  { figure: '4.9', label: 'Average review rating' },
  { figure: '5+', label: 'Years in industry' },
  { figure: '20+', label: 'Cold storage locations' },
] };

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
  const t = await getT();
  const [content, categories, articles, rail] = await Promise.all([
    getContent(), getCategories(), getArticles(), getRail(),
  ]);

  const hero = block(content, 'home.hero');

  /* The hero is campaign-driven now: one object per campaign in the
     `home.heroSlides` content block, editable in the admin panel. The old
     single `home.hero` block is the fallback if that block is ever missing,
     so the homepage can never end up with no hero at all. */
  const heroBlock = block(content, 'home.heroSlides');
  /* a banner switched off in the admin (Homepage banners) is left out */
  const shownSlides = (heroBlock.slides || []).filter(s => s && s.enabled !== false && s.desktopImage);
  const heroSlides = shownSlides.length ? shownSlides : [{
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
  /* The top of the page: the sale page's banner while a sale is on and
     `use` in home.heroSlides is "sale" -- set it back to "campaign" (or let
     the sale end) and the campaign slides above return, unchanged. */
  const sale = block(content, 'shop.sale');
  const saleBanner = block(content, 'shop.saleBanner');
  const saleHero = heroBlock.use === 'sale' && saleSummary(sale).on && (saleBanner.slides || []).length > 2;

  const newArrivals = block(content, 'home.newArrivals');
  const about = block(content, 'home.about');
  const promises = block(content, 'home.promises').items || [];
  const coldKit = block(content, 'home.coldKit');
  const statsBlock = block(content, 'home.stats');
  const stats = Array.isArray(statsBlock.items) ? statsBlock : STATS_DEFAULT;
  const coldKitSlugs = new Set((coldKit.zones || []).flatMap(z => (z.picks || []).map(k => k.slug)));

  // one pass over the catalogue; each slider takes the slice it needs, which can
  const all = await getProducts({});
  const catalogue = all.items || [];

  /* One product per category for New Arrivals. The featured flag returned
     eight coveralls and jackets, which is a row of near-identical pictures
     rather than a look at the range. Featured wins within a category, so the
     choice is still the shop's. */
  const oneEachCategory = [...catalogue.reduce((acc, p) => {
    if (!p.category) return acc;
    const held = acc.get(p.category);
    if (!held || (p.featured && !held.featured)) acc.set(p.category, p);
    return acc;
  }, new Map()).values()];
  /* When the shop names its new arrivals (`products` in home.newArrivals, a
     list of slugs, in order), the row is exactly those; the same list puts
     them first in every listing (server/src/routes/public.js). */
  const bySlug = new Map(catalogue.map(p => [p.slug, p]));
  const named = (newArrivals.products || []).map(s => bySlug.get(s)).filter(Boolean);
  const oneEach = named.length ? named : oneEachCategory;
  /* How the row pages (admin › Product order › New Arrivals): cards per page
     on a computer (3-6) and on a phone (2: one row, or 4: two by two), and
     how many of the list each shows (the rest hidden there; none: all). */
  const arrLayout = newArrivals.layout || {};
  const perDesk = [3, 4, 5, 6].includes(arrLayout.desktop) ? arrLayout.desktop : 5;
  const perPhone = arrLayout.mobile === 2 ? 2 : 4;
  const showDesk = Number(arrLayout.showDesktop) > 0 ? Number(arrLayout.showDesktop) : Infinity;
  const showPhone = Number(arrLayout.showMobile) > 0 ? Number(arrLayout.showMobile) : Infinity;


  /* The product ring (ProductRing.jsx): the garments `products` in home.ring
     names, in order; or else the hanging rail's garments, in the rail's
     order (Dec 2026: the shop is comparing the two sections, so they show
     the same products -- admin › Homepage rail changes both); or else up to
     ten garments taken in turn from the coveralls, jackets and bib overalls
     (the gloves and hats are too small to stand in it). Only what the ring
     shows is sent to the browser. */
  const ringBlock = block(content, 'home.ring');
  const ringFromRail = [...new Set((rail.items || []).map(i => i.product?.slug).filter(Boolean))]
    .map(s => bySlug.get(s)).filter(p => p?.images?.[0]);
  /* admin › Homepage ring: [{ slug, image }] (a bare slug in older saves); the
     image is the photo picked for the ring, else the product's first */
  const ringOwn = (ringBlock.products || [])
    .map(x => (typeof x === 'string' ? { slug: x } : x))
    .map(x => { const p = bySlug.get(x?.slug); return p ? { ...p, ringImage: x.image || '' } : null; })
    .filter(Boolean);
  const ringNamed = ringOwn.length >= 3 ? ringOwn : ringFromRail;
  const ringPool = ['coveralls', 'jackets-parkas', 'bib-overalls']
    .map(c => catalogue.filter(p => p.category === c && p.images?.[0]));
  const ringAuto = [];
  for (let r = 0; ringAuto.length < 10 && ringPool.some(l => l[r]); r++) {
    for (const list of ringPool) if (list[r] && ringAuto.length < 10) ringAuto.push(list[r]);
  }
  const ringProducts = (ringNamed.length >= 3 ? ringNamed : ringAuto).filter(p => p.ringImage || p.images?.[0]).slice(0, 14).map(p => ({
    id: p.id, slug: p.slug, title: p.title, line: p.line, name: p.name, categoryName: p.categoryName,
    tagline: p.tagline, rating: p.rating, warmth: p.warmth, image: p.ringImage || p.images?.[0],
    minPrice: p.minPrice, salePercent: p.salePercent, saleMinPrice: p.saleMinPrice,
    colors: p.colors, sizes: p.sizes, features: (p.features || []).slice(0, 3),
  }));

  const layout = resolveLayout(block(content, 'home.layout'), rail.position);
  const statsItems = (stats.items || []).filter(x => x && String(x.figure || '').trim() && x.label);
  /* hidden in Homepage layout: hidden in the reviews band too */
  const statsInReviews = stats.showInReviewsBand === true && !layout.find(s => s.id === 'stats')?.hidden;
  const BUILT = {
    /* First after the hero, in the slot the category showcase held. A rail,
       not a grid: the products run across a row that scrolls sideways, so the
       section is one band deep at any width and there is room for more than
       fits. `glass` in home.newArrivals, an experiment: "warm", "orange" and
       "blue" are liquid glass on the warm neutrals, a saturated orange or the
       brand blues; "frosted" (or true) the pale orange frosted glass; "ice"
       the icy liquid glass band; false the plain section. */
    arrivals: () => (
      <section className={`section arrivals arrivals--m${perPhone}${newArrivals.glass ? ' arrivals--glass' : ''}${
        { warm: ' arrivals--liquid arrivals--warm', orange: ' arrivals--liquid arrivals--amber', blue: ' arrivals--liquid arrivals--blue',
          ice: ' arrivals--ice' }[newArrivals.glass] || ''}`}>
        <div className="wrap">
          {/* The row scrolls natively, which is what a phone and a trackpad
              want. Rail adds what a mouse has no other way to do: drag it, or
              step it a screenful at a time with the arrows beside the heading. */}
          <Rail label={t('New arrivals')} head={<SectionHead eyebrow={newArrivals.eyebrow} heading={newArrivals.heading} />}>
            <Reveal className="arrivals__grid" stagger={70} data-cards={perDesk} style={{ '--arr-desk': perDesk }}>
              {oneEach.map((p, i) => (
                <ProductCard key={p.id} product={p} showPrice={false} sizes="(max-width: 767px) 48vw, (max-width: 1024px) 42vw, 22vw"
                             className={[i >= showDesk && 'arr-off-desk', i >= showPhone && 'arr-off-phone'].filter(Boolean).join(' ')} />
              ))}
            </Reveal>
          </Rail>
          {/* phone: the photos as tall as fills the screen (ArrivalsFit.jsx) */}
          <ArrivalsFit />
        </div>
      </section>
    ),
    /* the garments on the swinging rail: only while it is on (admin › Homepage
       rail) with at least two garments linked to products on sale */
    rail: () => (rail.show ? <HangingRail items={rail.items} heading={rail.heading} /> : null),
    /* the garments standing on a turning ring; pick one to see it */
    ring: () => (ringProducts.length >= 3 ? (
      <ProductRing products={ringProducts} eyebrow={ringBlock.eyebrow} heading={ringBlock.heading} />
    ) : null),
    /* the one place the gear is shown being worn; full width at its own 16:9,
       because the titles in it are placed for that frame */
    video: () => <VideoBand block={block(content, 'home.video')} />,
    /* the four numbers that count up from 0 (StatsCounter.jsx), over the
       reviews; what they say is `home.stats` (admin › Page content) */
    stats: () => {
      if (statsInReviews) return null;   /* drawn in the reviews band instead */
      return statsItems.length ? (
        <section className="section stats-band" aria-label={t('Tecbro in numbers')}>
          <div className="wrap"><StatsCounter items={statsItems} /></div>
        </section>
      ) : null;
    },
    /* with `showInReviewsBand` ticked in home.stats, the numbers take the place of
       the rating line under the reviews heading */
    reviews: () => <ReviewCards block={block(content, 'home.reviews')} catalogue={catalogue}
                                stats={statsInReviews && statsItems.length ? statsItems : null} />,
    categories: () => <ShopByCategory categories={categories} block={block(content, 'home.shopByCategory')} />,
    /* the range by the temperature someone works in; only the products the
       zones name are sent to the client */
    coldkit: () => <ColdKit block={coldKit} products={catalogue.filter(p => coldKitSlugs.has(p.slug))} />,
    /* shipping and returns, in the logo's blue and black (section--brand);
       section--green is the site-green version, one class away */
    promises: () => (
      <section className="section section--brand">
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
    ),
    jobs: () => <ShopByJob block={block(content, 'home.shopByJob')} />,
    /* the orange strip: the companies Tecbro works with, scrolling */
    partners: () => <PartnerStrip />,
    sale: () => <SaleBanner block={block(content, 'home.sale')} />,
    /* the copy on the left, the pictures on the right; which articles, and
       their callouts, are content (`home.journal.featured`) */
    journal: () => <JournalFeature block={block(content, 'home.journal')} articles={articles} />,
    /* three columns -- heading, the rotating badge, body */
    about: () => (
      <section className="section section--tint">
        <div className="wrap about-row">
          <Reveal>
            <p className="eyebrow">{about.eyebrow}</p>
            <h2 className="h-panel">{about.heading}</h2>
          </Reveal>
          <Reveal delay={60} className="about-row__badge">
            <AboutBadge text={about.badge} />
          </Reveal>
          <Reveal delay={120} className="about-row__body">
            {(about.body || []).map((para, i) => <p key={i}>{para}</p>)}
            <Link href={about.ctaHref || '/about'} className="link-arrow" style={{ marginTop: 18 }}>
              {about.ctaText}<Icon name="arrow" size={14} />
            </Link>
          </Reveal>
        </div>
      </section>
    ),
  };

  return (
    <>
      {/* the business and the site, for Google (lib/seo.js) */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(organizationJsonLd(block(content, 'site'), t.lang)) }} />
      {/* the page's one main heading: the hero's titles are slides, each an h2 */}
      <h1 className="sr-only">{t('Tecbro insulated workwear: freezer suits, coveralls, parkas, bib overalls and gloves rated to −50°F')}</h1>

      {/* -------------------------------------------------------------- hero */}
      {saleHero ? (
        <SaleShowcase block={saleBanner} sale={sale} target="/shop?sale=1"
                      social={(block(content, 'site').social || []).filter(s => s.href)} />
      ) : (
        <HeroSlider slides={heroSlides} autoplayMs={heroBlock.autoplayMs || 6500} />
      )}

      {/* Every section under the hero, in the order set in admin › Homepage
          layout (`home.layout`, lib/homeLayout.js): the built-in ones below,
          by name, and the ones the shop added itself (HomeSection.jsx). With
          nothing saved, the page is in the order it was built in, the rail
          where admin › Homepage rail put it.

          Each is in its own Suspense boundary. They are all in the page as it
          arrives (nothing in them waits), but React starts each up as its own
          small piece of work instead of the whole page in one block, so the
          browser is never held up long -- the speed audits' "long tasks" /
          "total blocking time". A boundary adds nothing to the page itself,
          so the sections stay side by side for the spacing rules. */}
      {layout.filter(s => !s.hidden).map(s => {
        const draw = BUILT[s.id] || (() => <HomeSection section={s} catalogue={catalogue} />);
        const node = draw();
        return node ? <Suspense key={s.id} fallback={null}>{node}</Suspense> : null;
      })}
    </>
  );
}
