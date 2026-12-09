import { Suspense } from 'react';
import Link from '../../lib/i18n/Link';
import { getContent, getCategories, getProducts, getArticles, getRail, block } from '../../lib/api';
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
import JournalFeature from '../../components/JournalFeature';
import ColdKit from '../../components/ColdKit';
import ProductCard from '../../components/ProductCard';
import HangingRail from '../../components/HangingRail';
import ArrivalsFit from '../../components/ArrivalsFit';
import { getT } from '../../lib/i18n/server';
import { alternates, og, organizationJsonLd, ldJson } from '../../lib/seo';

/* the words people search for, on the page Google sends most of them to */
export async function generateMetadata() {
  const t = await getT();
  const title = t('Insulated Freezer Suits, Coveralls & Cold Workwear | Tecbro');
  const description = t('CHILL-BLOC® insulated coveralls, parkas, bib overalls and gloves rated to −50°F for freezers, cold storage and job sites. Free US shipping over $50, free returns.');
  return {
    title: { absolute: title },
    description,
    alternates: alternates('/', t.lang),
    openGraph: og('/', t.lang, { type: 'website', title, description, images: [{ url: '/img/art/hero-home.jpg', alt: 'Tecbro' }] }),
  };
}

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
  const t = await getT();
  const [content, categories, articles, rail] = await Promise.all([
    getContent(), getCategories(), getArticles(), getRail(),
  ]);
  /* The hanging rail goes wherever the admin put it ("Homepage rail"), and
     only when it is on with at least two garments linked to products on sale. */
  const railAt = position => (rail.show && rail.position === position
    ? <HangingRail items={rail.items} heading={rail.heading} />
    : null);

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
  const saleHero = heroBlock.use === 'sale' && sale.percent > 0 && (saleBanner.slides || []).length > 2;

  const newArrivals = block(content, 'home.newArrivals');
  const about = block(content, 'home.about');
  const promises = block(content, 'home.promises').items || [];
  const coldKit = block(content, 'home.coldKit');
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

      {/* The sections below are in Suspense boundaries, five groups. They are
          all in the page as it arrives (nothing in them waits), but React
          starts each group up as its own small piece of work instead of the
          whole page in one block, so the browser is never held up long --
          the speed audits' "long tasks" / "total blocking time". */}
      <Suspense fallback={null}>
      {railAt('before-arrivals')}

      {/* ------------------------------------------------------ new arrivals
          First after the hero, in the slot the category showcase held. That
          showcase was four reportage photographs captioned with the same four
          category names Shop by category gives below -- the same question
          answered twice, once with scenery and once with the garments.

          A rail, not a grid: the products run across a row that scrolls
          sideways, so the section is one band deep at any width and there is
          room for more than fits. One product from each category rather than
          the whole catalogue -- a sampler, with the shop pages for the rest. */}
      {/* `glass` in home.newArrivals, an experiment: "warm", "orange" and
          "blue" are liquid glass on the warm neutrals (near-black, orange,
          cream, taupe), a saturated orange or the brand blues; "frosted"
          (or true) the pale orange frosted glass; "ice" the icy liquid glass
          band; false the plain section */}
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

      {railAt('after-arrivals')}
      </Suspense>

      {/* ---------------------------------------------------------- the film
          Between the products and the way into the catalogue: it is the one
          place on the page where the gear is shown being worn rather than
          photographed, and it earns its weight there more than it would
          further down. Full width at its own 16:9, because the titles in it
          are placed for that frame. */}
      <Suspense fallback={null}>
      <VideoBand block={block(content, 'home.video')} />
      {railAt('after-video')}

      {/* ----------------------------------------------------------- reviews
          Straight after the film. The film is the shop talking about its own
          gear; this is the people who bought it, which is the right thing to
          follow a claim with. Tinted, so it separates the white band above it
          from the white one below rather than extending either. */}
      <ReviewCards block={block(content, 'home.reviews')} catalogue={catalogue} />

      {railAt('after-reviews')}
      </Suspense>

      {/* ---------------------------------------------------- shop by category
          The fast route into the catalogue, after the case for it has been
          made. Studio tiles with the name on the image -- navigation, not a
          product listing, which is why it is a row of four like Shop by job
          rather than a block of large squares. */}
      <Suspense fallback={null}>
      <ShopByCategory
        categories={categories}
        block={block(content, 'home.shopByCategory')}
      />

      {railAt('after-categories')}

      {/* ------------------------------------------------------ cold-shift kit
          After Shop by category: having seen the range by type, a way to see
          it by the temperature someone actually works in. Only the products
          the zones name are sent to the client. */}
      <ColdKit
        block={coldKit}
        products={catalogue.filter(p => coldKitSlugs.has(p.slug))}
      />

      {/* ----------------------------------------------------------- promises
          Shipping and returns, before Shop by job. It used to sit directly
          under New Arrivals; New Arrivals has moved to the top of the page and
          this band stayed where it was rather than following it up there.
          In the logo's blue and black (section--brand); section--green is
          the site-green version, one class away. */}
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

      {railAt('after-promises')}
      </Suspense>

      {/* -------------------------------------------------------- shop by job
          The one section that cuts the catalogue by where someone works rather
          than by what a garment is -- which is the question a buyer actually
          arrives with. Tall reportage frames, so it does not read as a third
          go at the category rows above. */}
      <Suspense fallback={null}>
      <ShopByJob block={block(content, 'home.shopByJob')} />

      {/* The orange strip: the companies Tecbro works with, scrolling, where
          "Rated to -50°F / Free US shipping" used to run. */}
      <PartnerStrip />

      {/* --------------------------------------------------------------- sale
          Same shape as the reviews band above it, which is what was asked
          for: one wide photograph with the offer over it. The bundle section
          that used to sit here moved to the product page, where a
          recommendation can be about the thing you are actually looking at. */}
      <SaleBanner block={block(content, 'home.sale')} />

      {railAt('before-journal')}
      </Suspense>

      {/* ------------------------------------------------------------ journal
          One panel: the copy on the left, the pictures on the right -- two
          articles sharing a wide tile, three more in a row under it. Which
          articles, and their callouts, are content (`home.journal.featured`). */}
      <Suspense fallback={null}>
      <JournalFeature block={block(content, 'home.journal')} articles={articles} />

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
      </Suspense>
    </>
  );
}
