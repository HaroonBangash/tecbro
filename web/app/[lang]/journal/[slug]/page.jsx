import Image from 'next/image';
import Link from '../../../../lib/i18n/Link';
import { notFound } from 'next/navigation';
import { getArticle, getArticles } from '../../../../lib/api';
import { imageUrl, formatDate, isJournalPhoto } from '../../../../lib/format';
import Reveal from '../../../../components/Reveal';
import RichText, { plainText } from '../../../../components/RichText';
import { getT } from '../../../../lib/i18n/server';
import { LOCALES } from '../../../../lib/i18n/config';
import { alternates, og, abs, clip, breadcrumbJsonLd, ldJson, SITE } from '../../../../lib/seo';

export const revalidate = 30;

export async function generateStaticParams() {
  const articles = await getArticles();
  return articles.map(a => ({ slug: a.slug }));
}

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const article = await getArticle(slug);
  const t = await getT();
  if (!article) return { title: t('Article not found'), robots: { index: false } };
  const path = `/journal/${article.slug}`;
  const description = clip(article.excerpt);
  return {
    title: article.title,
    description,
    alternates: alternates(path, t.lang),
    openGraph: og(path, t.lang, {
      type: 'article', title: article.title, description, images: [abs(imageUrl(article.image))],
      publishedTime: article.publishedAt || undefined, section: article.category || undefined,
    }),
  };
}

export default async function ArticlePage({ params }) {
  const t = await getT();
  const { slug } = await params;
  const article = await getArticle(slug);
  if (!article) notFound();
  const path = `/journal/${article.slug}`;
  const ld = [
    {
      '@context': 'https://schema.org',
      '@type': 'BlogPosting',
      headline: article.title,
      description: article.excerpt || undefined,
      image: article.image ? [abs(imageUrl(article.image))] : undefined,
      datePublished: article.publishedAt || undefined,
      dateModified: article.updatedAt || article.publishedAt || undefined,
      inLanguage: t.lang === 'es' ? 'es-US' : 'en-US',
      mainEntityOfPage: alternates(path, t.lang).canonical,
      author: { '@type': 'Organization', name: 'Tecbro', url: `${SITE}/` },
      publisher: { '@id': `${SITE}/#organization` },
      articleSection: article.category || undefined,
    },
    breadcrumbJsonLd([[t('Home'), '/'], [t('Journal'), '/journal'], [article.title, path]], t.lang),
  ];

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(ld) }} />
      <article className="section">
        <div className="wrap article">

          <h1 className="h-panel">{article.title}</h1>
          <p className="article__meta" style={{ marginTop: 18 }}>
            <span>{article.category}</span><span aria-hidden="true">·</span>
            <span>{formatDate(article.publishedAt, LOCALES[t.lang])}</span>
          </p>

          {/* a photograph fills the frame; a product cut-out sits on the grey with room round it */}
          {article.image && (isJournalPhoto(article.image) ? (
            <Image
              src={imageUrl(article.image)}
              alt=""
              width={1536} height={1024}
              priority
              sizes="(max-width: 800px) 92vw, 760px"
              style={{ width: '100%', height: 'auto', borderRadius: 'var(--radius)' }}
            />
          ) : (
            <Image
              src={imageUrl(article.image)}
              alt=""
              width={900} height={640}
              priority
              sizes="(max-width: 800px) 92vw, 760px"
              style={{ width: '100%', height: 'auto', background: 'var(--bg-light)', borderRadius: 'var(--radius)', padding: '4%' }}
            />
          ))}

          <div style={{ marginTop: 34 }}>
            {article.body.map((b, i) =>
              b.type === 'heading'
                ? <h2 key={i}>{plainText(b.text)}</h2>
                : <p key={i}><RichText text={b.text} /></p>
            )}
          </div>
        </div>
      </article>

      {!!article.more?.length && (
        <section className="section section--alt">
          <div className="wrap">
            <div className="section-head"><h2 className="h-panel">{t('Keep reading')}</h2></div>
            <div className="journal-grid">
              {article.more.map((a, i) => (
                <Reveal key={a.slug} delay={i * 60}>
                  <Link href={`/journal/${a.slug}`} className="acard">
                    <div className={`acard__media${isJournalPhoto(a.image) ? ' is-photo' : ''}`}>
                      <Image src={imageUrl(a.image)} alt={a.title} width={600} height={450}
                             sizes="(max-width: 640px) 90vw, 30vw" />
                    </div>
                    <p className="acard__cat">{a.category}</p>
                    <h3 className="h-card">{a.title}</h3>
                  </Link>
                </Reveal>
              ))}
            </div>
          </div>
        </section>
      )}
    </>
  );
}
