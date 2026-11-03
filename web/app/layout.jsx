import '../styles/globals.css';
import { cooper, dmSans } from '../lib/fonts';

/**
 * Root layout: the document shell and the fonts, nothing else.
 *
 * The storefront chrome (header, footer, cart) lives in app/(store)/layout.jsx
 * and the admin has its own in app/admin/layout.jsx, so the admin panel does
 * not load the shop header or the cart provider.
 */
export const metadata = {
  metadataBase: new URL(process.env.SITE_URL || 'http://127.0.0.1:3000'),
  title: {
    default: 'Tecbro — Safety Supplies & Tactical Gear',
    template: '%s | Tecbro',
  },
  description:
    'CHILL-BLOC® insulated coveralls, parkas, bib overalls, gloves and headwear for freezers, ' +
    'job sites and long days outside. Free US shipping, 60-day free returns.',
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
  openGraph: { type: 'website', siteName: 'Tecbro', images: ['/img/art/hero-home.jpg'] },
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={`${cooper.variable} ${dmSans.variable}`}>
      <body>{children}</body>
    </html>
  );
}
