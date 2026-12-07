import Image from 'next/image';
import Link from '../lib/i18n/Link';
import { imageUrl, formatDate, isJournalPhoto } from '../lib/format';
import { LOCALES } from '../lib/i18n/config';
import { tone, readMinutes } from '../lib/journal';

/**
 * An article as a card (Journal redesign, Dec 2026): its photograph with the
 * category's coloured pill on it, the date and reading time, the title, a few
 * lines of what it is about. Used on the Journal page and under an article.
 */
export default function JournalCard({ article: a, t, priority = false, heading: H = 'h2' }) {
  return (
    <article className={`jcard ${tone(a.category)}`}>
      <Link href={`/journal/${a.slug}`} className={`jcard__media${isJournalPhoto(a.image) ? '' : ' is-cutout'}`} tabIndex={-1} aria-hidden="true">
        <Image src={imageUrl(a.image)} alt="" width={720} height={480} priority={priority}
               sizes="(max-width: 640px) 92vw, (max-width: 1024px) 46vw, 30vw" />
        {a.category && <span className="jx-pill">{a.category}</span>}
      </Link>
      <div className="jcard__body">
        <p className="jx-meta">
          <span>{formatDate(a.publishedAt, LOCALES[t.lang])}</span>
          <span>{t('{n} min read', { n: readMinutes(a) })}</span>
        </p>
        <H className="jcard__title"><Link href={`/journal/${a.slug}`}>{a.title}</Link></H>
        {a.excerpt && <p className="jcard__text">{a.excerpt}</p>}
        <Link href={`/journal/${a.slug}`} className="jcard__more" aria-label={`${t('Read article')}: ${a.title}`}>
          {t('Read article')}<span aria-hidden="true">→</span>
        </Link>
      </div>
    </article>
  );
}
