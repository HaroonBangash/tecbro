'use client';

import Icon from './Icon';
import { CURRENCIES, useCurrency } from '../lib/currency';

/**
 * The currency prices are shown in, in the top bar.
 *
 * A native select, so it is keyboard- and screen-reader-ready and a phone
 * opens its own picker, laid invisibly over a face drawn to match the bar:
 * the symbol and the code on a computer, the symbol alone on a phone, where
 * the bar has room for little more. The list itself names each currency.
 */
export default function CurrencySwitcher({ className = '' }) {
  const { code, setCode } = useCurrency();
  const cur = CURRENCIES.find(c => c.code === code) || CURRENCIES[0];
  return (
    <label className={`currency ${className}`}>
      <span className="currency__face" aria-hidden="true">
        <b>{cur.symbol}</b><span className="currency__code">{cur.code}</span>
        <Icon name="chevron" size={11} style={{ transform: 'rotate(90deg)' }} />
      </span>
      <select value={code} onChange={e => setCode(e.target.value)} aria-label="Show prices in">
        {CURRENCIES.map(c => (
          <option key={c.code} value={c.code}>{c.symbol} {c.code} · {c.name}</option>
        ))}
      </select>
    </label>
  );
}
