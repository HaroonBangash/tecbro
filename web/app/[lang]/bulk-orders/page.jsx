import { getContent, getProducts, block } from '../../../lib/api';
import Icon from '../../../components/Icon';
import Reveal from '../../../components/Reveal';
import BulkOrderForm from '../../../components/BulkOrderForm';
import { getT } from '../../../lib/i18n/server';
import { alternates } from '../../../lib/seo';

export const revalidate = 30;

export async function generateMetadata() {
  const t = await getT();
  return {
    alternates: alternates('/bulk-orders', t.lang),
    title: t('Bulk and team orders'),
    description:
      t('Kitting out a crew? Tell us what you need and how many, and we will come back with sizes, lead time and volume pricing.'),
  };
}

/**
 * Bulk orders.
 *
 * An enquiry rather than a checkout. Twenty coveralls for a crew is a
 * conversation -- sizes, lead time, a purchase order, sometimes embroidery --
 * and putting that through a card form would quote a price nobody has agreed.
 *
 * The three steps are what actually happens, written plainly, because the
 * common reason an enquiry form goes unanswered is that nobody knows what
 * sending it starts.
 */
export default async function BulkOrdersPage() {
  const t = await getT();
  const [content, catalogue] = await Promise.all([getContent(), getProducts({})]);
  const site = block(content, 'site');
  const products = (catalogue.items || []).map(p => ({ slug: p.slug, title: p.title }));

  const steps = [
    {
      icon: 'email',
      title: t('Tell us what you need'),
      body: t('The products and roughly how many. Sizes can wait if you do not have them yet.'),
    },
    {
      icon: 'package',
      title: t('We come back with a quote'),
      body: t('Volume pricing, what is in stock, and a lead time for anything that is not. Usually the same business day.'),
    },
    {
      icon: 'truck',
      title: t('One delivery, one invoice'),
      body: t('Purchase orders welcome. We can split sizes across sites if your crew is in more than one place.'),
    },
  ];

  return (
    /* The "ember" theme: one dark band for the whole page, an orange glow
       coming in at the top right and the bottom left, after the dark slides
       of the reference deck. */
    <div className="bulk-ember">
      <section className="section">
        <div className="wrap">
          <Reveal className="section-head">
            <p className="eyebrow">{t('bulk & team orders')}</p>
            <h1 className="h-section">{t('Kitting out a crew?')}</h1>
            <p className="lead">
              {t('Ten sets or two hundred — tell us what you are kitting out and we will come back with sizes, lead time and a price for the volume.')}
            </p>
          </Reveal>

          <Reveal className="bulk__steps" stagger={70}>
            {steps.map((s, i) => (
              <div className="bulk__step" key={s.title}>
                <span className="bulk__num" aria-hidden="true">{String(i + 1).padStart(2, '0')}</span>
                <Icon name={s.icon} size={26} />
                <h2 className="h-card">{s.title}</h2>
                <p>{s.body}</p>
              </div>
            ))}
          </Reveal>
        </div>
      </section>

      <section className="section bulk-ember__form">
        <div className="wrap">
          <div className="cart-layout">
            <div>
              <h2 className="contact-heading" style={{ marginBottom: 14 }}>{t('Send us the details')}</h2>
              <p className="lead" style={{ marginBottom: 26 }}>
                {t('Nothing is ordered by sending this. It starts a conversation, and you will get a quote back before anything is agreed.')}
              </p>
              <BulkOrderForm products={products} />
            </div>

            <aside className="summary bulk-ember__talk">
              <h2 className="h-card">{t('Rather talk it through?')}</h2>
              <p style={{ marginTop: 10 }}>
                {t('Crew sizing is quicker on the phone, and we can check stock while you are on it.')}
              </p>

              {site.phone && (
                <p style={{ marginTop: 18 }}>
                  <a className="link-arrow" href={site.phoneHref || `tel:${site.phone}`}>
                    <Icon name="phone" size={16} />{site.phone}
                  </a>
                </p>
              )}
              {site.email && (
                <p style={{ marginTop: 10 }}>
                  <a className="link-arrow" href={`mailto:${site.email}`}>
                    <Icon name="email" size={16} />{site.email}
                  </a>
                </p>
              )}
              {site.hours && <p className="fineprint" style={{ marginTop: 16 }}>{site.hours}</p>}
            </aside>
          </div>
        </div>
      </section>
    </div>
  );
}
