import Image from 'next/image';
import Link from 'next/link';

/**
 * The top of a listing page (Shop, a category, the sale list, Journal,
 * Compare, Wishlist), after cat.com's: a slim promotion banner the width of
 * the screen, then the breadcrumb, then the title with the number of products
 * beside it -- and the page's own content straight after, not under a tall
 * photograph.
 *
 * The banner is the artwork in public/img/art/subpage-banner.webp, its two
 * calls to action laid over it as links. Its words are drawn small; below
 * 900px they would be too small to read, so a phone gets the same banner in
 * live text instead.
 */
export default function SubpageHead({ crumbs = [], title, count, note, children }) {
  return (
    <section className="subhead">
      <div className="subhead__banner">
        <Image src="/img/art/subpage-banner.webp" width={2172} height={145} priority sizes="100vw"
               alt="Safety first. Performance always. Built for work. Ready for more." className="subhead__art" />
        <Link href="/shop" className="subhead__spot subhead__spot--l" aria-label="Shop all gear" />
        <Link href="/about" className="subhead__spot subhead__spot--r" aria-label="Explore Tecbro" />
        <p className="subhead__strip">
          <span>Safety first. Performance always. <Link href="/shop">Shop all gear</Link></span>
          <span>Built for work. Ready for more. <Link href="/about">Explore Tecbro</Link></span>
        </p>
      </div>

      <div className="wrap subhead__inner">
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
      </div>
    </section>
  );
}
