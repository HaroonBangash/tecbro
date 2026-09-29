import '../styles/globals.css';
import { display } from '../lib/fonts';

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
  icons: { icon: '/img/brand/tecbro-logo.png' },
  openGraph: { type: 'website', siteName: 'Tecbro', images: ['/img/art/hero-home.jpg'] },
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={display.variable}>
      <body>{children}</body>
    </html>
  );
}
