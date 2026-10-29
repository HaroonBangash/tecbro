/**
 * Exchange rates for showing prices in another currency.
 *
 * Prices are set, stored and charged in US dollars; these rates only convert
 * what the shopper sees. They are the European Central Bank's daily reference
 * rates, through the free Frankfurter service, fetched at most every six
 * hours (the ECB publishes once a working day) and kept on disk, so a restart
 * or an outage at Frankfurter keeps the last good set. Only if there has
 * never been a good set does it fall back to the rough figures below.
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const CURRENCIES = ['USD', 'GBP', 'EUR', 'CAD', 'AUD'];
const SOURCE = 'https://api.frankfurter.dev/v1/latest?base=USD&symbols=GBP,EUR,CAD,AUD';
const EVERY = 6 * 60 * 60 * 1000;
const FILE = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'data', 'rates.json');

// a last resort only: used until the first successful fetch, never after
const FALLBACK = { rates: { USD: 1, GBP: 0.75, EUR: 0.9, CAD: 1.4, AUD: 1.42 }, date: null, source: 'fallback' };

let current = (() => {
  try {
    const saved = JSON.parse(readFileSync(FILE, 'utf8'));
    if (valid(saved.rates)) return saved;
  } catch { /* none yet */ }
  return { ...FALLBACK, fetchedAt: 0 };
})();
let pending = null;

function valid(rates) {
  return rates && CURRENCIES.every(c => Number.isFinite(rates[c]) && rates[c] > 0);
}

async function refresh() {
  try {
    const res = await fetch(SOURCE, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const body = await res.json();
    const rates = { USD: 1, ...body.rates };
    if (!valid(rates)) throw new Error('incomplete rates');
    current = { rates, date: body.date || null, source: 'ECB', fetchedAt: Date.now() };
    try { mkdirSync(dirname(FILE), { recursive: true }); writeFileSync(FILE, JSON.stringify(current)); } catch { /* keep it in memory */ }
  } catch (err) {
    console.warn('exchange rates not refreshed:', err.message);
    current = { ...current, fetchedAt: Date.now() - EVERY + 15 * 60 * 1000 };   // try again in 15 minutes
  } finally {
    pending = null;
  }
}

/** The current rates, USD-based. Waits for a fetch only if there has never been one. */
export async function getRates() {
  if (Date.now() - (current.fetchedAt || 0) > EVERY) {
    pending ||= refresh();
    if (current.source === 'fallback') await pending;
  }
  return { base: 'USD', date: current.date, source: current.source, rates: current.rates };
}
