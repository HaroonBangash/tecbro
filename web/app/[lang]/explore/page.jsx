import Image from 'next/image';
import Link from '../../../lib/i18n/Link';
import { getContent, getCategories, getProducts, getArticles, block } from '../../../lib/api';
import { imageUrl } from '../../../lib/format';
import { Money } from '../../../lib/currency';
import Icon from '../../../components/Icon';
import Reveal from '../../../components/Reveal';
import SubpageHead from '../../../components/SubpageHead';

export const revalidate = 30;

export const metadata = {
  title: 'Explore',
  description:
    'Find your way round Tecbro: shop by category or by where you work, find your size, ' +
    'kit out a crew, and everything about delivery, returns and payment.',
};

/**
 * Explore: the store's map, where the "Explore" menu and banner link land.
 * Not a story page (that is About) -- a guide to buying: what is sold, which
 * suits which work, how to get the size right, buying for a team, and the
 * delivery, returns and payment answers, each a step from here.
 */
export default async function ExplorePage() {
  const [content, categories, data, articles] = await Promise.all([
    getContent(), getCategories(), getProducts(), getArticles(3),
  ]);
  const products = data.items || [];
  const jobs = block(content, 'home.shopByJob').items || [];
  const promises = block(content, 'home.promises').items || [];
  const sale = block(content, 'shop.sale');
  const onSale = products.filter(p => p.salePercent > 0).length;

  const from = slug => {
    const prices = products.filter(p => p.category === slug).map(p => (p.salePercent ? p.saleMinPrice : p.minPrice));
    return prices.length ? Math.min(...prices) : null;
  };
  const forJob = slug => products.filter(p => (p.jobs || []).includes(slug)).length;
  /* the garment on its own, not a model: the homepage tile's cutout where
     there is one, else the first studio shot of a product in the category */
  const tiles = Object.fromEntries((block(content, 'home.shopByCategory').items || []).map(t => [t.slug, t.image]));
  const picture = slug => tiles[slug]
    || products.filter(p => p.category === slug).flatMap(p => p.images || []).find(i => !i.includes('/'));

  const fit = [
    { icon: 'tape', title: 'Size charts', body: 'Chest, waist, sleeve and inseam for every garment, XS to 5XL.', href: '/size-guide', cta: 'See the charts' },
    { icon: 'check', title: 'Find my size', body: 'Height, build and how you like it to fit: three steps to the size to order.', href: '/size-guide', cta: 'Start' },
    { icon: 'compare', title: 'Compare side by side', body: 'Ratings, materials and sizes of up to four products, lined up.', href: '/compare', cta: 'Compare' },
    sale.percent > 0 && onSale > 0
      ? { icon: 'spark', title: `${sale.title || 'Sale'}: ${sale.percent}% off`, body: `${onSale} products reduced, taken off at the basket.`, href: '/shop?sale=1', cta: 'Shop the sale' }
      : { icon: 'star', title: 'Warmest first', body: 'The whole range, sorted by how much cold it is built for.', href: '/shop?sort=warmth', cta: 'Shop' },
  ];

  const help = [
    { icon: 'truck', title: 'Shipping', body: 'Free US shipping, and what to expect when.', href: '/shipping-policy' },
    { icon: 'return', title: 'Returns', body: '30 days to return anything unworn.', href: '/returns-policy' },
    { icon: 'shield', title: 'Payment options', body: 'Cards, PayPal, Apple Pay and Google Pay.', href: '/payment-options' },
    { icon: 'package', title: 'Track an order', body: 'Where your parcel is, from your order number.', href: '/order-tracking' },
    { icon: 'chat', title: 'FAQs', body: 'Fit, care, ratings and orders, answered.', href: '/faq' },
    { icon: 'phone', title: 'Contact us', body: 'Call or email the Tecbro team.', href: '/contact' },
  ];

  return (
    <>
      <SubpageHead crumbs={[{ label: 'Explore' }]} title="Explore"
                   note="Everything you need to find, fit and order the right cold-weather workwear." />

      {/* ------------------------------------------------ shop by category */}
      <section className="section xp">
        <div className="wrap">
          <div className="xp__head">
            <div>
              <p className="eyebrow">The range</p>
              <h2 className="h-mid">Shop by category</h2>
            </div>
            <Link href="/shop" className="link-arrow">All products<Icon name="arrow" size={14} /></Link>
          </div>
          <Reveal className="xp-cats" stagger={60}>
            {categories.filter(c => c.count > 0).map(c => (
              <Link key={c.slug} href={`/category/${c.slug}`} className="xp-cat">
                <span className="xp-cat__img">
                  <Image src={imageUrl(picture(c.slug) || c.image)} alt="" width={320} height={320} sizes="(max-width: 767px) 42vw, 15vw" />
                </span>
                <span className="xp-cat__name">{c.name}</span>
                <span className="xp-cat__meta">
                  {c.count} {c.count === 1 ? 'product' : 'products'}
                  {from(c.slug) != null && <> · from <Money usd={from(c.slug)} /></>}
                </span>
              </Link>
            ))}
          </Reveal>
        </div>
      </section>

      {/* ------------------------------------------------- by where you work */}
      <section className="section section--alt xp" id="by-job">
        <div className="wrap">
          <div className="xp__head">
            <div>
              <p className="eyebrow">Built for the job</p>
              <h2 className="h-mid">Shop by where you work</h2>
            </div>
          </div>
          <Reveal className="xp-grid xp-grid--4" stagger={60}>
            {jobs.map(j => (
              <Link key={j.slug} href={`/shop?job=${j.slug}`} className="xp-card">
                <span className="xp-card__count">{forJob(j.slug)} products</span>
                <h3 className="xp-card__title">{j.name}</h3>
                <p className="xp-card__body">{j.blurb}</p>
                <span className="xp-card__cta">Shop this kit<Icon name="arrow" size={14} /></span>
              </Link>
            ))}
          </Reveal>
        </div>
      </section>

      {/* ------------------------------------------------------- the right fit */}
      <section className="section xp">
        <div className="wrap">
          <div className="xp__head">
            <div>
              <p className="eyebrow">Before you buy</p>
              <h2 className="h-mid">Get the right fit</h2>
            </div>
          </div>
          <Reveal className="xp-grid xp-grid--4" stagger={60}>
            {fit.map(f => (
              <Link key={f.title} href={f.href} className="xp-card xp-card--icon">
                <span className="xp-card__icon"><Icon name={f.icon} size={24} stroke={1.6} /></span>
                <h3 className="xp-card__title">{f.title}</h3>
                <p className="xp-card__body">{f.body}</p>
                <span className="xp-card__cta">{f.cta}<Icon name="arrow" size={14} /></span>
              </Link>
            ))}
          </Reveal>
        </div>
      </section>

      {/* ------------------------------------------------------ for a team */}
      <section className="section xp xp-team-wrap">
        <div className="wrap">
          <div className="xp-team">
            <div className="xp-team__copy">
              <p className="eyebrow">For businesses</p>
              <h2 className="h-mid">Kitting out a crew?</h2>
              <p className="xp-team__lead">
                Ten sets or two hundred: tell us the products and roughly how many, and we come back
                with sizes, lead time and a price. Or start with a ready-made kit.
              </p>
            </div>
            <div className="xp-team__actions">
              <Link href="/bulk-orders" className="xp-team__card">
                <Icon name="package" size={26} stroke={1.5} />
                <span><b>Bulk orders</b>Team pricing and crew sizing, by quote.</span>
                <Icon name="arrow" size={16} />
              </Link>
              <Link href="/bundle/freezer-essentials" className="xp-team__card">
                <Icon name="bag" size={26} stroke={1.5} />
                <span><b>Freezer Essentials kit</b>Parka, bibs, gloves and balaclava together, for less.</span>
                <Icon name="arrow" size={16} />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* --------------------------------------------------- ordering & help */}
      <section className="section xp">
        <div className="wrap">
          <div className="xp__head">
            <div>
              <p className="eyebrow">Ordering &amp; help</p>
              <h2 className="h-mid">Delivery, returns and more</h2>
            </div>
          </div>
          <div className="xp-help">
            {help.map(h => (
              <Link key={h.title} href={h.href} className="xp-help__item">
                <span className="xp-card__icon"><Icon name={h.icon} size={22} stroke={1.6} /></span>
                <span><b>{h.title}</b>{h.body}</span>
                <Icon name="chevron" size={16} />
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------- the journal */}
      {!!articles.length && (
        <section className="section section--alt xp">
          <div className="wrap">
            <div className="xp__head">
              <div>
                <p className="eyebrow">Guides</p>
                <h2 className="h-mid">From the journal</h2>
              </div>
              <Link href="/journal" className="link-arrow">All articles<Icon name="arrow" size={14} /></Link>
            </div>
            <div className="xp-grid xp-grid--3">
              {articles.map(a => (
                <Link key={a.slug} href={`/journal/${a.slug}`} className="xp-card">
                  <span className="xp-card__count">{a.category}</span>
                  <h3 className="xp-card__title">{a.title}</h3>
                  <p className="xp-card__body">{a.excerpt}</p>
                  <span className="xp-card__cta">Read<Icon name="arrow" size={14} /></span>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}

      {!!promises.length && (
        <section className="section">
          <div className="wrap">
            <div className="promises">
              {promises.map(item => (
                <div className="promise" key={item.title}>
                  <Icon name={item.icon} size={38} stroke={1.4} />
                  <h3>{item.title}</h3>
                  <p>{item.body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}
    </>
  );
}
