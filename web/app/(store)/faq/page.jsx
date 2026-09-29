import Link from 'next/link';
import { getContent, block } from '../../../lib/api';
import Icon from '../../../components/Icon';
import Accordion from '../../../components/Accordion';
import Reveal from '../../../components/Reveal';

export const revalidate = 30;

export const metadata = {
  title: 'FAQ',
  description:
    'Sizing, temperature ratings, shipping, returns and care for CHILL-BLOC® insulated workwear.',
};

export default async function FaqPage() {
  const content = await getContent();
  const head = block(content, 'faq.header');
  const groups = block(content, 'faq.groups').groups || [];
  const support = block(content, 'contact.support').items || [];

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

      <section className="section section--tight" style={{ paddingBottom: 0 }}>
        <div className="wrap">
          <ul className="crumbs crumbs--plain">
            <li><Link href="/">Home page</Link></li>
            <li aria-hidden="true">/</li>
            <li>FAQ</li>
          </ul>
          <h1 className="h-hero">FAQ</h1>
        </div>
      </section>

      <section className="section">
        <div className="wrap wrap--narrow">
          <h2 className="h-mid">{head.heading}</h2>
          {head.blurb && <p className="lead" style={{ marginTop: 18 }}>{head.blurb}</p>}

          {groups.map((group, i) => (
            <Reveal key={group.title} delay={i * 60} style={{ marginTop: 56 }}>
              <h2 className="h-mid" style={{ marginBottom: 18 }}>{group.title}</h2>
              <Accordion items={group.items || []} openFirst={i === 0} />
            </Reveal>
          ))}
        </div>
      </section>

      <section className="section section--alt">
        <div className="wrap">
          <div className="section-head section-head--center">
            <h2 className="h-section">Still stuck?</h2>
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
            <Link href="/contact" className="btn">Get in touch<Icon name="arrow" size={16} /></Link>
          </div>
        </div>
      </section>
    </>
  );
}
