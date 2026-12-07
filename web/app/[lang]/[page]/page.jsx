import { notFound } from 'next/navigation';
import { getContent, block } from '../../../lib/api';
import TextPageLayout, { anchorFor } from '../../../components/TextPageLayout';
import { getT } from '../../../lib/i18n/server';
import { alternates } from '../../../lib/seo';

export const revalidate = 30;

/**
 * The site's text pages: the four about pages and the five policies, each a
 * content block `page.<slug>` (server/src/seed-pages.js), editable under
 * "Pages & policies" in the admin. Only these slugs exist here; any other
 * address is a 404, as before.
 *
 * Laid out by TextPageLayout: the title with the lead under it, then the
 * sections beside a column that lists them and links to the rest of the
 * page's family, so a reader on the Shipping Policy can reach the Returns
 * Policy without going back to the footer.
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
  const [p, t] = [block(await getContent(), `page.${page}`), await getT()];
  return { title: p.title, description: p.lead, alternates: alternates(`/${page}`, t.lang) };
}

export default async function TextPage({ params }) {
  const { page: slug } = await params;
  const t = await getT();
  const content = await getContent();
  const page = block(content, `page.${slug}`);
  if (!page.title) notFound();

  const family = familyOf(slug);
  const related = family.pages.map(s => ({ href: `/${s}`, title: block(content, `page.${s}`).title, current: s === slug }))
    .filter(o => o.title);
  const sections = page.sections || [];

  return (
    <TextPageLayout
      title={page.title}
      lead={page.lead}
      updated={page.updated}
      contents={sections.filter(s => s.heading).map(s => ({ id: anchorFor(s.heading), label: s.heading }))}
      related={{ label: t(family.label), links: related }}
    >
      {sections.map((s, i) => (
        <section key={s.heading || i} className="textpage__section" id={s.heading ? anchorFor(s.heading) : undefined}>
          {s.heading && <h2 className="h-mid">{s.heading}</h2>}
          {(s.body || []).map((t, k) => <p key={k}>{t}</p>)}
          {!!s.list?.length && <ul>{s.list.map((t, k) => <li key={k}>{t}</li>)}</ul>}
          {(s.after || []).map((t, k) => <p key={k}>{t}</p>)}
        </section>
      ))}
    </TextPageLayout>
  );
}
