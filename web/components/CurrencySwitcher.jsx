'use client';

import { useEffect, useRef, useState } from 'react';
import Flag from './Flag';
import Icon from './Icon';
import { CURRENCIES, useCurrency } from '../lib/currency';
import { useT } from '../lib/i18n/client';

/**
 * The currency prices are shown in, in the top bar: each one a country's flag
 * and its currency sign, and nothing else. A list of our own rather than a
 * native select, which cannot show a flag. The names stay for screen readers.
 * In the bar the face also reads the code and has an arrow ("$ USD ⌄", light
 * grey, beside the language: Nov 2026, from the shop's reference); CSS shows
 * those two only there.
 */
export default function CurrencySwitcher({ className = '' }) {
  const t = useT();
  const { code, setCode } = useCurrency();
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  const options = useRef([]);
  const cur = CURRENCIES.find(c => c.code === code) || CURRENCIES[0];

  useEffect(() => {
    if (!open) return undefined;
    options.current[CURRENCIES.findIndex(c => c.code === code)]?.focus();
    const onDown = e => { if (!box.current?.contains(e.target)) setOpen(false); };
    window.addEventListener('pointerdown', onDown);
    return () => window.removeEventListener('pointerdown', onDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const onKey = e => {
    const i = options.current.indexOf(document.activeElement);
    const to = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: CURRENCIES.length - 1 }[e.key];
    if (e.key === 'Escape') { setOpen(false); box.current?.querySelector('button')?.focus(); }
    else if (to !== undefined) { e.preventDefault(); options.current[(to + CURRENCIES.length) % CURRENCIES.length]?.focus(); }
  };

  return (
    <div className={`currency ${className}`} ref={box} onKeyDown={onKey}>
      <button type="button" className="currency__face" onClick={() => setOpen(o => !o)}
              aria-haspopup="listbox" aria-expanded={open} aria-label={t('Prices in {currency}. Change currency', { currency: t(cur.name) })}>
        <Flag code={cur.code} /><b>{cur.symbol}</b><span className="currency__code">{cur.code}</span>
        <Icon name="chevron" size={13} className="currency__chev" />
      </button>
      {open && (
        <ul className="currency__list" role="listbox" aria-label={t('Show prices in')}>
          {CURRENCIES.map((c, i) => (
            <li key={c.code} role="presentation">
              <button type="button" role="option" aria-selected={c.code === code} aria-label={t(c.name)} data-code={c.code}
                      ref={el => { options.current[i] = el; }}
                      onClick={() => { setCode(c.code); setOpen(false); }}>
                <Flag code={c.code} /><b>{c.symbol}</b>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
