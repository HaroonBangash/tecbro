import Link from 'next/link';
import { getContent, getCategories, getProducts, block } from '../../../lib/api';
import SaleShowcase from '../../../components/SaleShowcase';
import ShopResults from '../../../components/ShopResults';
import ShopToolbar from '../../../components/ShopToolbar';
import { ShopViewProvider } from '../../../components/ShopView';
import ShopFilters, { ActiveFilters } from '../../../components/ShopFilters';
import { readFilters, applyFilters, buildGroups, activeChips, activeCount, KEYS } from '../../../lib/shop-filters';
import SubpageHead from '../../../components/SubpageHead';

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
  const filters = readFilters(params || {});
  const saleOnly = filters.sale;
  // the header search's words (/shop?q=...), matched by the API
  const query = String(params?.q || '').trim().slice(0, 80);

  const [content, categories, data] = await Promise.all([
    getContent(), getCategories(), getProducts({ sort: sort || 'name', search: query || undefined }),
  ]);
  const head = block(content, 'shop.header');
  /* `pageStyle` (TRIAL, the shop page only): the whole page dark --
     'glow' in the reference poster's theme, 'ember' in the bulk orders
     page's -- not just the banner. Never on the sale page, which stays white. */
  const pageGlow = !saleOnly && (head.pageStyle === 'glow' || head.pageStyle === 'ember');
  const pageEmber = head.pageStyle === 'ember';
  const sale = block(content, 'shop.sale');

  // the template paginates the archive at 12 per page
  const PER_PAGE = [12, 24, 48].includes(Number(params?.show)) ? Number(params.show) : 12;
  /* The sale listing. `salePercent` is attached by the API from the same
     content the basket prices against, so a product is in this list exactly
     when it is actually reduced at the till -- there is no second list here
     that could drift from it. */
  /* The filters (sidebar) narrow the whole catalogue here, on the server;
     the sale listing is the "On sale" filter. Counts in the sidebar are
     worked out from the same data. */
  const catalogue = data.items || [];
  const all = applyFilters(catalogue, filters);
  const jobs = block(content, 'home.shopByJob').items || [];
  const groups = buildGroups(catalogue, filters, { categories, jobs });
  const chips = activeChips(filters, groups);
  const nActive = activeCount(filters);
  /* what the pagination links carry forward: every filter, the sort and
     the page size */
  const carry = {};
  for (const k of KEYS) if (params?.[k]) carry[k] = params[k];
  if (sort) carry.sort = sort;
  if (query) carry.q = query;
  if (PER_PAGE !== 12) carry.show = PER_PAGE;
  const total = all.length;
  const perPage = PER_PAGE;
  const pages = Math.max(1, Math.ceil(total / perPage));
  const page = Math.min(pages, Math.max(1, Number(params?.page) || 1));
  const items = all.slice((page - 1) * perPage, page * perPage);
  const first = total === 0 ? 0 : (page - 1) * perPage + 1;
  const last = Math.min(page * perPage, total);
  /* the sale page proper gets the full screen of jackets; once it is filtered,
     searched or paged, the list is the point and the usual banner returns */
  const banner = block(content, 'shop.saleBanner');
  const showcase = saleOnly && nActive === 1 && page === 1 && !query && sale.percent > 0 && (banner.slides || []).length > 2;

  return (
    <div className={pageGlow ? `shop-glow${pageEmber ? ' shop-ember' : ''}` : undefined}>
      {showcase ? (
        <>
          <SaleShowcase block={banner} sale={sale} social={(block(content, 'site').social || []).filter(s => s.href)} />
          <SubpageHead bannerOnly />
        </>
      ) : (
      <SubpageHead
        crumbs={[{ label: saleOnly ? (sale.title || 'Sale') : (head.heading || 'Shop') }]}
        title={saleOnly ? (sale.title || 'Sale') : (head.heading || 'Shop')}
        count={total}
        note={saleOnly && sale.percent > 0 ? `${sale.percent}% off every product here, taken off at the basket.` : null}
      >
        <div className="page-head__chips">
          {categories.filter(c => c.count > 0).map(cat => (
            <Link key={cat.slug} href={`/category/${cat.slug}`} className="chip">{cat.name}</Link>
          ))}
        </div>
      </SubpageHead>
      )}

      <section className="section" id="sale-products">
        {/* the toolbar runs across the top of both columns, as in the
            template, so the filters and the first row of products start level */}
        <ShopViewProvider>
          <div className="wrap">
            {query && (
              <p className="shop-query">
                Results for <b>&ldquo;{query}&rdquo;</b>
                <Link href="/shop" className="shop-query__clear">Clear search</Link>
              </p>
            )}
            {items.length > 0 && <ShopToolbar count={total === 0 ? 'No results' : `Showing ${first}–${last} of ${total} results`} sort={sort} show={perPage} filters={nActive} />}
            <div className="shop-layout">
              <ShopFilters groups={groups} activeCount={nActive} total={total} />

              <div className="shop-main">
                <ActiveFilters chips={chips} />
                {items.length ? (
                  <ShopResults
                    items={items}
                    page={page}
                    pages={pages}
                    basePath="/shop"
                    query={carry}
                  />
                ) : (
                  <div className="empty">
                    <h2 className="h-panel">Nothing matches that</h2>
                    <p className="lead" style={{ margin: '14px 0 26px' }}>
                      {query ? 'Try other words, or browse the whole range.' : 'Try removing a filter, or browse the whole range.'}
                    </p>
                    <Link href="/shop" className="btn">View all products</Link>
                  </div>
                )}
              </div>
            </div>
          </div>
        </ShopViewProvider>
      </section>
    </div>
  );
}
