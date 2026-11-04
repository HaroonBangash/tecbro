import Link from 'next/link';

/**
 * The top of a listing page (Shop, a category, the sale list, Journal,
 * Compare, Wishlist), after cat.com's: a slim promotion banner the width of
 * the screen, then the breadcrumb, then the title with the number of products
 * beside it -- and the page's own content straight after, not under a tall
 * photograph.
 *
 * The banner is drawn in code rather than an image, so it is sharp and
 * readable at every width: two lines on a phone, one across a wider screen,
 * the links lighting up and their underline sweeping under them on hover.
 * `bannerOnly`: just the strip (the sale page, under its jacket showcase).
 */
export default function SubpageHead({ crumbs = [], title, count, note, children, bannerOnly = false }) {
  return (
    <section className={`subhead${bannerOnly ? ' subhead--banner' : ''}`}>
      <div className="subhead__banner">
        <p className="subhead__msg">
          <span className="subhead__line">Safety first. Performance always.</span>
          <span className="subhead__bar" aria-hidden="true" />
          <Link href="/shop" className="subhead__link">Shop all gear</Link>
        </p>
        <span className="subhead__divider" aria-hidden="true" />
        <p className="subhead__msg">
          <span className="subhead__line">Built for work. Ready for more.</span>
          <span className="subhead__bar" aria-hidden="true" />
          <Link href="/explore" className="subhead__link">Explore Tecbro</Link>
        </p>
      </div>

      {!bannerOnly && <div className="wrap subhead__inner">
        <ol className="subhead__crumbs" aria-label="Breadcrumb">
          <li><Link href="/">Home</Link></li>
          {crumbs.map((c, i) => (
            <li key={c.label}>
              {c.href && i < crumbs.length - 1 ? <Link href={c.href}>{c.label}</Link> : <span aria-current="page">{c.label}</span>}
            </li>
          ))}
        </ol>
        <div className="subhead__title">
          <h1 className="h-hero">{title}</h1>
          {count != null && <span className="subhead__count">{count} {count === 1 ? 'Product' : 'Products'}</span>}
        </div>
        {note && <p className="subhead__note">{note}</p>}
        {children}
      </div>}
    </section>
  );
}
