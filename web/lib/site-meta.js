/** What every page's <head> shares, the shop's and the admin's. */
export const baseMetadata = {
  metadataBase: new URL(process.env.SITE_URL || 'http://127.0.0.1:3000'),
  /* The mark, not the wordmark. The tab icon was the whole lockup -- mark,
     "tecbro" and the tagline -- drawn into 16px, where it is a smudge. The SVG
     is what a modern tab takes; the PNGs are for anything that will not, and
     the 180 is for an iOS home screen. */
  icons: {
    icon: [
      { url: '/img/brand/tecbro-mark.svg', type: 'image/svg+xml' },
      { url: '/img/brand/tecbro-mark-32.png', sizes: '32x32', type: 'image/png' },
      { url: '/img/brand/tecbro-mark-48.png', sizes: '48x48', type: 'image/png' },
    ],
    apple: [{ url: '/img/brand/tecbro-mark-180.png', sizes: '180x180' }],
  },
};
