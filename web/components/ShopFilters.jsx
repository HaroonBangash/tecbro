'use client';

import { useEffect, useState, useTransition } from 'react';
import Link from '../lib/i18n/Link';
import { useSearchParams } from 'next/navigation';
import { useRouter, usePath as usePathname, useT } from '../lib/i18n/client';
import Icon from './Icon';
import { lockScroll, unlockScroll } from '../lib/scroll-lock';
import { useFiltersOpen } from './ShopView';

/**
 * The filter sidebar on the shop and every category page.
 *
 * Laid out as a list of rows: "All Filters", a switch row for On sale, then
 * one collapsed row per group with a chevron -- a group opens on click, and
 * starts open when something in it is chosen. Every choice goes into the
 * address bar (see lib/shop-filters.js) and the server re-renders the grid,
 * so a filtered page can be shared and the back button steps back through
 * filters. Each option shows how many products it would leave; one that
 * would empty the page is greyed out rather than hidden.
 *
 * On a category page the Category group is links to the other category
 * pages, carrying the other filters along.
 *
 * Desktop: a column beside the grid. Tablet and phone: a "Filters" button
 * opening the same rows in a panel from the left.
 */
export default function ShopFilters({ groups, activeCount = 0, total = 0 }) {
  const t = useT();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  // shared with the toolbar's Filters button when there is one (ShopView)
  const own = useState(false);
  const [open, setOpen] = useFiltersOpen() ?? own;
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
    for (const g of groups) if (g.type !== 'link') next.delete(g.key);
    go(next);
  };

  const chosen = key => key === 'sale'
    ? (params.get('sale') ? ['1'] : [])
    : (params.get(key) || '').split(',').filter(Boolean);
  const isOn = (key, value) => chosen(key).includes(value);

  /* a category link keeps the other filters, not the page number */
  const linkFor = href => {
    const next = new URLSearchParams(params.toString());
    next.delete('page'); next.delete('cat');
    const qs = next.toString();
    return qs ? `${href}?${qs}` : href;
  };

  // the panel covers the page on a phone: lock what is behind it, Escape closes
  useEffect(() => {
    if (!open) return;
    lockScroll();
    const onKey = e => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('keydown', onKey);
    return () => { unlockScroll(); document.removeEventListener('keydown', onKey); };
  }, [open]);

  return (
    <aside className={`filters${open ? ' is-open' : ''}${pending ? ' is-pending' : ''}`} aria-label={t('Filter products')}>
      <button type="button" className="filters__open" onClick={() => setOpen(true)} aria-expanded={open} aria-controls="shop-filters">
        <Icon name="filter" size={18} />
        {t('Filters')}{activeCount > 0 && <span className="filters__badge">{activeCount}</span>}
      </button>

      <div className="filters__scrim" onClick={() => setOpen(false)} aria-hidden="true" />

      <div className="filters__panel" id="shop-filters">
        <div className="filters__head">
          <h2 className="filters__title">{t('All Filters')}</h2>
          {activeCount > 0 && (
            <button type="button" className="filters__clear" onClick={clearAll}>{t('Clear all')}</button>
          )}
          <button type="button" className="filters__close" onClick={() => setOpen(false)} aria-label={t('Close filters')}>
            <Icon name="close" size={18} />
          </button>
        </div>

        <div className="filters__groups">
          {groups.map(g => {
            /* the switch row: On sale */
            if (g.type === 'switch') {
              const on = isOn(g.key, '1');
              return (
                <div key={g.key} className="frow frow--switch">
                  <span className="frow__label" id={`f-${g.key}`}>{g.label}</span>
                  <button
                    type="button" role="switch" aria-checked={on} aria-labelledby={`f-${g.key}`}
                    className="fswitch" onClick={() => toggle(g.key, '1')}
                  >
                    <span className="fswitch__knob" />
                  </button>
                  <span className="frow__count">{g.options[0].count}</span>
                </div>
              );
            }

            const n = g.type === 'link' ? 0 : chosen(g.key).length;
            return (
              <Group key={g.key} startOpen={n > 0}>
                <summary className="frow__summary">
                  <span className="frow__label">
                    {g.label}{n > 0 && <span className="frow__n">{n}</span>}
                  </span>
                  <Icon name="chevron" size={18} className="frow__chev" />
                </summary>

                <div className="frow__body">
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
                  ) : g.type === 'link' ? (
                    <ul className="fgroup__list">
                      {g.options.map(o => (
                        <li key={o.value}>
                          <Link
                            href={linkFor(o.href)} scroll={false}
                            className={`fopt fopt--link${o.current ? ' is-current' : ''}${!o.count && !o.current ? ' is-empty' : ''}`}
                            aria-current={o.current ? 'page' : undefined}
                          >
                            <span className="fopt__radio" aria-hidden="true" />
                            <span className="fopt__label">{o.label}</span>
                            <span className="fopt__count">{o.count}</span>
                          </Link>
                        </li>
                      ))}
                    </ul>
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
                </div>
              </Group>
            );
          })}
        </div>

        <div className="filters__foot">
          <button type="button" className="btn filters__apply" onClick={() => setOpen(false)}>
            {total === 1 ? t('Show 1 product') : t('Show {total} products', { total })}
          </button>
        </div>
      </div>
    </aside>
  );
}

/* One collapsible row. It remembers being opened or closed by hand, so
   unticking the last option in it does not snap it shut. */
function Group({ startOpen, children }) {
  const [open, setOpen] = useState(startOpen);
  return (
    <details className="frow" open={open} onToggle={e => setOpen(e.currentTarget.open)}>
      {children}
    </details>
  );
}

/** The active filters as chips above the grid, each one removable. */
export function ActiveFilters({ chips = [] }) {
  const t = useT();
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
    <ul className="fchips" aria-label={t('Active filters')}>
      {chips.map(c => (
        <li key={c.key + c.value}>
          <button type="button" className="fchip" onClick={() => remove(c.key, c.value)} aria-label={t('Remove filter: {label}', { label: c.label })}>
            {c.label}<Icon name="close" size={13} stroke={2.2} />
          </button>
        </li>
      ))}
    </ul>
  );
}
