import Link from '../../../lib/i18n/Link';
import { getContent, block } from '../../../lib/api';
import Icon from '../../../components/Icon';
import Accordion from '../../../components/Accordion';
import Reveal from '../../../components/Reveal';
import TextPageLayout, { anchorFor } from '../../../components/TextPageLayout';
import { getT } from '../../../lib/i18n/server';
import { alternates } from '../../../lib/seo';

const POLICIES = ['shipping-policy', 'returns-policy', 'payment-options', 'privacy-policy', 'terms-conditions'];

export const revalidate = 30;

export async function generateMetadata() {
  const t = await getT();
  return {
    alternates: alternates('/faq', t.lang),
    title: t('FAQ'),
    description:
      t('Sizing, temperature ratings, shipping, returns and care for CHILL-BLOC® insulated workwear.'),
  };
}

export default async function FaqPage() {
  const t = await getT();
  const content = await getContent();
  const head = block(content, 'faq.header');
  const groups = block(content, 'faq.groups').groups || [];
  const support = block(content, 'contact.support').items || [];
  const site = block(content, 'site');

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: groups.flatMap(g => (g.items || []).map(item => ({
      '@type': 'Question',
      name: item.q,
      acceptedAnswer: { '@type': 'Answer', text: item.a },
    }))),
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />

      {/* the same reading layout as the policies: the groups beside a column
          that lists them, links to the policies and gives the way to ask */}
      <TextPageLayout
        title={t('FAQ')}
        lead={head.heading}
        contents={groups.map(g => ({ id: anchorFor(g.title), label: g.title }))}
        related={{ label: t('Policies'), links: POLICIES.map(s => ({ href: `/${s}`, title: block(content, `page.${s}`).title })).filter(o => o.title) }}
        aside={site.email && (
          <div className="textpage__box">
            <h2 className="eyebrow">{t('Still have a question?')}</h2>
            {head.blurb && <p className="textpage__note">{head.blurb}</p>}
            <ul>
              <li><a href={`mailto:${site.email}`}>{site.email}</a></li>
              {site.phone && <li><a href={site.phoneHref || `tel:${site.phone}`}>{site.phone}</a></li>}
            </ul>
          </div>
        )}
      >
        {groups.map((group, i) => (
          <Reveal key={group.title} delay={i * 60} className="textpage__section" id={anchorFor(group.title)}>
            <h2 className="h-mid" style={{ marginBottom: 18 }}>{group.title}</h2>
            <Accordion items={group.items || []} openFirst={i === 0} />
          </Reveal>
        ))}
      </TextPageLayout>

      <section className="section section--alt">
        <div className="wrap">
          <div className="section-head section-head--center">
            <h2 className="h-section">{t('Still stuck?')}</h2>
          </div>
          <div className="grid grid--3">
            {support.map(item => (
              <div key={item.title} className="promise promise--support" style={{ border: 0, textAlign: 'center' }}>
                <Icon name={item.icon} size={38} stroke={1.4} style={{ margin: '0 auto 18px' }} />
                <h3 className="h-mid">{item.title}</h3>
                <p style={{ margin: '8px 0' }}><strong>{item.line}</strong></p>
                <p>{item.body}</p>
              </div>
            ))}
          </div>
          <div style={{ textAlign: 'center', marginTop: 34 }}>
            <Link href="/contact" className="btn">{t('Get in touch')}<Icon name="arrow" size={16} /></Link>
          </div>
        </div>
      </section>
    </>
  );
}
