import Link from '../lib/i18n/Link';
import Icon from './Icon';
import { getT } from '../lib/i18n/server';

/** Shared by the global 404 and the storefront's own not-found boundary. */
export default async function NotFoundBody() {
  const t = await getT();
  return (
    <section className="section">
      <div className="wrap empty">
        <p className="eyebrow">404</p>
        <h1 className="h-section">{t('That page is out in the cold')}</h1>
        <p className="lead" style={{ margin: '18px auto 30px', maxWidth: '48ch' }}>
          {t('The link is broken or the page has moved. The whole range is still where you left it.')}
        </p>
        <div className="row" style={{ justifyContent: 'center' }}>
          <Link href="/" className="btn btn--ghost">{t('Back home')}</Link>
          <Link href="/shop" className="btn">{t('Shop the range')}<Icon name="arrow" size={16} /></Link>
        </div>
      </div>
    </section>
  );
}
