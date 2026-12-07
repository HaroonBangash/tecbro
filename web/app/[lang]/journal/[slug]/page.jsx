import Image from 'next/image';
import Link from '../../../../lib/i18n/Link';
import { notFound } from 'next/navigation';
import { getArticle, getArticles, getProducts } from '../../../../lib/api';
import { imageUrl, formatDate } from '../../../../lib/format';
import Reveal from '../../../../components/Reveal';
import RichText, { plainText } from '../../../../components/RichText';
import ReadProgress from '../../../../components/ReadProgress';
import JournalCard from '../../../../components/JournalCard';
import ProductCard from '../../../../components/ProductCard';
import { tone, readMinutes, headings } from '../../../../lib/journal';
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
  const [article, catalogue] = await Promise.all([getArticle(slug), getProducts({})]);
  if (!article) notFound();
  const minutes = readMinutes(article);
  const toc = headings(article);
  const words = article.body.map(b => b.text).join(' ');
  /* the products the article is about: the ones it links to, then the ones it names */
  const linked = [...words.matchAll(/\]\(\/product\/([a-z0-9-]+)\)/g)].map(m => m[1]);
  const items = catalogue.items || [];
  const short = p => String(p.title || '').replace(/^CHILL-BLOC®\s*/i, '');
  const gear = [...new Set([
    ...linked.map(s => items.find(p => p.slug === s)),
    ...items.filter(p => short(p).length > 8 && words.includes(short(p))),
  ].filter(Boolean))].slice(0, 4);
  /* an older article's summary is its opening lines again: shown only when it says something else */
  const first = article.body.find(b => b.type !== 'heading');
  const dek = article.excerpt && !(first && plainText(first.text).startsWith(article.excerpt.replace(/…$/, '').slice(0, 60))) ? article.excerpt : '';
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
      timeRequired: `PT${minutes}M`,
    },
    breadcrumbJsonLd([[t('Home'), '/'], [t('Journal'), '/journal'], [article.title, path]], t.lang),
  ];

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(ld) }} />
      <ReadProgress />
      <article className={`section jx-article ${tone(article.category)}`}>
        <div className="wrap">
          <header className="jx-head">
            <p className="jx-head__crumbs">
              <Link href="/journal">{t('Journal')}</Link><span aria-hidden="true">/</span>
              <Link href={{ pathname: '/journal', query: { category: article.category } }}>{article.category}</Link>
            </p>
            <h1>{article.title}</h1>
            {dek && <p className="jx-head__dek">{dek}</p>}
            <p className="jx-meta jx-head__meta">
              {article.category && <span className="jx-pill">{article.category}</span>}
              <span>{formatDate(article.publishedAt, LOCALES[t.lang])}</span>
              <span>{t('{n} min read', { n: minutes })}</span>
            </p>
          </header>

          {article.image && (
            <div className="jx-hero">
              <Image src={imageUrl(article.image)} alt="" width={1536} height={1024} priority
                     sizes="(max-width: 1320px) 94vw, 1240px" />
            </div>
          )}

          <div className={`jx-body${toc.length > 1 ? '' : ' jx-body--plain'}`}>
            {toc.length > 1 && (
              <nav className="jx-toc" aria-label={t('In this guide')}>
                <p className="jx-toc__title">{t('In this guide')}</p>
                <ol>
                  {toc.map(h => <li key={h.id}><a href={`#${h.id}`}>{plainText(h.text)}</a></li>)}
                </ol>
                <p className="jx-toc__time">{t('{n} min read', { n: minutes })}</p>
              </nav>
            )}

            <div className="jx-prose article">
              {article.body.map((b, i) => {
                if (b.type === 'heading') {
                  const n = toc.findIndex(h => h.id === `s-${i}`) + 1;
                  return <h2 key={i} id={`s-${i}`}><span className="jx-num" aria-hidden="true">{String(n).padStart(2, '0')}</span>{plainText(b.text)}</h2>;
                }
                return <p key={i} className={b === first ? `jx-lead${/^\p{L}/u.test(b.text) ? ' jx-lead--cap' : ''}` : undefined}><RichText text={b.text} /></p>;
              })}

              <div className="jx-end">
                <p>{t('Ready to gear up for the cold?')}</p>
                <div>
                  <Link href="/shop" className="btn">{t('Shop the range')}</Link>
                  <Link href="/journal" className="btn btn--ghost">{t('More guides')}</Link>
                </div>
              </div>
            </div>
          </div>

          {gear.length > 0 && (
            <div className="jx-gear">
              <h2 className="h-mid">{t('Gear in this guide')}</h2>
              <div className="jx-gear__grid">
                {gear.map(p => <ProductCard key={p.slug} product={p} sizes="(max-width: 640px) 46vw, 22vw" />)}
              </div>
            </div>
          )}
        </div>
      </article>

      {!!article.more?.length && (
        <section className="section section--alt">
          <div className="wrap">
            <div className="section-head"><h2 className="h-panel">{t('Keep reading')}</h2></div>
            <div className="jx-grid">
              {article.more.slice(0, 3).map((a, i) => (
                <Reveal key={a.slug} delay={i * 70}>
                  <JournalCard article={a} t={t} heading="h3" />
                </Reveal>
              ))}
            </div>
          </div>
        </section>
      )}
    </>
  );
}
