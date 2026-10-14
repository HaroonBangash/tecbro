import Image from 'next/image';
import Link from 'next/link';
import { getContent, getArticles, block } from '../../../lib/api';
import { imageUrl, formatDate } from '../../../lib/format';
import Reveal from '../../../components/Reveal';
import JournalSearch from '../../../components/JournalSearch';
import Parallax from '../../../components/motion/Parallax';

export const revalidate = 30;

export const metadata = {
  title: 'Journal',
  description: 'Buying guides, sizing and what cold-weather temperature ratings actually mean.',
};

const PER_PAGE = 10;

export default async function JournalPage({ searchParams }) {
  const params = await searchParams;
  const [content, all] = await Promise.all([getContent(), getArticles()]);
  const head = block(content, 'journal.header');
  const glow = head.style === 'glow';

  const categories = [...new Set(all.map(a => a.category).filter(Boolean))].sort();
  const active = params?.category || '';
  const query = (params?.q || '').trim().toLowerCase();

  let filtered = active ? all.filter(a => a.category === active) : all;
  if (query) {
    filtered = filtered.filter(a =>
      a.title.toLowerCase().includes(query) || a.excerpt.toLowerCase().includes(query));
  }

  const pages = Math.max(1, Math.ceil(filtered.length / PER_PAGE));
  const page = Math.min(pages, Math.max(1, Number(params?.page) || 1));
  const articles = filtered.slice((page - 1) * PER_PAGE, page * PER_PAGE);

  const keep = { ...(active ? { category: active } : {}), ...(query ? { q: params.q } : {}) };

  return (
    <>
      <section className={`page-head${glow ? ' page-head--glow' : ''}`} data-header-theme="dark">
        {/* The banner drifts against the scroll -- the only large image on
              these pages, and the flattest thing about them. */}
        {/* `style: "glow"` in the content: a dark band with an orange glow in
            place of the photograph (no image is loaded) */}
        {glow ? <div className="page-head__glow" aria-hidden="true" /> : (
          <Parallax className="page-head__bg" speed={0.14}>
            <Image src={imageUrl(head.background || 'art/band-testimonials.jpg')} alt="" fill priority sizes="100vw" />
          </Parallax>
        )}
        <div className="wrap page-head__inner page-head__inner--short">
          <div className="page-head__top">
            <ul className="crumbs">
              <li><Link href="/">Home page</Link></li>
              <li aria-hidden="true">/</li>
              <li>Journal</li>
            </ul>
            <h1 className="h-hero">{head.heading || 'Journal'}</h1>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          <div className="journal-filters">
            <Link href="/journal" className="chip" aria-current={!active ? 'true' : undefined}>All</Link>
            {categories.map(cat => (
              <Link
                key={cat}
                href={{ pathname: '/journal', query: { category: cat } }}
                className="chip"
                aria-current={active === cat ? 'true' : undefined}
              >
                {cat}
              </Link>
            ))}
          </div>

          <div className="journal-layout">
            <div className="journal-list">
              {articles.length === 0 && (
                <div className="empty">
                  <h2 className="h-panel">Nothing found</h2>
                  <p className="lead" style={{ margin: '14px 0 26px' }}>
                    No articles match that. Try another category.
                  </p>
                  <Link href="/journal" className="btn">All articles</Link>
                </div>
              )}

              {articles.map((a, i) => (
                <Reveal key={a.slug} delay={Math.min(i, 5) * 60}>
                  <article className="jrow">
                    <Link href={`/journal/${a.slug}`} className="jrow__media">
                      <Image
                        src={imageUrl(a.image)}
                        alt={a.title}
                        width={600} height={600}
                        priority={i < 2}
                        sizes="(max-width: 900px) 92vw, 300px"
                      />
                    </Link>
                    <div className="jrow__body">
                      <h2><Link href={`/journal/${a.slug}`}>{a.title}</Link></h2>
                      <p>{a.excerpt}</p>
                      <div className="jrow__foot">
                        <span className="acard__cat">{a.category}</span>
                        <span className="jrow__date">{formatDate(a.publishedAt)}</span>
                        <Link href={`/journal/${a.slug}`} className="link-arrow">Continue reading</Link>
                      </div>
                    </div>
                  </article>
                </Reveal>
              ))}

              {pages > 1 && (
                <nav className="pagination" aria-label="Journal pages">
                  {Array.from({ length: pages }, (_, n) => n + 1).map(n => (
                    n === page
                      ? <span key={n} aria-current="page">{n}</span>
                      : <Link key={n} href={{ pathname: '/journal', query: { ...keep, ...(n > 1 ? { page: n } : {}) } }}>{n}</Link>
                  ))}
                </nav>
              )}
            </div>

            <aside className="journal-side">
              <div className="journal-side__block">
                <h2 className="h-small">Search</h2>
                <JournalSearch initial={params?.q || ''} />
              </div>

              <div className="journal-side__block">
                <h2 className="h-small">Recent posts</h2>
                <ul>
                  {all.slice(0, 5).map(a => (
                    <li key={a.slug}><Link href={`/journal/${a.slug}`}>{a.title}</Link></li>
                  ))}
                </ul>
              </div>

              <div className="journal-side__block">
                <h2 className="h-small">Categories</h2>
                <ul>
                  {categories.map(cat => (
                    <li key={cat}>
                      <Link href={{ pathname: '/journal', query: { category: cat } }}>
                        {cat} <em>({all.filter(a => a.category === cat).length})</em>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            </aside>
          </div>
        </div>
      </section>
    </>
  );
}
