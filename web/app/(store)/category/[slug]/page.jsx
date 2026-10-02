import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getContent, getCategories, getProducts, block } from '../../../../lib/api';
import { imageUrl } from '../../../../lib/format';
import ShopResults from '../../../../components/ShopResults';
import Parallax from '../../../../components/motion/Parallax';

export const revalidate = 30;

export async function generateStaticParams() {
  const categories = await getCategories();
  return categories.map(c => ({ slug: c.slug }));
}

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const categories = await getCategories();
  const cat = categories.find(c => c.slug === slug);
  if (!cat) return { title: 'Category' };
  return { title: cat.name, description: cat.blurb };
}

export default async function CategoryPage({ params, searchParams }) {
  const { slug } = await params;
  const query = await searchParams;
  const sort = query?.sort || '';

  const [content, categories, data] = await Promise.all([
    getContent(), getCategories(), getProducts({ category: slug, sort: sort || 'name' }),
  ]);

  const cat = categories.find(c => c.slug === slug);
  if (!cat) notFound();

  const head = block(content, 'shop.header');
  const items = data.items || [];
  const total = items.length;

  return (
    <>
      <section className="page-head" data-header-theme="dark">
        {/* The banner drifts against the scroll -- the only large image on
              these pages, and the flattest thing about them. */}
        <Parallax className="page-head__bg" speed={0.14}>
          <Image src={imageUrl(head.background || 'art/page-banner.jpg')} alt="" fill priority sizes="100vw" />
        </Parallax>
        <div className="wrap page-head__inner">
          <div className="page-head__top">
            <ul className="crumbs">
              <li><Link href="/">Home page</Link></li>
              <li aria-hidden="true">/</li>
              <li><Link href="/shop">Shop</Link></li>
              <li aria-hidden="true">/</li>
              <li>{cat.name}</li>
            </ul>
            <h1 className="h-hero">{cat.name}</h1>
          </div>
          <div className="page-head__foot">
            {cat.blurb && <p className="lead page-head__blurb">{cat.blurb}</p>}
            <div className="page-head__chips">
              {categories.filter(c => c.count > 0).map(c => (
                <Link key={c.slug} href={`/category/${c.slug}`} className="chip" aria-current={c.slug === slug ? 'true' : undefined}>
                  {c.name}
                </Link>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          {items.length ? (
            <ShopResults
              items={items}
              count={total === 0 ? 'No results' : `Showing 1–${total} of ${total} results`}
              sort={sort}
              show={12}
              page={1}
              pages={1}
              basePath={`/category/${slug}`}
              query={{ ...(sort ? { sort } : {}) }}
            />
          ) : (
            <div className="empty">
              <h2 className="h-panel">Nothing here yet</h2>
              <p className="lead" style={{ margin: '14px 0 26px' }}>This category is empty at the moment.</p>
              <Link href="/shop" className="btn">View all products</Link>
            </div>
          )}
        </div>
      </section>
    </>
  );
}
