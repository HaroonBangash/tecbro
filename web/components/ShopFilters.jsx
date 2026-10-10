'use client';

import { useEffect, useState, useTransition } from 'react';
import { useRouter, useSearchParams, usePathname } from 'next/navigation';
import Icon from './Icon';
import { lockScroll, unlockScroll } from '../lib/scroll-lock';

/**
 * The shop's filter sidebar.
 *
 * Every choice goes into the address bar (see lib/shop-filters.js) and the
 * server re-renders the grid, so a filtered page can be shared and the back
 * button steps back through filters. Each option shows how many products it
 * would leave; one that would empty the page is dimmed, not hidden, so the
 * list does not jump about as choices are made.
 *
 * Desktop: a column beside the grid, groups collapsible. Tablet and phone: a
 * "Filters" button that opens the same groups in a panel from the left.
 */
export default function ShopFilters({ groups, activeCount = 0, total = 0 }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();

  const go = next => {
    next.delete('page');                       // a new filter starts at page 1
    const qs = next.toString();
    start(() => router.push(qs ? `${pathname}?${qs}` : pathname, { scroll: false }));
  };

  const toggle = (key, value) => {
    const next = new URLSearchParams(params.toString());
    if (key === 'sale') {
      if (next.get('sale')) next.delete('sale'); else next.set('sale', '1');
    } else {
      const cur = (next.get(key) || '').split(',').filter(Boolean);
      const vals = cur.includes(value) ? cur.filter(v => v !== value) : [...cur, value];
      if (vals.length) next.set(key, vals.join(',')); else next.delete(key);
    }
    go(next);
  };

  const clearAll = () => {
    const next = new URLSearchParams(params.toString());
    for (const g of groups) next.delete(g.key);
    go(next);
  };

  const isOn = (key, value) => key === 'sale'
    ? !!params.get('sale')
    : (params.get(key) || '').split(',').includes(value);

  // the panel covers the page on a phone: lock what is behind it, Escape closes
  useEffect(() => {
    if (!open) return;
    lockScroll();
    const onKey = e => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('keydown', onKey);
    return () => { unlockScroll(); document.removeEventListener('keydown', onKey); };
  }, [open]);

  return (
    <aside className={`filters${open ? ' is-open' : ''}${pending ? ' is-pending' : ''}`} aria-label="Filter products">
      <button type="button" className="filters__open" onClick={() => setOpen(true)} aria-expanded={open} aria-controls="shop-filters">
        <Icon name="filter" size={18} />
        Filters{activeCount > 0 && <span className="filters__badge">{activeCount}</span>}
      </button>

      <div className="filters__scrim" onClick={() => setOpen(false)} aria-hidden="true" />

      <div className="filters__panel" id="shop-filters">
        <div className="filters__head">
          <h2 className="filters__title">Filters</h2>
          {activeCount > 0 && (
            <button type="button" className="filters__clear" onClick={clearAll}>Clear all</button>
          )}
          <button type="button" className="filters__close" onClick={() => setOpen(false)} aria-label="Close filters">
            <Icon name="close" size={18} />
          </button>
        </div>

        <div className="filters__groups">
          {groups.map(g => (
            <details key={g.key} className="fgroup" open>
              <summary className="fgroup__label">
                {g.label}
                <Icon name="chevron" size={16} className="fgroup__chev" />
              </summary>

              {g.type === 'size' ? (
                <div className="fgroup__sizes">
                  {g.options.map(o => (
                    <button
                      key={o.value} type="button"
                      className="fsize" aria-pressed={isOn(g.key, o.value)}
                      disabled={!o.count && !isOn(g.key, o.value)}
                      onClick={() => toggle(g.key, o.value)}
                      title={`${o.label} (${o.count})`}
                    >{o.label}</button>
                  ))}
                </div>
              ) : (
                <ul className="fgroup__list">
                  {g.options.map(o => {
                    const on = isOn(g.key, o.value);
                    return (
                      <li key={o.value}>
                        <label className={`fopt${!o.count && !on ? ' is-empty' : ''}`}>
                          <input type="checkbox" checked={on} onChange={() => toggle(g.key, o.value)} />
                          {g.type === 'swatch'
                            ? <span className="fopt__swatch" style={{ '--chip': o.hex }} aria-hidden="true" />
                            : <span className="fopt__box" aria-hidden="true"><Icon name="check" size={13} stroke={2.6} /></span>}
                          <span className="fopt__label">{o.label}</span>
                          <span className="fopt__count">{o.count}</span>
                        </label>
                      </li>
                    );
                  })}
                </ul>
              )}
            </details>
          ))}
        </div>

        <div className="filters__foot">
          <button type="button" className="btn filters__apply" onClick={() => setOpen(false)}>
            Show {total} product{total === 1 ? '' : 's'}
          </button>
        </div>
      </div>
    </aside>
  );
}

/** The active filters as chips above the grid, each one removable. */
export function ActiveFilters({ chips = [] }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  if (!chips.length) return null;

  const remove = (key, value) => {
    const next = new URLSearchParams(params.toString());
    if (key === 'sale') next.delete('sale');
    else {
      const vals = (next.get(key) || '').split(',').filter(v => v && v !== value);
      if (vals.length) next.set(key, vals.join(',')); else next.delete(key);
    }
    next.delete('page');
    const qs = next.toString();
    router.push(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  return (
    <ul className="fchips" aria-label="Active filters">
      {chips.map(c => (
        <li key={c.key + c.value}>
          <button type="button" className="fchip" onClick={() => remove(c.key, c.value)} aria-label={`Remove filter: ${c.label}`}>
            {c.label}<Icon name="close" size={13} stroke={2.2} />
          </button>
        </li>
      ))}
    </ul>
  );
}
