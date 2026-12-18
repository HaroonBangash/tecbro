import { notFound } from 'next/navigation';
import Link from '../../../../lib/i18n/Link';
import { getProduct, getContent, getArticle, block } from '../../../../lib/api';
import { imageUrl } from '../../../../lib/format';
import { getT } from '../../../../lib/i18n/server';
import SizeCharts from '../../../../components/SizeCharts';

export const revalidate = 60;

/**
 * A product's care page (Dec 2026): what the QR code on its hang tag or care
 * label opens (Admin › Care QR codes, server/src/care-qr.js).
 *
 * Product information only -- how to wash it, what it is made of, its sizes,
 * where to get help -- and nothing to buy: no price, no basket, no offer. That
 * is what lets the code go on garments sold on Amazon, whose rules forbid
 * steering its buyers to another shop. The sale pop-up, the sign-up gift and
 * the chat are kept off this page (components/QuietOnCare.jsx), and it is kept
 * out of search results (proxy.js), the product page being the one to find.
 */
const ARTICLE = 'washing-insulated-workwear-without-wrecking-it';

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const [product, t] = await Promise.all([getProduct(slug), getT()]);
  if (!product) return { title: t('Product not found'), robots: { index: false } };
  return {
    title: t('Care & fit: {name}', { name: product.title }),
    description: t('How to wash and look after your {name}, what it is made of, and its size chart.', { name: product.title }),
    robots: { index: false, follow: true },
  };
}

/* the care symbols, drawn the way they appear on labels */
const ICONS = {
  label: <><path d="M6 4h12v16l-6-3-6 3z" /><path d="M9 9h6M9 12h4" /></>,
  zip: <><path d="M12 3v18" /><path d="M9 6h3M12 9h3M9 12h3M12 15h3" /><rect x="9.5" y="16" width="5" height="5" rx="1" /></>,
  wash: <><path d="M3 7l2 12h14l2-12" /><path d="M3 7c2 2 4 2 6 0s4-2 6 0 4 2 6 0" /></>,
  bleach: <><path d="M12 4 3 19h18z" /><path d="M5 20 19 4" /></>,
  dryer: <><rect x="4" y="4" width="16" height="16" rx="1" /><circle cx="12" cy="12" r="5" /><path d="M5 5l14 14M19 5 5 19" /></>,
  hang: <><path d="M12 7a2 2 0 1 0-2-2" /><path d="M12 7v1L3 15h18l-9-7" /></>,
  iron: <><path d="M4 17h16l-2-8H9c-3 0-5 3-5 8z" /><path d="M9 9V7h8" /></>,
};

export default async function CarePage({ params }) {
  const { slug } = await params;
  const [product, content, article, t] = await Promise.all([getProduct(slug), getContent(), getArticle(ARTICLE), getT()]);
  if (!product) notFound();

  const guide = block(content, 'size.guide');
  const chartFirst = { gloves: 'gloves', headwear: 'headwear' }[product.category] || 'men';
  const insulated = /lining|insulat|fill|thermal|padd/i.test(JSON.stringify([product.specs, product.features]));

  const steps = [
    ['label', t('Check the sewn-in label first'), t('It has the exact instructions for this garment: care can differ from one material to another.')],
    ['zip', t('Close it up'), t('Close every zip, fasten every flap and the hook-and-loop tabs, and empty the pockets.')],
    ['wash', t('Wash inside out, gently'), t('Use a mild detergent on a gentle cycle. Inside out protects the outer fabric, the reflective tape and any print or embroidery.')],
    ['bleach', t('No bleach, no fabric softener'), t('Both wear out the fabric and its finish, and softener clogs insulation so it keeps you less warm.')],
    ['dryer', t('Skip the tumble dryer'), t('Heat can shrink the garment and damage the reflective tape.')],
    ['hang', t('Hang it to dry'), insulated
      ? t('Let it dry completely before you store it: insulation put away damp loses its warmth and can smell.')
      : t('Let it dry completely before you store it.')],
    ['iron', t('Iron inside out, low heat'), t('Only if you need to, and never over the reflective tape or a print.')],
  ];

  return (
    <div className="care">
      <section className="care-hero">
        <div className="wrap care-hero__grid">
          <div className="care-hero__photo">
            <img src={imageUrl(product.images[0])} alt={product.title} width="640" height="800" />
          </div>
          <div className="care-hero__text">
            <p className="eyebrow">{t('Care & fit')}</p>
            <h1 className="h-hero care-hero__title">{product.title}</h1>
            <p className="care-hero__lead">
              {t('Thank you for choosing Tecbro. Here is how to keep this garment warm, bright and working, season after season.')}
            </p>
            <nav className="care-jump" aria-label={t('On this page')}>
              <a href="#wash">{t('Washing')}</a>
              <a href="#made">{t('Materials')}</a>
              {guide[chartFirst]?.rows?.length ? <a href="#size">{t('Size chart')}</a> : null}
              <a href="#help">{t('Help')}</a>
            </nav>
          </div>
        </div>
      </section>

      <section className="care-sec" id="wash">
        <div className="wrap">
          <h2 className="care-sec__title">{t('How to wash it')}</h2>
          <ol className="care-steps">
            {steps.map(([icon, title, body], i) => (
              <li key={icon} className="care-step">
                <svg className="care-step__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{ICONS[icon]}</svg>
                <div>
                  <h3 className="care-step__title"><span className="care-step__n">{i + 1}</span>{title}</h3>
                  <p className="care-step__body">{body}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="care-sec care-sec--tint" id="made">
        <div className="wrap care-made">
          <div>
            <h2 className="care-sec__title">{t('What it is made of')}</h2>
            {product.specs?.length ? (
              <dl className="care-specs">
                {product.specs.map(([label, value]) => (
                  <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
                ))}
              </dl>
            ) : null}
          </div>
          {product.features?.length ? (
            <div>
              <h2 className="care-sec__title">{t('What it does')}</h2>
              <ul className="care-features">
                {product.features.map(f => <li key={f}>{f}</li>)}
              </ul>
            </div>
          ) : null}
        </div>
      </section>

      {guide[chartFirst]?.rows?.length ? (
        <section className="care-sec" id="size">
          <div className="wrap">
            <h2 className="care-sec__title">{t('Size chart')}</h2>
            <p className="care-sec__lead">{t('For your next one, or for someone on your crew. If yours fits well, the same size in this chart fits the same way.')}</p>
            <SizeCharts guide={guide} start={chartFirst} />
          </div>
        </section>
      ) : null}

      <section className="care-sec care-sec--tint" id="help">
        <div className="wrap">
          <h2 className="care-sec__title">{t('Need help?')}</h2>
          <div className="care-help">
            <div className="care-help__card">
              <h3>{t('Bought it on Amazon?')}</h3>
              <p>{t('For anything about that order, a return or a question, message us from Your Orders on Amazon. We answer there.')}</p>
            </div>
            <div className="care-help__card">
              <h3>{t('Bought it on tecbro.co?')}</h3>
              <p>{t('Write to us with your order number and we will come back to you, usually the same business day.')}</p>
              <Link href="/contact" className="care-help__link">{t('Contact us')}</Link>
            </div>
            {article?.slug ? (
              <div className="care-help__card">
                <h3>{t('More on garment care')}</h3>
                <p>{article.excerpt}</p>
                <Link href={`/journal/${article.slug}`} className="care-help__link">{article.title}</Link>
              </div>
            ) : null}
          </div>
        </div>
      </section>
    </div>
  );
}
