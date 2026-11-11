'use client';

/**
 * Loads the products behind a list of ids held in the browser.
 *
 * The wishlist and compare tray only ever store ids, so the product itself --
 * its price, its stock, its photo -- is always fetched fresh. A visitor who
 * wishlisted something in March sees March's price nowhere.
 */
import { useEffect, useState } from 'react';
import { useLang } from './i18n/client';
import { apiUrl } from './i18n/config';

export function useProductsByIds(ids) {
  const lang = useLang();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  // Depend on the joined string, not the array: a new array identity on every
  // render would re-fetch forever.
  const key = (ids || []).join(',');

  useEffect(() => {
    if (!key) { setItems([]); setLoading(false); return; }
    let cancelled = false;
    setLoading(true);

    fetch(apiUrl(`/api/products?ids=${encodeURIComponent(key)}`, lang))
      .then(r => (r.ok ? r.json() : Promise.reject(new Error('lookup failed'))))
      .then(data => { if (!cancelled) setItems(data.items || []); })
      .catch(() => { if (!cancelled) setItems([]); })
      .finally(() => { if (!cancelled) setLoading(false); });

    return () => { cancelled = true; };
  }, [key, lang]);

  return { items, loading };
}
