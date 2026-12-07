import { getProducts, getCategories, getArticles, getContent, block } from '../lib/api';
import { resolveBundles } from '../lib/bundles';
import { pageUrl, abs } from '../lib/seo';
import { imageUrl } from '../lib/format';

/**
 * sitemap.xml: every page a shopper might search for, in English and in
 * Spanish, each listing its twin -- products (with their photos), categories,
 * bundles, the Journal, and the information pages. Rebuilt at most every 10
 * minutes, so a product added in the admin is listed soon after.
 * Baskets, checkout, accounts and orders are left out (they are noindex).
 */
export const revalidate = 600;

const PAGES = [
  ['/', 1.0, 'daily'], ['/shop', 0.9, 'daily'], ['/size-guide', 0.6, 'monthly'], ['/bulk-orders', 0.6, 'monthly'],
  ['/about', 0.5, 'monthly'], ['/contact', 0.5, 'yearly'], ['/faq', 0.6, 'monthly'], ['/journal', 0.6, 'weekly'],
  ['/explore', 0.4, 'monthly'],
  ['/our-story', 0.4, 'yearly'], ['/our-purpose', 0.3, 'yearly'], ['/our-promise', 0.3, 'yearly'], ['/what-sets-us-apart', 0.4, 'yearly'],
  ['/shipping-policy', 0.4, 'yearly'], ['/returns-policy', 0.4, 'yearly'], ['/payment-options', 0.3, 'yearly'],
  ['/privacy-policy', 0.2, 'yearly'], ['/terms-conditions', 0.2, 'yearly'],
];

export default async function sitemap() {
  const [products, categories, articles, content] = await Promise.all([
    getProducts({}), getCategories(), getArticles(), getContent(),
  ]);
  const items = products.items || [];
  const bundles = resolveBundles(block(content, 'home.bundles'), items);

  const entries = [
    ...PAGES.map(([path, priority, changeFrequency]) => ({ path, priority, changeFrequency })),
    ...(categories || []).map(c => ({ path: `/category/${c.slug}`, priority: 0.8, changeFrequency: 'weekly' })),
    ...items.map(p => ({
      path: `/product/${p.slug}`, priority: 0.9, changeFrequency: 'weekly',
      lastModified: p.updatedAt ? `${p.updatedAt.replace(' ', 'T')}Z` : undefined,
      images: (p.images || []).slice(0, 8).map(i => abs(imageUrl(i))),
    })),
    ...bundles.map(b => ({ path: `/bundle/${b.id}`, priority: 0.6, changeFrequency: 'weekly' })),
    ...(articles || []).map(a => ({
      path: `/journal/${a.slug}`, priority: 0.6, changeFrequency: 'monthly',
      lastModified: a.publishedAt || undefined, images: a.image ? [abs(imageUrl(a.image))] : undefined,
    })),
  ];

  // one entry per language, each naming both
  return entries.flatMap(({ path, ...rest }) => ['en', 'es'].map(lang => ({
    url: pageUrl(path, lang),
    ...rest,
    alternates: { languages: { en: pageUrl(path, 'en'), es: pageUrl(path, 'es'), 'x-default': pageUrl(path, 'en') } },
  })));
}
