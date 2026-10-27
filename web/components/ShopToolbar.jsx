'use client';

import { useRouter, useSearchParams, usePathname } from 'next/navigation';
import Icon from './Icon';
import { useShopView } from './ShopView';

const SORTS = [
  ['', 'Default sorting'],
  ['name', 'Name, A–Z'],
  ['price-asc', 'Price, low to high'],
  ['price-desc', 'Price, high to low'],
  ['warmth', 'Warmest first'],
];
const SHOW = [12, 24, 48];

/**
 * The archive toolbar: grid/list toggle, result count, sorting and page size —
 * the same controls the template puts across the top of the filters and the
 * product grid together.
 */
export default function ShopToolbar({ count, sort = '', show = 12 }) {
  const [view, onView] = useShopView();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  const push = (key, value) => {
    const next = new URLSearchParams(params.toString());
    if (value) next.set(key, String(value)); else next.delete(key);
    next.delete('page');                       // a new sort or page size starts at page 1
    const qs = next.toString();
    router.push(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  return (
    <div className="shop-bar">
      <div className="shop-bar__view" role="group" aria-label="Layout">
        <button type="button" aria-pressed={view === 'grid'} onClick={() => onView('grid')} aria-label="Grid view">
          <Icon name="grid" size={16} />
        </button>
        <button type="button" aria-pressed={view === 'list'} onClick={() => onView('list')} aria-label="List view">
          <Icon name="list" size={16} />
        </button>
      </div>

      <p className="shop-bar__count">{count}</p>

      <div className="shop-bar__selects">
        <label>
          <span className="sr-only">Sort products</span>
          <select value={sort} onChange={e => push('sort', e.target.value)}>
            {SORTS.map(([v, label]) => <option key={v} value={v}>{label}</option>)}
          </select>
        </label>
        <label className="shop-bar__show">
          <span>Show</span>
          <select value={show} onChange={e => push('show', e.target.value === '12' ? '' : e.target.value)}>
            {SHOW.map(n => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
      </div>
    </div>
  );
}
