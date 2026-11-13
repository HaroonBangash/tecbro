'use client';

/**
 * The wishlist and the compare tray.
 *
 * Both are the same shape -- an ordered list of product ids in localStorage --
 * so one provider serves both rather than two near-identical copies. Only ids
 * are stored; the product itself is always re-read from the API, so a price or
 * a photo that changed is never shown stale out of a visitor's browser.
 *
 * Mirrors lib/cart.jsx: every storage read and write is wrapped, because in a
 * private window or with site data blocked these throw rather than return null.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useT } from './i18n/client';
import { SIGNED_OUT, useAccountSync } from './account';

const KEYS = { wishlist: 'tecbro.wishlist.v1', compare: 'tecbro.compare.v1' };

/** The compare table stops being readable past four columns. */
export const COMPARE_LIMIT = 4;

const ShortlistContext = createContext(null);

function readStored(key) {
  if (typeof window === 'undefined') return [];
  try {
    const raw = JSON.parse(window.localStorage.getItem(key) || '[]');
    if (!Array.isArray(raw)) return [];
    // de-duplicate while keeping insertion order
    return [...new Set(raw.map(Number).filter(Number.isFinite))];
  } catch {
    return [];
  }
}

function writeStored(key, ids) {
  try { window.localStorage.setItem(key, JSON.stringify(ids)); } catch { /* ignore */ }
}

export function ShortlistProvider({ children }) {
  const t = useT();
  const [wishlist, setWishlist] = useState([]);
  const [compare, setCompare] = useState([]);
  const [flash, setFlash] = useState(null);

  // `ready` exists so the first client paint matches the server's empty markup.
  // Without it React hydrates an "added" heart over an empty one and warns.
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setWishlist(readStored(KEYS.wishlist));
    setCompare(readStored(KEYS.compare));
    setReady(true);
  }, []);

  /* signed in, the wishlist is kept with the account too (the compare tray is
     only ever for this visit): merged on signing in, emptied here on logging out */
  useAccountSync('wishlist', {
    list: wishlist, restored: ready,
    merge: (saved, here) => [...new Set([...saved.map(Number), ...here])],
    apply: next => { setWishlist(next); writeStored(KEYS.wishlist, next); },
  });
  useEffect(() => {
    const out = () => { setWishlist([]); writeStored(KEYS.wishlist, []); };
    window.addEventListener(SIGNED_OUT, out);
    return () => window.removeEventListener(SIGNED_OUT, out);
  }, []);

  // Another tab is the same visitor: keep the heart counts honest across tabs.
  useEffect(() => {
    function onStorage(e) {
      if (e.key === KEYS.wishlist) setWishlist(readStored(KEYS.wishlist));
      if (e.key === KEYS.compare) setCompare(readStored(KEYS.compare));
    }
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  useEffect(() => {
    if (!flash) return;
    const t = setTimeout(() => setFlash(null), 3200);
    return () => clearTimeout(t);
  }, [flash]);

  const toggleWishlist = useCallback((id, title = '') => {
    const n = Number(id);
    setWishlist(prev => {
      const has = prev.includes(n);
      const next = has ? prev.filter(x => x !== n) : [...prev, n];
      writeStored(KEYS.wishlist, next);
      setFlash(has
        ? (title ? t('{name} removed from your wishlist', { name: title }) : t('Product removed from your wishlist'))
        : (title ? t('{name} added to your wishlist', { name: title }) : t('Product added to your wishlist')));
      return next;
    });
  }, [t]);

  const toggleCompare = useCallback((id, title = '') => {
    const n = Number(id);
    setCompare(prev => {
      const has = prev.includes(n);
      if (!has && prev.length >= COMPARE_LIMIT) {
        setFlash(t('You can compare up to {n} products at once', { n: COMPARE_LIMIT }));
        return prev;                       // refuse rather than silently drop one
      }
      const next = has ? prev.filter(x => x !== n) : [...prev, n];
      writeStored(KEYS.compare, next);
      setFlash(has
        ? (title ? t('{name} removed from compare', { name: title }) : t('Product removed from compare'))
        : (title ? t('{name} added to compare', { name: title }) : t('Product added to compare')));
      return next;
    });
  }, [t]);

  const removeWishlist = useCallback(id => {
    const n = Number(id);
    setWishlist(prev => { const next = prev.filter(x => x !== n); writeStored(KEYS.wishlist, next); return next; });
  }, []);

  const removeCompare = useCallback(id => {
    const n = Number(id);
    setCompare(prev => { const next = prev.filter(x => x !== n); writeStored(KEYS.compare, next); return next; });
  }, []);

  const clearWishlist = useCallback(() => { setWishlist([]); writeStored(KEYS.wishlist, []); }, []);
  const clearCompare = useCallback(() => { setCompare([]); writeStored(KEYS.compare, []); }, []);

  const value = useMemo(() => ({
    ready, wishlist, compare, flash,
    dismissFlash: () => setFlash(null),
    inWishlist: id => ready && wishlist.includes(Number(id)),
    inCompare: id => ready && compare.includes(Number(id)),
    toggleWishlist, toggleCompare,
    removeWishlist, removeCompare,
    clearWishlist, clearCompare,
  }), [ready, wishlist, compare, flash, toggleWishlist, toggleCompare,
       removeWishlist, removeCompare, clearWishlist, clearCompare]);

  return <ShortlistContext.Provider value={value}>{children}</ShortlistContext.Provider>;
}

export function useShortlist() {
  const ctx = useContext(ShortlistContext);
  if (!ctx) throw new Error('useShortlist must be used inside <ShortlistProvider>');
  return ctx;
}
