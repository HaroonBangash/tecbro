import Link from '../../../../lib/i18n/Link';
import { notFound } from 'next/navigation';
import { getContent, getCategories, getProducts, getArticles, block, freeFrom } from '../../../../lib/api';
import ShopResults from '../../../../components/ShopResults';
import ShopToolbar from '../../../../components/ShopToolbar';
import { ShopViewProvider } from '../../../../components/ShopView';
import ShopFilters, { ActiveFilters } from '../../../../components/ShopFilters';
import { readFilters, applyFilters, buildGroups, activeChips, activeCount, KEYS } from '../../../../lib/shop-filters';
import SubpageHead from '../../../../components/SubpageHead';
import CategoryGuide, { faqJsonLd } from '../../../../components/CategoryGuide';
import { getT } from '../../../../lib/i18n/server';
import { alternates, og, clip, breadcrumbJsonLd, ldJson } from '../../../../lib/seo';

/* What people type into Google for each category: the page title, and a line
   for the description after the category's own blurb. */
const SEO = {
  coveralls: ['Insulated coveralls & freezer suits', 'Insulated coveralls and freezer suits rated to −50°F, with or without a hood, hi-vis and camo, sizes XS to 5XL or made to measure.'],
  'jackets-parkas': ['Insulated work jackets & parkas', 'Insulated work jackets and parkas for freezers, cold storage and outdoor jobs, sizes XS to 5XL.'],
  'bib-overalls': ['Insulated bib overalls', 'Insulated bib overalls for freezer and winter work, braced and reinforced, sizes XS to 5XL.'],
  gloves: ['Insulated work gloves', 'Insulated work gloves for freezers and cold weather: leather, neoprene and softshell grip.'],
  headwear: ['Balaclavas, neck gaiters & winter headbands', 'Fleece balaclavas, neck gaiters and headbands for freezer and winter work.'],
  accessories: ['Workwear accessories', 'Accessories to finish your cold-weather work kit.'],
};

export const revalidate = 30;

export async function generateStaticParams() {
  const categories = await getCategories();
  return categories.map(c => ({ slug: c.slug }));
}

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const [categories, content] = await Promise.all([getCategories(), getContent()]);
  const cat = categories.find(c => c.slug === slug);
  const t = await getT();
  if (!cat) return { title: t('Category'), robots: { index: false } };
  const [title, line] = SEO[slug] || [cat.name, ''];
  const path = `/category/${slug}`;
  const description = clip([cat.blurb, line && t(line), t('Free US shipping over {amount}, free 30-day returns.', { amount: freeFrom(content) })].filter(Boolean).join(' '));
  return {
    title: t(title), description, alternates: alternates(path, t.lang),
    openGraph: og(path, t.lang, { title: t(title), description }),
  };
}

export default async function CategoryPage({ params, searchParams }) {
  const t = await getT();
  const { slug } = await params;
  const query = await searchParams;
  const sort = query?.sort || '';

  const [content, categories, data, articles] = await Promise.all([
    getContent(), getCategories(), getProducts({ sort: sort || 'new', order: `category:${slug}` }), getArticles(),
  ]);

  const cat = categories.find(c => c.slug === slug);
  if (!cat) notFound();
  const crumbs = breadcrumbJsonLd([[t('Home'), '/'], [t('Shop'), '/shop'], [cat.name, `/category/${slug}`]], t.lang);
  /* the guide under the products: admin › Page copy › Shop */
  const guide = block(content, `shop.category.${slug}`);
  const faq = faqJsonLd(guide);


  /* The same sidebar as the shop. The whole catalogue is loaded with this
     category chosen, so the other groups' counts are for this category and
     the Category group can count, and link to, the others. */
  const filters = { ...readFilters(query || {}), cat: [slug] };
  const catalogue = data.items || [];
  const all = applyFilters(catalogue, filters);
  const jobs = block(content, 'home.shopByJob').items || [];
  const groups = buildGroups(catalogue, filters, { categories, jobs, categoryPage: slug, t });
  const chips = activeChips(filters, groups, t);
  const nActive = activeCount({ ...filters, cat: [] });

  // every product in the category on one page, however many there are
  const total = all.length;
  const items = all;
  const page = 1, pages = 1;
  const carry = {};
  for (const k of KEYS) if (k !== 'cat' && query?.[k]) carry[k] = query[k];
  if (sort) carry.sort = sort;

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(faq ? [crumbs, faq] : crumbs) }} />
      <SubpageHead crumbs={[{ label: t('Shop'), href: '/shop' }, { label: cat.name }]} title={cat.name} />

      <section className="section">
        {/* the toolbar runs across the top of both columns, as in the
            template, so the filters and the first row of products start level */}
        <ShopViewProvider>
          <div className="wrap">
            {items.length > 0 && <ShopToolbar sort={sort} filters={nActive} />}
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
                    <h2 className="h-panel">{t('Nothing matches that')}</h2>
                    <p className="lead" style={{ margin: '14px 0 26px' }}>{t('Try removing a filter, or see the whole category.')}</p>
                    <Link href={`/category/${slug}`} className="btn">{t('View all {name}', { name: cat.name })}</Link>
                  </div>
                ) : (
                  <div className="empty">
                    <h2 className="h-panel">{t('Nothing here yet')}</h2>
                    <p className="lead" style={{ margin: '14px 0 26px' }}>{t('This category is empty at the moment.')}</p>
                    <Link href="/shop" className="btn">{t('View all products')}</Link>
                  </div>
                )}
              </div>
            </div>
          </div>
        </ShopViewProvider>
      </section>

      <CategoryGuide guide={guide} articles={articles} t={t} />
    </>
  );
}
