import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getArticle, getArticles } from '../../../../lib/api';
import { imageUrl, formatDate } from '../../../../lib/format';
import Reveal from '../../../../components/Reveal';

export const revalidate = 30;

export async function generateStaticParams() {
  const articles = await getArticles();
  return articles.map(a => ({ slug: a.slug }));
}

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const article = await getArticle(slug);
  if (!article) return { title: 'Article not found' };
  return {
    title: article.title,
    description: article.excerpt,
    openGraph: { type: 'article', images: [imageUrl(article.image)] },
  };
}

export default async function ArticlePage({ params }) {
  const { slug } = await params;
  const article = await getArticle(slug);
  if (!article) notFound();

  return (
    <>
      <article className="section">
        <div className="wrap article">
          <ul className="crumbs" style={{ color: 'var(--text-light)' }}>
            <li><Link href="/">Home</Link></li>
            <li aria-hidden="true">/</li>
            <li><Link href="/journal">Journal</Link></li>
          </ul>

          <h1 className="h-panel">{article.title}</h1>
          <p className="article__meta" style={{ marginTop: 18 }}>
            <span>{article.category}</span><span aria-hidden="true">·</span>
            <span>{formatDate(article.publishedAt)}</span>
          </p>

          {article.image && (
            <Image
              src={imageUrl(article.image)}
              alt=""
              width={900} height={640}
              priority
              sizes="(max-width: 800px) 92vw, 760px"
              style={{ width: '100%', height: 'auto', background: 'var(--bg-light)', borderRadius: 'var(--radius)', padding: '4%' }}
            />
          )}

          <div style={{ marginTop: 34 }}>
            {article.body.map((b, i) =>
              b.type === 'heading'
                ? <h2 key={i}>{b.text}</h2>
                : <p key={i}>{b.text}</p>
            )}
          </div>
        </div>
      </article>

      {!!article.more?.length && (
        <section className="section section--alt">
          <div className="wrap">
            <div className="section-head"><h2 className="h-panel">Keep reading</h2></div>
            <div className="journal-grid">
              {article.more.map((a, i) => (
                <Reveal key={a.slug} delay={i * 60}>
                  <Link href={`/journal/${a.slug}`} className="acard">
                    <div className="acard__media">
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
