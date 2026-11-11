'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useT } from './i18n/client';

/**
 * The currency prices are shown in.
 *
 * Prices are set and charged in US dollars. A shopper can choose to see them
 * in pounds, euros, Canadian or Australian dollars instead; everything shown
 * is converted at the European Central Bank's daily rate (server: rates.js),
 * and the basket and checkout say plainly that the charge is in US dollars.
 * Orders, emails and the admin stay in US dollars throughout.
 *
 * The choice is remembered on the device. Pages are rendered in US dollars
 * and switch on arrival, as a server-rendered page cannot know the choice.
 */
export const CURRENCIES = [
  { code: 'USD', symbol: '$', name: 'US dollar' },
  { code: 'GBP', symbol: '£', name: 'British pound' },
  { code: 'EUR', symbol: '€', name: 'Euro' },
  // the switcher shows the flag beside the symbol, so a dollar is just $ there
  { code: 'CAD', symbol: '$', name: 'Canadian dollar' },
  { code: 'AUD', symbol: '$', name: 'Australian dollar' },
];
const KEY = 'tecbro.currency';
const formatters = Object.fromEntries(CURRENCIES.map(c =>
  [c.code, new Intl.NumberFormat('en-US', { style: 'currency', currency: c.code })]));

const usd = n => formatters.USD.format(Number(n) || 0);
const Ctx = createContext({ code: 'USD', rate: 1, setCode: () => {}, format: usd, converted: false });

export function CurrencyProvider({ children }) {
  const [code, setCodeState] = useState('USD');
  const [rates, setRates] = useState(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(KEY);
      if (CURRENCIES.some(c => c.code === saved)) setCodeState(saved);
    } catch { /* private window: stays USD */ }
  }, []);

  // the rates, once per visit, only when a currency other than USD is in use
  useEffect(() => {
    if (code === 'USD' || rates) return;
    let gone = false;
    fetch('/api/rates').then(r => r.json()).then(r => { if (!gone && r?.rates) setRates(r.rates); }).catch(() => {});
    return () => { gone = true; };
  }, [code, rates]);

  const setCode = useCallback(next => {
    if (!CURRENCIES.some(c => c.code === next)) return;
    setCodeState(next);
    try { localStorage.setItem(KEY, next); } catch { /* not remembered */ }
  }, []);

  const value = useMemo(() => {
    // until the rates arrive, show US dollars rather than a wrong number
    const live = code !== 'USD' && rates?.[code] > 0;
    const rate = live ? rates[code] : 1;
    const shown = live ? code : 'USD';
    return {
      code, shown, rate, setCode, converted: shown !== 'USD',
      format: n => formatters[shown].format((Number(n) || 0) * rate),
    };
  }, [code, rates, setCode]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useCurrency = () => useContext(Ctx);

/** a US-dollar amount, shown in the chosen currency */
export function Money({ usd: amount }) {
  const { format } = useCurrency();
  return <>{format(amount)}</>;
}

/** a range of US-dollar amounts, "from–to", or one amount if they are the same */
export function MoneyRange({ min, max }) {
  const { format } = useCurrency();
  return <>{!max || min === max ? format(min) : `${format(min)}–${format(max)}`}</>;
}

/** the line that says what is actually charged, shown when another currency is on */
export function ChargedInUsd({ total }) {
  const { converted, code } = useCurrency();
  const t = useT();
  if (!converted) return null;
  return (
    <p className="charged-usd">
      {t('Prices are shown in {code} at today’s rate. You will be charged', { code })} <strong>{usd(total)}</strong> {t('in US dollars; your bank sets the final conversion.')}
    </p>
  );
}
