/** @type {import('next').NextConfig} */
const API = process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:4000';

const nextConfig = {
  reactStrictMode: true,
  /* proxy.js (English pages served from /en internally) sees and rewrites the
     address as sent. Without this Next renames 127.0.0.1 -- the address the
     site runs on behind nginx -- to localhost inside the proxy, then takes
     every rewrite for another site's address and loops. */
  skipProxyUrlNormalize: true,
  // two lockfiles exist (root workspace + web); pin the root so turbopack stops guessing
  turbopack: { root: import.meta.dirname },
  // the /api rewrite carries uploads: the shop assistant takes three files of
  // up to 5MB in one message, and the admin a camera photo of up to 30MB --
  // both past Next's default 10MB for a proxied request
  experimental: {
    proxyClientMaxBodySize: 32 * 1024 * 1024,
    // and it can take the assistant a while when Gemini is slow: it gives up
    // itself at 35s (server/src/assistant.js), so the proxy must wait longer
    proxyTimeout: 60000,
  },
  images: {
    // admin uploads are served by the API; everything seeded lives in /public
    remotePatterns: [
      { protocol: 'http', hostname: '127.0.0.1', port: '4000', pathname: '/uploads/**' },
      { protocol: 'http', hostname: 'localhost', port: '4000', pathname: '/uploads/**' },
    ],
    formats: ['image/avif', 'image/webp'],
    // 75 is the default everywhere; 90 for the product gallery, its zoom and
    // quick view, where a customer looks closely at stitching, fabric and logos
    qualities: [75, 90],
    // Next's list plus 512: a homepage card or rail garment ~400px across
    // otherwise got the 640 copy (the speed audits' "properly size images")
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 384, 512],
    // keep each resized image 30 days; a short cache made the server re-encode
    // the same images over and over, slowing every visit
    minimumCacheTTL: 2592000,
  },
  async headers() {
    // 360° frames and the film: fetched once, then from the browser's cache for
    // a week (a changed file has a new name or fingerprint; a day's grace while
    // it refreshes)
    const week = [{ key: 'Cache-Control', value: 'public, max-age=604800, stale-while-revalidate=86400' }];
    return [{ source: '/img/360/:path*', headers: week }, { source: '/video/:path*', headers: week }];
  },
  /* Addresses from the old WooCommerce shop (old.tecbro.co's sitemap) that
     Google may still hold and links elsewhere may point to: each goes for
     good (308) to the page that replaced it, so its visitors and ranking
     carry over. Product addresses are the same as before and need none. */
  async redirects() {
    const old = [
      ['/contact-us', '/contact'], ['/faqs', '/faq'], ['/size-chart', '/size-guide'],
      ['/my-account/:rest*', '/account'], ['/my-account', '/account'],
      ['/new-arrivals', '/shop'], ['/sale', '/shop?sale=1'], ['/sale-2', '/shop?sale=1'],
      ['/hello-world', '/journal'], ['/sample-page', '/'], ['/blog', '/journal'], ['/about-us', '/about'],
      ['/product-category/apparel/coveralls', '/category/coveralls'],
      ['/product-category/apparel/jackets', '/category/jackets-parkas'],
      ['/product-category/apparel/bibs-overalls', '/category/bib-overalls'],
      ['/product-category/apparel/chill-bloc', '/shop'],
      ['/product-category/gloves', '/category/gloves'],
      ['/product-category/headwear', '/category/headwear'],
      ['/product-category/accessories/:rest*', '/category/accessories'],
      ['/product-category/sale', '/shop?sale=1'],
      ['/product-category/:rest*', '/shop'],
      ['/product-tag/:rest*', '/shop'],
      ['/shop/page/:n', '/shop'],
    ];
    return old.map(([source, destination]) => ({ source, destination, permanent: true }));
  },
  async rewrites() {
    // so the browser can use same-origin /api/* and avoid CORS entirely
    return [{ source: '/api/:path*', destination: `${API}/api/:path*` },
            // the IndexNow key file at the site's root (server/src/seo.js)
            { source: '/:key([a-f0-9]{32}).txt', destination: `${API}/api/seo/indexnow/:key` },
            { source: '/uploads/:path*', destination: `${API}/uploads/:path*` }];
  },
};

export default nextConfig;
