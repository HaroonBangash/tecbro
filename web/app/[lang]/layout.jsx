import '../../styles/globals.css';
import '../../styles/components.css';
import '../../styles/dark-auto.css';   // the dark theme (generated: scripts/build-dark-css.mjs)
import '../../styles/dark.css';
import { notFound } from 'next/navigation';
import { parkinsans } from '../../lib/fonts';
import { baseMetadata } from '../../lib/site-meta';
import { LANGS, isLang } from '../../lib/i18n/config';
import { dictFor } from '../../lib/i18n/dict';
import { LangProvider } from '../../lib/i18n/client';
import { getT } from '../../lib/i18n/server';
import { Suspense } from 'react';
import { getContent, getChatStatus, getAnalyticsTag, getSeoVerification, block, freeFrom } from '../../lib/api';
import { CartProvider } from '../../lib/cart';
import { ShortlistProvider } from '../../lib/shortlist';
import { CurrencyProvider } from '../../lib/currency';
import { AccountProvider } from '../../lib/account';
import { THEME_SCRIPT } from '../../lib/theme';
import { REVEAL_SCRIPT } from '../../lib/reveal-script';
import Header from '../../components/Header';
import Footer from '../../components/Footer';
import Toasts from '../../components/Toasts';
import CompareBar from '../../components/CompareBar';
import CartDrawer from '../../components/CartDrawer';
import SalePopup from '../../components/SalePopup';
import Chatbot from '../../components/Chatbot';
import SignupOffer from '../../components/SignupOffer';
import QuietOnCare from '../../components/QuietOnCare';
import SmoothScroll from '../../components/motion/SmoothScroll';
import Analytics from '../../components/Analytics';
import ClickMap from '../../components/ClickMap';

/* English and Spanish, each built ahead; any other first segment is not a
   language and gets the not-found page (below) -- proxy.js sends English
   pages here as /en/... */
export function generateStaticParams() {
  return LANGS.map(lang => ({ lang }));
}

export async function generateMetadata() {
  const [t, codes, content] = await Promise.all([getT(), getSeoVerification(), getContent()]);
  return {
    ...baseMetadata,
    /* Search Console and Bing Webmaster Tools ownership (admin › SEO) */
    verification: {
      ...(codes?.google ? { google: codes.google } : {}),
      ...(codes?.bing ? { other: { 'msvalidate.01': codes.bing } } : {}),
    },
    title: {
      default: t('Tecbro — Safety Supplies & Tactical Gear'),
      template: '%s | Tecbro',
    },
    description: t('CHILL-BLOC® insulated coveralls, parkas, bib overalls, gloves and headwear for freezers, job sites and long days outside. Free shipping over {amount}, 30-day free returns.', { amount: freeFrom(content) }),
    openGraph: { type: 'website', siteName: 'Tecbro', images: ['/img/art/hero-home.jpg'], locale: t.lang === 'es' ? 'es_US' : 'en_US' },
  };
}

/** The document and the storefront chrome, in the page's language. Everything under (store) gets the header, footer,
 *  basket, wishlist and compare tray, the currency prices are shown in, and
 *  who is signed in, the shop assistant, and Google Analytics. */
export default async function StoreLayout({ children, params }) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  const t = await getT();
  const [content, chat, tag] = await Promise.all([getContent(), getChatStatus(), getAnalyticsTag()]);
  /* dark mode offered to customers unless the admin has switched it off
     (Page content › Dark mode for customers): off, the menu has no switch and
     a visitor who chose dark before sees the light site */
  const darkMode = block(content, 'theme').customerDarkMode !== false;

  return (
    /* suppressHydrationWarning: THEME_SCRIPT may have set data-theme="dark"
       on <html> before React arrives (ThemeToggle.jsx) */
    <html lang={lang} className={parkinsans.variable} suppressHydrationWarning>
    <head>
      {darkMode && <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />}
      {/* sections fade in as soon as they are in view, not once the page's
          JavaScript has arrived (lib/reveal-script.js) */}
      <script dangerouslySetInnerHTML={{ __html: REVEAL_SCRIPT }} />
    </head>
    <body>
    <LangProvider lang={lang} dict={dictFor(lang)}>
    <CurrencyProvider>
    <AccountProvider>
    <CartProvider>
      <ShortlistProvider>
        {/* Wheel-only smooth scroll; off for touch and reduced motion. It also
            publishes scroll depth for the header and drives ScrollTrigger. */}
        <SmoothScroll />
        <a className="skip-link" href="#main">{t('Skip to content')}</a>
        <Header
          announcements={content.announcements || []}
          nav={content.nav || []}
          site={block(content, 'site')}
          darkMode={darkMode}
        />
        <main id="main">{children}</main>
        {/* Suspense: in the page as it arrives, but started up by React as
            pieces of their own rather than with the page in one long task
            (speed -- see the homepage's groups) */}
        <Suspense fallback={null}>
        <Footer
          newsletter={block(content, 'footer.newsletter')}
          columns={block(content, 'footer.columns').columns || []}
          legal={block(content, 'footer.legal')}
          site={block(content, 'site')}
        />
        </Suspense>
        <Suspense fallback={null}>
        <CompareBar />
        <CartDrawer />
        <Toasts />
        {/* none of these three on a care page (QuietOnCare.jsx) */}
        <QuietOnCare>
        {/* the sale offer, once per visitor; nothing while no sale runs */}
        <SalePopup block={block(content, 'home.salePopup')} sale={block(content, 'shop.sale')} />
        {/* the shop assistant, in the corner; absent while it is off */}
        {chat?.enabled && <Chatbot settings={chat} />}
        {/* the sign-up offer's gift button, over the chat's; absent with no offer on */}
        <SignupOffer />
        </QuietOnCare>
        </Suspense>
        {/* Google Analytics and Microsoft Clarity, each while its ID is set in the admin (Suspense: it reads the URL's query) */}
        <Suspense fallback={null}><Analytics measurementId={tag?.measurementId} clarityId={tag?.clarityId} /></Suspense>
        {/* clicks for the admin's own heatmap (Analytics page) */}
        <ClickMap />
      </ShortlistProvider>
    </CartProvider>
    </AccountProvider>
    </CurrencyProvider>
    </LangProvider>
    </body>
    </html>
  );
}
