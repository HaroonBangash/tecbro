import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getContent, getCategories, getProducts, block } from '../../../../lib/api';
import { imageUrl } from '../../../../lib/format';
import ShopResults from '../../../../components/ShopResults';
import ShopToolbar from '../../../../components/ShopToolbar';
import { ShopViewProvider } from '../../../../components/ShopView';
import ShopFilters, { ActiveFilters } from '../../../../components/ShopFilters';
import { readFilters, applyFilters, buildGroups, activeChips, activeCount, KEYS } from '../../../../lib/shop-filters';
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
    getContent(), getCategories(), getProducts({ sort: sort || 'name' }),
  ]);

  const cat = categories.find(c => c.slug === slug);
  if (!cat) notFound();

  const head = block(content, 'shop.header');
  const glow = head.style === 'glow';

  /* The same sidebar as the shop. The whole catalogue is loaded with this
     category chosen, so the other groups' counts are for this category and
     the Category group can count, and link to, the others. */
  const filters = { ...readFilters(query || {}), cat: [slug] };
  const catalogue = data.items || [];
  const all = applyFilters(catalogue, filters);
  const jobs = block(content, 'home.shopByJob').items || [];
  const groups = buildGroups(catalogue, filters, { categories, jobs, categoryPage: slug });
  const chips = activeChips(filters, groups);
  const nActive = activeCount({ ...filters, cat: [] });

  const PER_PAGE = [12, 24, 48].includes(Number(query?.show)) ? Number(query.show) : 12;
  const total = all.length;
  const pages = Math.max(1, Math.ceil(total / PER_PAGE));
  const page = Math.min(pages, Math.max(1, Number(query?.page) || 1));
  const items = all.slice((page - 1) * PER_PAGE, page * PER_PAGE);
  const first = total === 0 ? 0 : (page - 1) * PER_PAGE + 1;
  const last = Math.min(page * PER_PAGE, total);
  const carry = {};
  for (const k of KEYS) if (k !== 'cat' && query?.[k]) carry[k] = query[k];
  if (sort) carry.sort = sort;
  if (PER_PAGE !== 12) carry.show = PER_PAGE;

  return (
    <>
      <section className={`page-head${glow ? ' page-head--glow' : ''}`} data-header-theme="dark">
        {/* The banner drifts against the scroll -- the only large image on
              these pages, and the flattest thing about them. */}
        {/* `style: "glow"` in the content: a dark band with an orange glow in
            place of the photograph (no image is loaded) */}
        {glow ? <div className="page-head__glow" aria-hidden="true" /> : (
          <Parallax className="page-head__bg" speed={0.14}>
            <Image src={imageUrl(head.background || 'art/page-banner.jpg')} alt="" fill priority sizes="100vw" />
          </Parallax>
        )}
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
        {/* the toolbar runs across the top of both columns, as in the
            template, so the filters and the first row of products start level */}
        <ShopViewProvider>
          <div className="wrap">
            {items.length > 0 && <ShopToolbar count={`Showing ${first}–${last} of ${total} results`} sort={sort} show={PER_PAGE} />}
            <div className="shop-layout">
              <ShopFilters groups={groups} activeCount={nActive} total={total} />

              <div className="shop-main">
                <ActiveFilters chips={chips} />
                {items.length ? (
                  <ShopResults
                    items={items}
                    page={page}
                    pages={pages}
                    basePath={`/category/${slug}`}
                    query={carry}
                  />
                ) : nActive > 0 ? (
                  <div className="empty">
                    <h2 className="h-panel">Nothing matches that</h2>
                    <p className="lead" style={{ margin: '14px 0 26px' }}>Try removing a filter, or see the whole category.</p>
                    <Link href={`/category/${slug}`} className="btn">View all {cat.name}</Link>
                  </div>
                ) : (
                  <div className="empty">
                    <h2 className="h-panel">Nothing here yet</h2>
                    <p className="lead" style={{ margin: '14px 0 26px' }}>This category is empty at the moment.</p>
                    <Link href="/shop" className="btn">View all products</Link>
                  </div>
                )}
              </div>
            </div>
          </div>
        </ShopViewProvider>
      </section>
    </>
  );
}
