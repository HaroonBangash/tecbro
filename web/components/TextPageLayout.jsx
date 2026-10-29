import Link from 'next/link';

/** a heading's text as an id for its section: "1. Online store terms" -> "online-store-terms" */
export const anchorFor = text => String(text).toLowerCase().replace(/^\d+\.\s*/, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/**
 * The layout of a page that is mostly reading: the about pages, the
 * policies and the FAQ.
 *
 * The title, with the lead and the date of the last revision straight under
 * it, then two columns: the text, at a comfortable reading width, and beside
 * it a column that stays in view as you scroll -- the page's own sections, to
 * jump to, and the pages it belongs with. The text column starts where the
 * title does, so nothing is left floating in the middle of an empty page.
 *
 * On a phone it is one column: the text, then the related pages; the list of
 * sections is left out there, as it would only push the text down.
 */
export default function TextPageLayout({ title, lead, updated, contents = [], related, aside, children }) {
  return (
    <>
      <section className="textpage-head">
        <div className="wrap">
          <ul className="crumbs crumbs--plain">
            <li><Link href="/">Home page</Link></li>
            <li aria-hidden="true">/</li>
            <li>{title}</li>
          </ul>
          <h1 className="h-hero">{title}</h1>
          {lead && <p className="lead textpage__lead">{lead}</p>}
          {updated && <p className="textpage__updated">Last updated: {updated}</p>}
        </div>
      </section>

      <section className="textpage-body">
        <div className="wrap textpage__grid">
          <div className="textpage">{children}</div>

          <aside className="textpage__aside">
            {contents.length > 1 && (
              <nav className="textpage__box textpage__contents" aria-label="On this page">
                <h2 className="eyebrow">On this page</h2>
                <ol>
                  {contents.map(c => <li key={c.id}><a href={`#${c.id}`}>{c.label}</a></li>)}
                </ol>
              </nav>
            )}
            {related?.links?.length > 1 && (
              <nav className="textpage__box textpage__related" aria-label={related.label}>
                <h2 className="eyebrow">{related.label}</h2>
                <ul>
                  {related.links.map(o => (
                    <li key={o.href}>
                      <Link href={o.href} aria-current={o.current ? 'page' : undefined}>{o.title}</Link>
                    </li>
                  ))}
                </ul>
              </nav>
            )}
            {aside}
          </aside>
        </div>
      </section>
    </>
  );
}
