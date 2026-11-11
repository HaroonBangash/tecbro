'use client';

import { useSearchParams } from 'next/navigation';
import { useRouter, usePath as usePathname, useT } from '../lib/i18n/client';
import Icon from './Icon';
import { useShopView, useFiltersOpen } from './ShopView';

const SORTS = [
  ['', 'Default sorting'],
  ['name', 'Name, A–Z'],
  ['price-asc', 'Price, low to high'],
  ['price-desc', 'Price, high to low'],
  ['warmth', 'Warmest first'],
];

/**
 * The archive toolbar: the grid/list toggle and the sorting. Every product is
 * on the one page, so there is no count of results and no page size.
 *
 * `filters` (the number of filters in use): on tablets and phones the
 * "Filters" button sits here, beside the sorting, instead of on a row of its
 * own under the toolbar.
 */
export default function ShopToolbar({ sort = '', filters }) {
  const t = useT();
  const [view, onView] = useShopView();
  const panel = useFiltersOpen();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  const push = (key, value) => {
    const next = new URLSearchParams(params.toString());
    if (value) next.set(key, String(value)); else next.delete(key);
    const qs = next.toString();
    router.push(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  return (
    <div className="shop-bar">
      <div className="shop-bar__view" role="group" aria-label={t('Layout')}>
        <button type="button" aria-pressed={view === 'grid'} onClick={() => onView('grid')} aria-label={t('Grid view')}>
          <Icon name="grid" size={16} />
        </button>
        <button type="button" aria-pressed={view === 'list'} onClick={() => onView('list')} aria-label={t('List view')}>
          <Icon name="list" size={16} />
        </button>
      </div>

      <div className="shop-bar__selects">
        {panel && filters != null && (
          <button
            type="button" className="shop-bar__filters"
            onClick={() => panel[1](true)} aria-expanded={panel[0]} aria-controls="shop-filters"
          >
            <Icon name="filter" size={18} />
            {t('Filters')}{filters > 0 && <span className="filters__badge">{filters}</span>}
          </button>
        )}
        <label className="shop-bar__sort">
          <span className="shop-bar__sortby">{t('Sort by')}</span>
          <select value={sort} onChange={e => push('sort', e.target.value)}>
            {SORTS.map(([v, label]) => <option key={v} value={v}>{t(label)}</option>)}
          </select>
        </label>
      </div>
    </div>
  );
}
