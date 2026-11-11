'use client';

import Link from '../lib/i18n/Link';
import { useT } from '../lib/i18n/client';

/**
 * The top of a listing page (Shop, a category, the sale list, Journal,
 * Compare, Wishlist), after cat.com's: a slim promotion banner the width of
 * the screen, then the breadcrumb, then the title -- and the page's own
 * content straight after, not under a tall photograph.
 *
 * The banner is drawn in code rather than an image, so it is sharp and
 * readable at every width: two lines on a phone, one across a wider screen,
 * the links lighting up and their underline sweeping under them on hover.
 * `bannerOnly`: just the strip (the sale page, under its jacket showcase).
 *
 * The strip stays under the header as the page scrolls: it is a sibling of
 * the page's sections rather than inside the first one, so it sticks for the
 * whole page, not only while its own section is in view.
 */
export default function SubpageHead({ crumbs = [], title, note, children, bannerOnly = false }) {
  const t = useT();
  return (
    <>
      <div className="subhead__banner">
        <p className="subhead__msg">
          <span className="subhead__line">{t('Safety first. Performance always.')}</span>
          <span className="subhead__bar" aria-hidden="true" />
          <Link href="/shop" className="subhead__link">{t('Shop all gear')}</Link>
        </p>
        <span className="subhead__divider" aria-hidden="true" />
        <p className="subhead__msg">
          <span className="subhead__line">{t('Built for work. Ready for more.')}</span>
          <span className="subhead__bar" aria-hidden="true" />
          <Link href="/explore" className="subhead__link">{t('Explore Tecbro')}</Link>
        </p>
      </div>

      {!bannerOnly && <section className="subhead"><div className="wrap subhead__inner">
        <ol className="subhead__crumbs" aria-label={t('Breadcrumb')}>
          <li><Link href="/">{t('Home')}</Link></li>
          {crumbs.map((c, i) => (
            <li key={c.label}>
              {c.href && i < crumbs.length - 1 ? <Link href={c.href}>{c.label}</Link> : <span aria-current="page">{c.label}</span>}
            </li>
          ))}
        </ol>
        <div className="subhead__title">
          <h1 className="h-hero">{title}</h1>
        </div>
        {note && <p className="subhead__note">{note}</p>}
        {children}
      </div></section>}
    </>
  );
}
