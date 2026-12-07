import { getContent, block } from '../../../lib/api';
import Icon from '../../../components/Icon';
import ContactForm from '../../../components/ContactForm';
import Reveal from '../../../components/Reveal';
import { getT } from '../../../lib/i18n/server';
import { alternates } from '../../../lib/seo';

export const revalidate = 30;

export async function generateMetadata() {
  const t = await getT();
  return {
    alternates: alternates('/contact', t.lang),
    title: t('Get in touch'),
    description: t('Sizing, stock, bulk orders and returns — talk to people who know the gear.'),
  };
}

export default async function ContactPage() {
  const t = await getT();
  const content = await getContent();
  const head = block(content, 'contact.header');
  const site = block(content, 'site');
  const support = block(content, 'contact.support').items || [];

  const mapQuery = encodeURIComponent(site.address || '41 Essex St, New York, NY 10002');

  return (
    <>
      <section className="section">
        <div className="wrap">
          <div className="section-head"><h1 className="h-section">{head.heading}</h1></div>

          <div className="cart-layout">
            <div>
              <h2 className="contact-heading" style={{ marginBottom: 14 }}>{t('Leave us a message')}</h2>
              <p className="lead" style={{ marginBottom: 26 }}>{head.blurb}</p>
              <ContactForm />
            </div>

            <aside className="summary">
              <h2 className="contact-heading">{t('Contact info')}</h2>
              <div className="stack" style={{ '--gap': '18px', marginTop: 18 }}>
                <div>
                  <p className="pdp__label">{t('Address')}</p>
                  <p className="contact-detail">{site.address}</p>
                </div>
                <div>
                  <p className="pdp__label">{t('Email')}</p>
                  <a className="contact-detail" href={`mailto:${site.email}`}>{site.email}</a>
                </div>
                <div>
                  <p className="pdp__label">{t('Phone')}</p>
                  <a href={site.phoneHref || `tel:${site.phone}`} className="footer-col__phone" style={{ marginBottom: 0 }}>
                    {site.phone}
                  </a>
                </div>
                <div>
                  <p className="pdp__label">{t('Hours')}</p>
                  <p className="contact-detail">{site.hours}</p>
                  <p className="fineprint" style={{ margin: '4px 0 0' }}>{t('Sat, Sun — closed')}</p>
                </div>
              </div>
            </aside>
          </div>
        </div>
      </section>

      <section className="section section--alt">
        <div className="wrap">
          <div className="grid grid--3">
            {support.map((item, i) => (
              <Reveal key={item.title} delay={i * 70} className="promise promise--support" style={{ border: 0, textAlign: 'center' }}>
                <Icon name={item.icon} size={38} stroke={1.4} style={{ margin: '0 auto 18px' }} />
                <h3 className="h-card">{item.title}</h3>
                <p style={{ margin: '8px 0' }}><strong>{item.line}</strong></p>
                <p>{item.body}</p>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      <section className="section section--tight" style={{ paddingTop: 0 }}>
        <div className="wrap">
          <iframe
            title={t('Map showing {address}', { address: site.address })}
            src={`https://maps.google.com/maps?q=${mapQuery}&t=m&z=14&output=embed`}
            width="100%" height="440" loading="lazy" referrerPolicy="no-referrer-when-downgrade"
            style={{ border: 0, borderRadius: 'var(--radius)', display: 'block' }}
          />
        </div>
      </section>
    </>
  );
}
