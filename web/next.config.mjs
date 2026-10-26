/** @type {import('next').NextConfig} */
const API = process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:4000';

const nextConfig = {
  reactStrictMode: true,
  // two lockfiles exist (root workspace + web); pin the root so turbopack stops guessing
  turbopack: { root: import.meta.dirname },
  images: {
    // admin uploads are served by the API; everything seeded lives in /public
    remotePatterns: [
      { protocol: 'http', hostname: '127.0.0.1', port: '4000', pathname: '/uploads/**' },
      { protocol: 'http', hostname: 'localhost', port: '4000', pathname: '/uploads/**' },
    ],
    formats: ['image/avif', 'image/webp'],
    // keep each resized image 30 days; a short cache made the server re-encode
    // the same images over and over, slowing every visit
    minimumCacheTTL: 2592000,
  },
  async rewrites() {
    // so the browser can use same-origin /api/* and avoid CORS entirely
    return [{ source: '/api/:path*', destination: `${API}/api/:path*` },
            { source: '/uploads/:path*', destination: `${API}/uploads/:path*` }];
  },
};

export default nextConfig;
