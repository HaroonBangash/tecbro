import Link from '../../../../lib/i18n/Link';
import { notFound } from 'next/navigation';
import { getProduct, getProducts, getContent, getCategories, block } from '../../../../lib/api';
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
  const product = await getProduct(slug);
  if (!product) return { title: (await getT())('Product not found') };
  return {
    title: product.title,
    description: product.tagline || product.description?.[0]?.slice(0, 160),
    openGraph: { images: [imageUrl(product.images[0])] },
  };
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

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.title,
    sku: product.sku,
    description: product.tagline || product.description?.[0] || '',
    image: product.images.map(i => imageUrl(i)),
    brand: { '@type': 'Brand', name: 'Tecbro' },
    offers: {
      '@type': 'AggregateOffer',
      priceCurrency: 'USD',
      lowPrice: product.minPrice,
      highPrice: product.maxPrice,
      offerCount: product.variants.length,
      availability: product.inStock
        ? 'https://schema.org/InStock'
        : 'https://schema.org/OutOfStock',
    },
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />

      <section className="section section--tight pdp-band">
        <div className="wrap">
          <ProductBuy product={product} sizeChart={sizeChart} shipping={shippingRules(block(content, 'shipping'))} />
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
