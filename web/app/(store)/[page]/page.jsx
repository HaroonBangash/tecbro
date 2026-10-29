import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getContent, block } from '../../../lib/api';

export const revalidate = 30;

/**
 * The site's text pages: the four about pages and the five policies, each a
 * content block `page.<slug>` (server/src/seed-pages.js), editable under
 * "Pages" in the admin. Only these slugs exist here; any other address is a
 * 404, as before.
 *
 * Each page ends with links to the rest of its family, so a reader on the
 * Shipping Policy can reach the Returns Policy without going back to the
 * footer.
 */
const FAMILIES = {
  about: { label: 'More about Tecbro', pages: ['our-story', 'our-purpose', 'our-promise', 'what-sets-us-apart'] },
  policies: { label: 'Policies', pages: ['shipping-policy', 'returns-policy', 'payment-options', 'privacy-policy', 'terms-conditions'] },
};
const familyOf = slug => Object.values(FAMILIES).find(f => f.pages.includes(slug));

export const dynamicParams = false;
export function generateStaticParams() {
  return Object.values(FAMILIES).flatMap(f => f.pages).map(page => ({ page }));
}

export async function generateMetadata({ params }) {
  const { page } = await params;
  const p = block(await getContent(), `page.${page}`);
  return { title: p.title, description: p.lead };
}

export default async function TextPage({ params }) {
  const { page: slug } = await params;
  const content = await getContent();
  const page = block(content, `page.${slug}`);
  if (!page.title) notFound();

  const family = familyOf(slug);
  const others = family.pages
    .filter(s => s !== slug)
    .map(s => ({ slug: s, title: block(content, `page.${s}`).title }))
    .filter(o => o.title);

  return (
    <>
      <section className="section section--tight" style={{ paddingBottom: 0 }}>
        <div className="wrap">
          <ul className="crumbs crumbs--plain">
            <li><Link href="/">Home page</Link></li>
            <li aria-hidden="true">/</li>
            <li>{page.title}</li>
          </ul>
          <h1 className="h-hero">{page.title}</h1>
        </div>
      </section>

      <section className="section">
        <div className="wrap wrap--narrow textpage">
          {page.lead && <p className="lead textpage__lead">{page.lead}</p>}
          {page.updated && <p className="textpage__updated">Last updated: {page.updated}</p>}

          {(page.sections || []).map((s, i) => (
            <div key={s.heading || i} className="textpage__section">
              {s.heading && <h2 className="h-mid">{s.heading}</h2>}
              {(s.body || []).map((t, k) => <p key={k}>{t}</p>)}
              {!!s.list?.length && <ul>{s.list.map((t, k) => <li key={k}>{t}</li>)}</ul>}
              {(s.after || []).map((t, k) => <p key={k}>{t}</p>)}
            </div>
          ))}

          {others.length > 0 && (
            <nav className="textpage__more" aria-label={family.label}>
              <h2 className="eyebrow">{family.label}</h2>
              <ul>
                {others.map(o => <li key={o.slug}><Link href={`/${o.slug}`}>{o.title}</Link></li>)}
              </ul>
            </nav>
          )}
        </div>
      </section>
    </>
  );
}
