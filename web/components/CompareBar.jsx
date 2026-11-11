'use client';

/**
 * The tray that slides up from the foot of the page once something is added to
 * compare, holding the chosen products until you open the comparison.
 *
 * It renders nothing at all when the tray is empty, so it costs no layout on a
 * normal visit, and it hides itself on the compare page -- a tray pointing at
 * the page you are already reading is just noise.
 */
import Image from 'next/image';
import Link from '../lib/i18n/Link';
import { usePath as usePathname, useT } from '../lib/i18n/client';
import Icon from './Icon';
import { useShortlist, COMPARE_LIMIT } from '../lib/shortlist';
import { useProductsByIds } from '../lib/useProductsByIds';
import { imageUrl } from '../lib/format';

export default function CompareBar() {
  const t = useT();
  const pathname = usePathname();
  const { compare, removeCompare, clearCompare } = useShortlist();
  const { items } = useProductsByIds(compare);

  if (!compare.length || pathname === '/compare') return null;

  return (
    <div className="cbar" role="region" aria-label={t('Compare tray')}>
      <div className="wrap cbar__inner">
        <ul className="cbar__items">
          {items.map(p => (
            <li key={p.id}>
              <Image src={imageUrl(p.images[0])} alt={p.title} width={64} height={64} />
              <span>{p.title}</span>
              <button type="button" onClick={() => removeCompare(p.id)} aria-label={t('Remove {name} from compare', { name: p.title })}>
                <Icon name="close" size={14} />
              </button>
            </li>
          ))}
          {/* empty slots, so it is obvious how many more will fit */}
          {Array.from({ length: Math.max(0, COMPARE_LIMIT - items.length) }).map((_, i) => (
            <li key={`slot-${i}`} className="cbar__slot" aria-hidden="true"><Icon name="plus" size={18} /></li>
          ))}
        </ul>

        <div className="cbar__go">
          <button type="button" className="linkish" onClick={clearCompare}>{t('Clear all')}</button>
          <Link href="/compare" className="btn btn--sm">
            {t('Compare {n}', { n: items.length })}
            <Icon name="arrow" size={16} />
          </Link>
        </div>
      </div>
    </div>
  );
}
