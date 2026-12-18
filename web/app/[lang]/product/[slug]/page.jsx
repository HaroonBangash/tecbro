import Link from '../../../../lib/i18n/Link';
import { notFound } from 'next/navigation';
import { getProduct, getProducts, getContent, getCategories, getProductReviews, block, freeFrom } from '../../../../lib/api';
import { alternates, og, clip, abs, productJsonLd, breadcrumbJsonLd, ldJson } from '../../../../lib/seo';
import { price } from '../../../../lib/format';
import { imageUrl } from '../../../../lib/format';
import ProductBuy from '../../../../components/ProductBuy';
import ProductTabs from '../../../../components/ProductTabs';
import CompleteTheKit from '../../../../components/CompleteTheKit';
import MakeYourKit from '../../../../components/MakeYourKit';
import { resolveBundles } from '../../../../lib/bundles';
import ProductCard from '../../../../components/ProductCard';
import { productChart } from '../../../../lib/size-advisor';
import { getT } from '../../../../lib/i18n/server';
import { shippingRules } from '../../../../lib/shipping';

export const revalidate = 30;

export async function generateStaticParams() {
  const data = await getProducts({});
  return (data.items || []).map(p => ({ slug: p.slug }));
}

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const [product, t, content] = await Promise.all([getProduct(slug), getT(), getContent()]);
  if (!product) return { title: t('Product not found'), robots: { index: false } };
  const path = `/product/${product.slug}`;
  /* what people search for: the name, and the temperature it is rated to */
  const title = product.rating ? t('{name}, rated to {rating}', { name: product.title, rating: product.rating }) : product.title;
  const now = product.salePercent ? product.saleMinPrice : product.minPrice;
  const from = product.minPrice !== product.maxPrice ? t('from {price}', { price: price(now) }) : price(now);
  // "rated to −50°F, attached insulated hood" -- capitals kept for names like CHILL-BLOC
  const facts = (product.features || []).slice(0, 3).map(f => (/^[A-Z][a-z]/.test(f) ? f[0].toLowerCase() + f.slice(1) : f)).join(', ');
  const description = clip([
    facts ? `${product.title}: ${facts}.` : product.tagline || product.description?.[0],
    product.salePercent ? t('Now {price}, {percent}% off.', { price: from, percent: product.salePercent }) : t('{price}.', { price: from }),
    sizeSpan(product.sizes) ? t('Sizes {sizes}.', { sizes: sizeSpan(product.sizes) }) : t('One size.'),
    t('Free US shipping over {amount}, free 30-day returns.', { amount: freeFrom(content) }),
  ].filter(Boolean).join(' '));
  const image = abs(imageUrl(product.images[0]));
  return {
    title,
    description,
    alternates: alternates(path, t.lang),
    openGraph: og(path, t.lang, { type: 'website', title: product.title, description, images: [{ url: image, alt: product.title }] }),
    twitter: { card: 'summary_large_image', title: product.title, description, images: [image] },
  };
}

/** "XS–5XL", or nothing for a one-size product */
function sizeSpan(sizes = []) {
  if (!sizes.length || (sizes.length === 1 && /^os$/i.test(sizes[0]))) return '';
  return sizes.length === 1 ? sizes[0] : `${sizes[0]}–${sizes[sizes.length - 1]}`;
}

export default async function ProductPage({ params }) {
  const { slug } = await params;
  const product = await getProduct(slug);
  if (!product) notFound();
  const t = await getT();

  /* Which kit this product belongs to, and what else is in it. The bundles
     are the same content block the homepage section used; the offer simply
     lives where the product is now. A product in no bundle gets no kit. */
  const [content, all, cats] = await Promise.all([getContent(), getProducts({}), getCategories()]);
  const bundles = resolveBundles(block(content, 'home.bundles'), all.items || []);
  const owning = bundles.find(b => b.products.some(p => p.slug === product.slug));
  const kit = owning
    ? { bundle: owning, suggestions: owning.products.filter(p => p.slug !== product.slug) }
    : null;
  const sizeChart = productChart(block(content, 'size.guide'), product.category);

  /* Make your own kit: every category in the shop's order, each with the
     products that can be bought now -- only what the picker needs, so the
     page does not carry the whole catalogue's descriptions */
  const lean = p => ({
    id: p.id, slug: p.slug, title: p.title, image: p.images?.[0] || '', category: p.category,
    sizes: p.sizes, colors: p.colors, minPrice: p.minPrice, salePercent: p.salePercent,
    variants: p.variants.map(v => ({ id: v.id, size: v.size, color: v.color, price: v.price, inStock: v.inStock })),
  });
  const kitCategories = (cats || [])
    .map(c => ({ slug: c.slug, name: c.name,
                 products: (all.items || []).filter(p => p.category === c.slug && p.inStock && p.slug !== product.slug).map(lean) }))
    .filter(c => c.slug === product.category || c.products.length);
  const canKit = product.inStock && kitCategories.some(c => c.slug === product.category)
    && kitCategories.some(c => c.slug !== product.category);

  const reviews = await getProductReviews(product.slug);

  /* The chips over the name on a phone (Dec 2026, after the Gap Factory
     page): only what the shop's own data says. "New arrival" = in the
     homepage's New Arrivals list (admin › Product order); otherwise "Best
     seller" = ticked Featured in admin › Products; then the product's own
     label (admin "Badge", e.g. High visibility) and its stated rating. */
  const newIn = block(content, 'home.newArrivals').products || [];
  const tags = [
    newIn.includes(product.slug) ? t('New arrival') : product.featured ? t('Best seller') : null,
    product.badge || null,
    product.rating ? t('Rated to {rating}', { rating: product.rating }) : null,
  ].filter(Boolean).slice(0, 3);
  const jsonLd = [
    productJsonLd(product, { lang: t.lang, shipping: block(content, 'shipping'), sale: block(content, 'shop.sale'), reviews }),
    breadcrumbJsonLd([
      [t('Home'), '/'],
      [t('Shop'), '/shop'],
      ...(product.category ? [[product.categoryName || product.category, `/category/${product.category}`]] : []),
      [product.title, `/product/${product.slug}`],
    ], t.lang),
  ];

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(jsonLd) }} />

      <section className="section section--tight pdp-band">
        <div className="wrap">
          <ProductBuy product={product} sizeChart={sizeChart} shipping={shippingRules(block(content, 'shipping'))}
                      tags={tags} reviews={{ count: reviews.count || 0, average: reviews.average || 0 }} />
        </div>
      </section>

      {/* The bundle offer moved here from the homepage: a recommendation can
          be about the thing you are actually looking at, rather than four
          offers you have to read before one of them applies. The discount is
          the same one -- the server derives it from the basket, so it does not
          matter how the set was assembled. */}
      {kit && (
        <section className="section section--tight">
          <div className="wrap">
            <CompleteTheKit product={product} bundle={kit.bundle} suggestions={kit.suggestions} />
          </div>
        </section>
      )}

      {canKit && (
        <section className="section section--tight">
          <div className="wrap">
            <MakeYourKit product={lean(product)} categories={kitCategories} />
          </div>
        </section>
      )}

      <section className="section section--tight">
        <div className="wrap">
          <ProductTabs product={product} sizeChart={sizeChart} shipping={shippingRules(block(content, 'shipping'))} />
        </div>
      </section>

      {!!product.related?.length && (
        <section className="section section--tight related">
          <div className="wrap">
            {/* A grid at the foot of the page, two across on a phone and
                four on a computer: the same four products the row had (the
                new arrivals first, then the rest of the category). */}
            <div className="section-head related__head">
              <h2 className="h-panel">{t('You might also like')}</h2>
              <Link href={`/category/${product.category}`} className="btn btn--ghost btn--sm">{t('View all')}</Link>
            </div>
            <div className="shop-grid related__grid">
              {product.related.map(p => (
                <ProductCard key={p.id} product={p} sizes="(max-width: 767px) 46vw, 22vw" />
              ))}
            </div>
          </div>
        </section>
      )}
    </>
  );
}
