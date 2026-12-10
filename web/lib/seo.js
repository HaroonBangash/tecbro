/**
 * Search engines (Dec 2026): one place for the site's address, each page's
 * canonical URL and its English / Spanish twins, and the structured data
 * (schema.org JSON-LD) Google reads for products, the shop and breadcrumbs.
 *
 * The same pairs go out as a Link header from proxy.js; robots.txt and the
 * sitemap are app/robots.js and app/sitemap.js; the Merchant Center feed is
 * app/feeds/google-products.xml.
 *
 * Prices here are what a shopper pays today: the sale price while a product is
 * in the sale (server/src/db.js saleDefinition), so Google never shows a price
 * the basket does not. No star ratings are given unless real, approved reviews
 * exist.
 */
import { imageUrl } from './format';

export const SITE = (process.env.SITE_URL || 'http://127.0.0.1:3000').replace(/\/$/, '');

/** an absolute URL for a path or an image */
export const abs = p => (!p ? SITE : /^https?:/.test(p) ? p : `${SITE}${p.startsWith('/') ? '' : '/'}${p}`);

/** the page's address in a language: / -> https://tecbro.co/ or https://tecbro.co/es */
export function pageUrl(path = '/', lang = 'en') {
  const p = path === '/' ? '' : path;
  if (lang === 'es') return `${SITE}/es${p}`;
  return `${SITE}${p || '/'}`;
}

/** Next metadata: the canonical address and the language twins */
export function alternates(path, lang) {
  return {
    canonical: pageUrl(path, lang),
    languages: { en: pageUrl(path, 'en'), es: pageUrl(path, 'es'), 'x-default': pageUrl(path, 'en') },
  };
}

/** the open graph address and language, to go with alternates */
export const og = (path, lang, extra = {}) => ({
  url: pageUrl(path, lang), locale: lang === 'es' ? 'es_US' : 'en_US', siteName: 'Tecbro', ...extra,
});

export const NOINDEX = { index: false, follow: true };

/** a description cut at a word, under Google's ~160 characters */
export function clip(text, max = 158) {
  const s = String(text || '').replace(/\s+/g, ' ').trim();
  if (s.length <= max) return s;
  const cut = s.slice(0, max - 1);
  return `${cut.slice(0, cut.lastIndexOf(' ')).replace(/[,;:.\-–—\s]+$/, '')}…`;
}

/* ------------------------------------------------------------ JSON-LD */

const round = n => Math.round(Number(n) * 100) / 100;
const money = n => round(n).toFixed(2);

/** a year from now: how long a price with no end date stands */
const yearOn = () => new Date(Date.now() + 365 * 864e5).toISOString().slice(0, 10);

/** delivery as the shop charges it: free from the threshold, else the flat rate (continental US) */
function shippingDetails(priceNow, shipping) {
  const standard = Number(shipping?.standard ?? 10);
  const free = Number(shipping?.freeThreshold ?? 50);
  return {
    '@type': 'OfferShippingDetails',
    shippingRate: { '@type': 'MonetaryAmount', value: priceNow >= free ? 0 : standard, currency: 'USD' },
    shippingDestination: { '@type': 'DefinedRegion', addressCountry: 'US' },
    deliveryTime: {
      '@type': 'ShippingDeliveryTime',
      handlingTime: { '@type': 'QuantitativeValue', minValue: 0, maxValue: 2, unitCode: 'DAY' },
      transitTime: { '@type': 'QuantitativeValue', minValue: 3, maxValue: 5, unitCode: 'DAY' },
    },
  };
}

/** free returns by mail within 30 days (the returns policy page) */
export const RETURN_POLICY = {
  '@type': 'MerchantReturnPolicy',
  applicableCountry: 'US',
  returnPolicyCategory: 'https://schema.org/MerchantReturnFiniteReturnWindow',
  merchantReturnDays: 30,
  returnMethod: 'https://schema.org/ReturnByMail',
  returnFees: 'https://schema.org/FreeReturn',
};

/**
 * A product as Google reads it: a ProductGroup with one Product per size and
 * colour, each with its own offer at today's price.
 */
export function productJsonLd(product, { lang = 'en', shipping, sale, reviews, categoryName } = {}) {
  const url = pageUrl(`/product/${product.slug}`, lang);
  const images = (product.images || []).slice(0, 10).map(i => abs(imageUrl(i)));
  const percent = Number(product.salePercent) || 0;
  const validUntil = (sale?.endsAt && String(sale.endsAt).slice(0, 10)) || yearOn();
  const description = [product.tagline, ...(product.description || [])].filter(Boolean).join(' ');
  const variants = (product.variants || []).map(v => {
    const list = Number(v.price);
    const now = percent ? (Math.floor(round(list * (100 - percent) / 100)) || round(list * (100 - percent) / 100)) : list;   // whole dollars, as charged
    const offer = {
      '@type': 'Offer',
      url,
      priceCurrency: 'USD',
      price: money(now),
      priceValidUntil: validUntil,
      availability: v.inStock ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
      itemCondition: 'https://schema.org/NewCondition',
      seller: { '@type': 'Organization', name: 'Tecbro' },
      shippingDetails: shippingDetails(now, shipping),
      hasMerchantReturnPolicy: RETURN_POLICY,
    };
    if (percent) {
      offer.priceSpecification = [
        { '@type': 'UnitPriceSpecification', price: money(now), priceCurrency: 'USD' },
        { '@type': 'UnitPriceSpecification', priceType: 'https://schema.org/StrikethroughPrice', price: money(list), priceCurrency: 'USD' },
      ];
    }
    return {
      '@type': 'Product',
      sku: v.sku,
      name: [product.title, v.color, v.size].filter(Boolean).join(' – '),
      image: images[0],
      size: v.size,
      color: v.color,
      offers: offer,
    };
  });

  const group = {
    '@context': 'https://schema.org',
    '@type': 'ProductGroup',
    '@id': `${url}#product`,
    name: product.title,
    url,
    description: clip(description, 5000),
    image: images,
    brand: { '@type': 'Brand', name: 'Tecbro' },
    productGroupID: product.sku,
    category: categoryName || product.categoryName || undefined,
    audience: { '@type': 'PeopleAudience', suggestedGender: 'unisex', suggestedMinAge: 18 },
    variesBy: [
      ...(new Set(variants.map(v => v.size)).size > 1 ? ['https://schema.org/size'] : []),
      ...(new Set(variants.map(v => v.color)).size > 1 ? ['https://schema.org/color'] : []),
    ],
    hasVariant: variants,
  };
  if (product.specs?.length) {
    group.additionalProperty = (product.specs || []).filter(s => Array.isArray(s) && s[0] && s[1])
      .map(([name, value]) => ({ '@type': 'PropertyValue', name, value: String(value) }));
  }
  /* stars only from real reviews, approved in the admin */
  if (reviews?.count > 0 && reviews.average > 0) {
    group.aggregateRating = { '@type': 'AggregateRating', ratingValue: round(reviews.average), reviewCount: reviews.count, bestRating: 5, worstRating: 1 };
    group.review = (reviews.items || []).slice(0, 5).map(r => ({
      '@type': 'Review',
      author: { '@type': 'Person', name: r.name },
      datePublished: String(r.created_at || r.createdAt || '').slice(0, 10) || undefined,
      reviewBody: r.body,
      reviewRating: { '@type': 'Rating', ratingValue: r.rating, bestRating: 5, worstRating: 1 },
    }));
  }
  return group;
}

/** Home > ... > this page */
export function breadcrumbJsonLd(trail, lang = 'en') {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: trail.map(([name, path], i) => ({
      '@type': 'ListItem', position: i + 1, name, item: pageUrl(path, lang),
    })),
  };
}

/** the business and the website, for the home page */
export function organizationJsonLd(site = {}, lang = 'en') {
  const sameAs = (site.social || []).map(s => s.href).filter(h => /^https?:\/\//.test(h || ''));
  const [street, city, rest] = String(site.address || '').split(',').map(s => s.trim());
  const [region, postcode] = String(rest || '').split(/\s+/);
  return [
    {
      '@context': 'https://schema.org',
      '@type': 'OnlineStore',
      '@id': `${SITE}/#organization`,
      name: site.name || 'Tecbro',
      alternateName: 'Tecbro Safety Supplies & Tactical Gear',
      description: site.tagline || 'Safety Supplies & Tactical Gear',
      url: `${SITE}/`,
      logo: { '@type': 'ImageObject', url: abs('/img/brand/tecbro-email-avatar.png'), width: 1024, height: 1024 },
      image: abs('/img/brand/tecbro-logo-email.png'),
      email: site.email || undefined,
      telephone: site.phone || undefined,
      address: street ? {
        '@type': 'PostalAddress', streetAddress: street, addressLocality: city, addressRegion: region, postalCode: postcode, addressCountry: 'US',
      } : undefined,
      contactPoint: site.email ? [{
        '@type': 'ContactPoint', contactType: 'customer service', email: site.email, telephone: site.phone || undefined,
        areaServed: 'US', availableLanguage: ['English', 'Spanish'],
      }] : undefined,
      sameAs: sameAs.length ? sameAs : undefined,
      hasMerchantReturnPolicy: RETURN_POLICY,
    },
    {
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      '@id': `${SITE}/#website`,
      name: 'Tecbro',
      url: `${SITE}/`,
      inLanguage: lang === 'es' ? 'es-US' : 'en-US',
      publisher: { '@id': `${SITE}/#organization` },
      potentialAction: {
        '@type': 'SearchAction',
        target: { '@type': 'EntryPoint', urlTemplate: `${pageUrl('/shop', lang)}?q={search_term_string}` },
        'query-input': 'required name=search_term_string',
      },
    },
  ];
}

/** <script type="application/ld+json"> content, safe inside HTML */
export const ldJson = data => JSON.stringify(data).replace(/</g, '\\u003c');
