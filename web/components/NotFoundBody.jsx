import Link from '../lib/i18n/Link';
import Icon from './Icon';

/** Shared by the global 404 and the storefront's own not-found boundary. */
export default function NotFoundBody() {
  return (
    <section className="section">
      <div className="wrap empty">
        <p className="eyebrow">404</p>
        <h1 className="h-section">That page is out in the cold</h1>
        <p className="lead" style={{ margin: '18px auto 30px', maxWidth: '48ch' }}>
          The link is broken or the page has moved. The whole range is still where you left it.
        </p>
        <div className="row" style={{ justifyContent: 'center' }}>
          <Link href="/" className="btn btn--ghost">Back home</Link>
          <Link href="/shop" className="btn">Shop the range<Icon name="arrow" size={16} /></Link>
        </div>
      </div>
    </section>
  );
}
