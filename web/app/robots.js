import { SITE } from '../lib/seo';

/**
 * robots.txt: everything the public can see is open to search engines; the
 * admin, the API and people's own pages are not crawled. (Private pages also
 * say noindex themselves -- proxy.js -- for any link that reaches them.)
 */
export default function robots() {
  return {
    rules: [{
      userAgent: '*',
      allow: '/',
      disallow: ['/admin', '/api/', '/checkout', '/es/checkout', '/account', '/es/account', '/order/', '/es/order/', '/*?*sort=', '/*?*q='],
    }],
    sitemap: `${SITE}/sitemap.xml`,
  };
}
