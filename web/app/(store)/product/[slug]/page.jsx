import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getProduct, getProducts } from '../../../../lib/api';
import { imageUrl } from '../../../../lib/format';
import ProductBuy from '../../../../components/ProductBuy';
import ProductTabs from '../../../../components/ProductTabs';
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
          <ProductBuy product={product} />
        </div>
      </section>

      <section className="section section--tight">
        <div className="wrap">
          <ProductTabs product={product} />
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
