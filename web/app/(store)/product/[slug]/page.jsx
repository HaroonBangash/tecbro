import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getProduct, getProducts, getContent, block } from '../../../../lib/api';
import { imageUrl } from '../../../../lib/format';
import ProductBuy from '../../../../components/ProductBuy';
import ProductTabs from '../../../../components/ProductTabs';
import CompleteTheKit from '../../../../components/CompleteTheKit';
import { resolveBundles } from '../../../../lib/bundles';
import ProductCard from '../../../../components/ProductCard';
import Carousel from '../../../../components/Carousel';

export const revalidate = 30;

export async function generateStaticParams() {
  const data = await getProducts({});
  return (data.items || []).map(p => ({ slug: p.slug }));
}

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const product = await getProduct(slug);
  if (!product) return { title: 'Product not found' };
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

  /* Which kit this product belongs to, and what else is in it. The bundles
     are the same content block the homepage section used; the offer simply
     lives where the product is now. A product in no bundle gets no kit. */
  const [content, all] = await Promise.all([getContent(), getProducts({})]);
  const bundles = resolveBundles(block(content, 'home.bundles'), all.items || []);
  const owning = bundles.find(b => b.products.some(p => p.slug === product.slug));
  const kit = owning
    ? { bundle: owning, suggestions: owning.products.filter(p => p.slug !== product.slug) }
    : null;
  const sizeChart = block(content, 'product.sizeChart');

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

      <div className="wrap" style={{ paddingTop: 26 }}>
        <ul className="crumbs crumbs--plain">
          <li><Link href="/">Home</Link></li>
          <li aria-hidden="true">/</li>
          {product.category && (
            <>
              <li><Link href={`/category/${product.category}`}>{product.categoryName}</Link></li>
              <li aria-hidden="true">/</li>
            </>
          )}
          <li>{product.name}</li>
        </ul>
      </div>

      <section className="section section--tight" style={{ paddingTop: 20 }}>
        <div className="wrap">
          <ProductBuy product={product} sizeChart={sizeChart} />
        </div>
      </section>

      {/* The bundle offer moved here from the homepage: a recommendation can
          be about the thing you are actually looking at, rather than four
          offers you have to read before one of them applies. The discount is
          the same one -- the server derives it from the basket, so it does not
          matter how the set was assembled. */}
      {kit && (
        <section className="section section--tight" style={{ paddingTop: 0 }}>
          <div className="wrap">
            <CompleteTheKit product={product} bundle={kit.bundle} suggestions={kit.suggestions} />
          </div>
        </section>
      )}

      <section className="section section--tight">
        <div className="wrap">
          <ProductTabs product={product} sizeChart={sizeChart} />
        </div>
      </section>

      {!!product.related?.length && (
        <section className="section section--tight">
          <div className="wrap">
            <div className="section-head">
              <h2 className="h-panel">More from {product.categoryName}</h2>
              <Link href={`/category/${product.category}`} className="btn btn--ghost btn--sm">View all</Link>
            </div>
            <Carousel label={`More from ${product.categoryName}`}>
              {product.related.map(p => <ProductCard key={p.id} product={p} />)}
            </Carousel>
          </div>
        </section>
      )}
    </>
  );
}
