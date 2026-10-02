import Image from 'next/image';
import Link from 'next/link';
import { getContent, getCategories, getProducts, block } from '../../../lib/api';
import { imageUrl } from '../../../lib/format';
import ShopResults from '../../../components/ShopResults';
import Parallax from '../../../components/motion/Parallax';

export const revalidate = 30;

export const metadata = {
  title: 'Shop',
  description:
    'Insulated coveralls, parkas, bib overalls, gloves and headwear for freezers, job sites ' +
    'and long days outside. Sizes XS to 5XL, free US shipping.',
};

export default async function ShopPage({ searchParams }) {
  const params = await searchParams;
  const sort = params?.sort || '';
  const job = params?.job || '';

  const [content, categories, data] = await Promise.all([
    getContent(), getCategories(), getProducts({ sort: sort || 'name', job }),
  ]);
  const head = block(content, 'shop.header');

  // the template paginates the archive at 12 per page
  const PER_PAGE = [12, 24, 48].includes(Number(params?.show)) ? Number(params.show) : 12;
  const all = data.items || [];
  const total = all.length;
  const perPage = PER_PAGE;
  const pages = Math.max(1, Math.ceil(total / perPage));
  const page = Math.min(pages, Math.max(1, Number(params?.page) || 1));
  const items = all.slice((page - 1) * perPage, page * perPage);
  const first = total === 0 ? 0 : (page - 1) * perPage + 1;
  const last = Math.min(page * perPage, total);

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
              <li>Shop</li>
            </ul>
            <h1 className="h-hero">{head.heading || 'Shop'}</h1>
          </div>
          <div className="page-head__foot">
            {head.blurb && <p className="lead page-head__blurb">{head.blurb}</p>}
            <div className="page-head__chips">
              {categories.filter(c => c.count > 0).map(cat => (
                <Link key={cat.slug} href={`/category/${cat.slug}`} className="chip">{cat.name}</Link>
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
              count={total === 0 ? 'No results' : `Showing ${first}–${last} of ${total} results`}
              sort={sort}
              show={perPage}
              page={page}
              pages={pages}
              basePath="/shop"
              query={{ ...(job ? { job } : {}), ...(sort ? { sort } : {}), ...(perPage !== 12 ? { show: perPage } : {}) }}
            />
          ) : (
            <div className="empty">
              <h2 className="h-panel">Nothing matches that</h2>
              <p className="lead" style={{ margin: '14px 0 26px' }}>Try a different filter, or browse the whole range.</p>
              <Link href="/shop" className="btn">View all products</Link>
            </div>
          )}
        </div>
      </section>
    </>
  );
}
