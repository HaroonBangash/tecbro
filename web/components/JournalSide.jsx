import Link from '../lib/i18n/Link';
import { tone } from '../lib/journal';

/**
 * Beside an article (Dec 2026, after RefrigiWear's blog): the rest of the
 * Journal by title, the newest first and then by category, so the page's
 * left side is a way on to the next read. The open article's category
 * starts open; the others open on a click.
 */
export default function JournalSide({ articles = [], current, t }) {
  const others = articles.filter(a => a.slug !== current.slug);
  if (!others.length) return null;
  const groups = new Map();
  for (const a of articles) {
    if (!a.category) continue;
    if (!groups.has(a.category)) groups.set(a.category, []);
    groups.get(a.category).push(a);
  }
  const item = a => (
    <li key={a.slug}>
      {a.slug === current.slug
        ? <span aria-current="page">{a.title}</span>
        : <Link href={`/journal/${a.slug}`}>{a.title}</Link>}
    </li>
  );
  return (
    <nav className="jx-side__list" aria-label={t('More from the Journal')}>
      <details className="jx-side__group" open>
        <summary>{t('Recent articles')}</summary>
        <ul>{others.slice(0, 5).map(item)}</ul>
      </details>
      {[...groups].map(([category, list]) => (
        <details key={category} className={`jx-side__group ${tone(category)}`} open={category === current.category}>
          <summary><i aria-hidden="true" />{category}<small>{list.length}</small></summary>
          <ul>{list.map(item)}</ul>
        </details>
      ))}
      <Link href="/journal" className="jx-side__all">{t('All articles')}<span aria-hidden="true">→</span></Link>
    </nav>
  );
}
