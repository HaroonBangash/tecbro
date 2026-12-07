import Image from 'next/image';
import Link from '../lib/i18n/Link';
import Accordion from './Accordion';
import RichText, { plainText } from './RichText';
import { imageUrl, isJournalPhoto } from '../lib/format';

/**
 * Under a category's products (Dec 2026, for SEO): what the category is for,
 * how to choose within it, common questions and the Journal's buying guides
 * on it. The words are the content block `shop.category.<slug>` (admin ›
 * Page copy › Shop), so they can be edited, and are translated like the rest
 * of the shop's copy:
 *   { heading, body: [paragraph | "## Subheading", ...], faqs: [{ q, a }], guides: [article slug, ...] }
 * Paragraphs may link, [words](/path).
 */
export default function CategoryGuide({ guide, articles = [], t }) {
  const body = (guide?.body || []).filter(Boolean);
  const faqs = (guide?.faqs || []).filter(f => f?.q && f?.a).map(f => ({ q: f.q, a: plainText(f.a) }));
  const bySlug = new Map(articles.map(a => [a.slug, a]));
  const reads = (guide?.guides || []).map(s => bySlug.get(s)).filter(Boolean).slice(0, 4);
  if (!body.length && !faqs.length && !reads.length) return null;

  return (
    <section className="section cat-guide" aria-labelledby="cat-guide-title">
      <div className="wrap">
        <div className="cat-guide__text article">
          {guide.heading && <h2 id="cat-guide-title" className="h-section">{guide.heading}</h2>}
          {body.map((p, i) => (/^##\s/.test(p)
            ? <h3 key={i} className="h-mid">{plainText(p.replace(/^##\s+/, ''))}</h3>
            : <p key={i}><RichText text={p} /></p>))}
        </div>

        {faqs.length > 0 && (
          <div className="cat-guide__faq">
            <h2 className="h-mid">{t('Common questions')}</h2>
            <Accordion items={faqs} />
          </div>
        )}

        {reads.length > 0 && (
          <div className="cat-guide__reads">
            <h2 className="h-mid">{t('Buying guides')}</h2>
            <div className="journal-grid cat-guide__grid">
              {reads.map(a => (
                <Link key={a.slug} href={`/journal/${a.slug}`} className="acard">
                  <div className={`acard__media${isJournalPhoto(a.image) ? ' is-photo' : ''}`}>
                    <Image src={imageUrl(a.image)} alt={a.title} width={600} height={450} sizes="(max-width: 640px) 90vw, 24vw" />
                  </div>
                  <p className="acard__cat">{a.category}</p>
                  <h3 className="h-card">{a.title}</h3>
                </Link>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

/** the questions as Google and Bing read them */
export function faqJsonLd(guide) {
  const faqs = (guide?.faqs || []).filter(f => f?.q && f?.a);
  if (!faqs.length) return null;
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqs.map(f => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: plainText(f.a) } })),
  };
}
