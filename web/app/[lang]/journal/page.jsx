import Image from 'next/image';
import Link from '../../../lib/i18n/Link';
import { getContent, getArticles, block } from '../../../lib/api';
import { imageUrl, formatDate, isJournalPhoto } from '../../../lib/format';
import Reveal from '../../../components/Reveal';
import JournalCard from '../../../components/JournalCard';
import { tone, readMinutes } from '../../../lib/journal';
import JournalSearch from '../../../components/JournalSearch';
import SubpageHead from '../../../components/SubpageHead';
import { getT } from '../../../lib/i18n/server';
import { LOCALES } from '../../../lib/i18n/config';
import { alternates } from '../../../lib/seo';

export const revalidate = 30;

export async function generateMetadata() {
  const t = await getT();
  return {
    alternates: alternates('/journal', t.lang),
    title: t('Journal'),
    description: t('Buying guides, sizing and what cold-weather temperature ratings actually mean.'),
  };
}

const PER_PAGE = 9;

/**
 * The Journal (redesigned Dec 2026): the newest article large across the top,
 * the rest as photo cards three across, each category in its own colour. The
 * topics and the search sit in one bar above; the old side column is gone.
 */
export default async function JournalPage({ searchParams }) {
  const t = await getT();
  const params = await searchParams;
  const [content, all] = await Promise.all([getContent(), getArticles()]);
  const head = block(content, 'journal.header');

  const categories = [...new Set(all.map(a => a.category).filter(Boolean))].sort();
  const active = params?.category || '';
  const query = (params?.q || '').trim().toLowerCase();

  let filtered = active ? all.filter(a => a.category === active) : all;
  if (query) {
    filtered = filtered.filter(a =>
      a.title.toLowerCase().includes(query) || a.excerpt.toLowerCase().includes(query));
  }

  /* the front page of the Journal leads with the newest article */
  const lead = !active && !query ? filtered[0] : null;
  const rest = lead ? filtered.slice(1) : filtered;
  const pages = Math.max(1, Math.ceil(rest.length / PER_PAGE));
  const page = Math.min(pages, Math.max(1, Number(params?.page) || 1));
  const articles = rest.slice((page - 1) * PER_PAGE, page * PER_PAGE);
  const feature = page === 1 ? lead : null;

  const keep = { ...(active ? { category: active } : {}), ...(query ? { q: params.q } : {}) };

  return (
    <>
      <SubpageHead crumbs={[{ label: head.heading || t('Journal') }]} title={head.heading || t('Journal')} />

      <section className="section jx">
        <div className="wrap">
          <div className="jx-bar">
            <p className="jx-bar__lead">{t('Straight advice on working in the cold: buying guides, sizing help and what the ratings really mean.')}</p>
            <JournalSearch initial={params?.q || ''} />
          </div>

          <nav className="jx-topics" aria-label={t('Categories')}>
            <Link href="/journal" className="jx-topic" aria-current={!active ? 'true' : undefined}>
              {t('All')}<em>{all.length}</em>
            </Link>
            {categories.map(cat => (
              <Link
                key={cat}
                href={{ pathname: '/journal', query: { category: cat } }}
                className={`jx-topic ${tone(cat)}`}
                aria-current={active === cat ? 'true' : undefined}
              >
                <i aria-hidden="true" />{cat}<em>{all.filter(a => a.category === cat).length}</em>
              </Link>
            ))}
          </nav>

          {feature && (
            <Reveal>
              <article className={`jx-feature ${tone(feature.category)}`}>
                <Link href={`/journal/${feature.slug}`} className="jx-feature__media" tabIndex={-1} aria-hidden="true">
                  <Image src={imageUrl(feature.image)} alt="" width={1536} height={1024} priority
                         sizes="(max-width: 900px) 92vw, 58vw" />
                </Link>
                <div className="jx-feature__body">
                  <p className="jx-feature__flag"><span className="jx-pill">{feature.category}</span><b>{t('Latest')}</b></p>
                  <h2><Link href={`/journal/${feature.slug}`}>{feature.title}</Link></h2>
                  <p className="jx-feature__text">{feature.excerpt}</p>
                  <p className="jx-meta">
                    <span>{formatDate(feature.publishedAt, LOCALES[t.lang])}</span>
                    <span>{t('{n} min read', { n: readMinutes(feature) })}</span>
                  </p>
                  <Link href={`/journal/${feature.slug}`} className="btn jx-feature__btn">{t('Read the guide')}<span aria-hidden="true">→</span></Link>
                </div>
              </article>
            </Reveal>
          )}

          {articles.length === 0 && !feature && (
            <div className="empty">
              <h2 className="h-panel">{t('Nothing found')}</h2>
              <p className="lead" style={{ margin: '14px 0 26px' }}>
                {t('No articles match that. Try another category.')}
              </p>
              <Link href="/journal" className="btn">{t('All articles')}</Link>
            </div>
          )}

          {articles.length > 0 && (
            <div className="jx-grid">
              {articles.map((a, i) => (
                <Reveal key={a.slug} delay={(i % 3) * 70}>
                  <JournalCard article={a} t={t} priority={!feature && i < 3} />
                </Reveal>
              ))}
            </div>
          )}

          {pages > 1 && (
            <nav className="pagination" aria-label={t('Journal pages')}>
              {Array.from({ length: pages }, (_, n) => n + 1).map(n => (
                n === page
                  ? <span key={n} aria-current="page">{n}</span>
                  : <Link key={n} href={{ pathname: '/journal', query: { ...keep, ...(n > 1 ? { page: n } : {}) } }}>{n}</Link>
              ))}
            </nav>
          )}
        </div>
      </section>
    </>
  );
}
