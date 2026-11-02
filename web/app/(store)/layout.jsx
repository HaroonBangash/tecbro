import '../../styles/components.css';
import { getContent, getChatStatus, block } from '../../lib/api';
import { CartProvider } from '../../lib/cart';
import { ShortlistProvider } from '../../lib/shortlist';
import { CurrencyProvider } from '../../lib/currency';
import { AccountProvider } from '../../lib/account';
import Header from '../../components/Header';
import Footer from '../../components/Footer';
import Toasts from '../../components/Toasts';
import CompareBar from '../../components/CompareBar';
import CartDrawer from '../../components/CartDrawer';
import SalePopup from '../../components/SalePopup';
import Chatbot from '../../components/Chatbot';
import SmoothScroll from '../../components/motion/SmoothScroll';

/** The storefront chrome. Everything under (store) gets the header, footer,
 *  basket, wishlist and compare tray, the currency prices are shown in, and
 *  who is signed in, and the shop assistant. */
export default async function StoreLayout({ children }) {
  const [content, chat] = await Promise.all([getContent(), getChatStatus()]);

  return (
    <CurrencyProvider>
    <AccountProvider>
    <CartProvider>
      <ShortlistProvider>
        {/* Wheel-only smooth scroll; off for touch and reduced motion. It also
            publishes scroll depth for the header and drives ScrollTrigger. */}
        <SmoothScroll />
        <a className="skip-link" href="#main">Skip to content</a>
        <Header
          announcements={content.announcements || []}
          nav={content.nav || []}
          site={block(content, 'site')}
        />
        <main id="main">{children}</main>
        <Footer
          newsletter={block(content, 'footer.newsletter')}
          columns={block(content, 'footer.columns').columns || []}
          legal={block(content, 'footer.legal')}
          site={block(content, 'site')}
        />
        <CompareBar />
        <CartDrawer />
        <Toasts />
        {/* the sale offer, once per visitor; nothing while no sale runs */}
        <SalePopup block={block(content, 'home.salePopup')} sale={block(content, 'shop.sale')} />
        {/* the shop assistant, in the corner; absent while it is off */}
        {chat?.enabled && <Chatbot settings={chat} />}
      </ShortlistProvider>
    </CartProvider>
    </AccountProvider>
    </CurrencyProvider>
  );
}
