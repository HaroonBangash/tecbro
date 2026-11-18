'use client';

/**
 * The basket. Only variant ids and quantities are kept in localStorage; every
 * price shown comes back from the server, so editing the stored basket cannot
 * change what anything costs.
 *
 * A custom-size line (from /custom-size/<product>) also carries an `id` of
 * its own and the measurements, `custom`. Lines are told apart by their key
 * -- the variant id, or "c:<id>" for a custom line -- so a custom jacket and
 * an XL one, or two custom ones for two people, stay separate lines. The
 * server prices a custom line as the product's largest size.
 *
 * An ordinary line may carry `urgent: true`: urgent delivery, chosen on the
 * product page or in the basket and charged per item by the server. A coupon
 * code, typed in at checkout, is kept beside the lines and sent with them.
 *
 * Signed in, the basket is also kept with the account (useAccountSync), so it
 * is there on any device; logging out empties this browser's copy.
 */
import { createContext, useContext, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { track, gaItem, CURRENCY } from './analytics';
import { useLang, useT } from './i18n/client';
import { apiUrl } from './i18n/config';
import { SIGNED_OUT, useAccountSync } from './account';

const KEY = 'tecbro.cart.v1';
const COUPON_KEY = 'tecbro.coupon.v1';
const CartContext = createContext(null);

const emptyCart = {
  items: [], subtotal: 0, discount: 0, discounts: [], shipping: 0, total: 0, count: 0,
  coupon: null, couponError: '', urgentFee: 0, urgentCount: 0, rules: null, shippingNote: '', problems: [],
};

function readStored() {
  if (typeof window === 'undefined') return [];
  try {
    const raw = JSON.parse(window.localStorage.getItem(KEY) || '[]');
    if (!Array.isArray(raw)) return [];
    return raw
      .filter(l => Number.isFinite(Number(l?.variantId)))
      .map(l => ({
        variantId: Number(l.variantId), quantity: Math.max(1, Number(l.quantity) || 1),
        ...(l.custom && typeof l.custom === 'object' && l.id ? { id: String(l.id), custom: l.custom } : {}),
        ...(!l.custom && l.urgent ? { urgent: true } : {}),
      }));
  } catch {
    return [];      // private mode, cleared storage, or corrupt JSON
  }
}

/** a line's key, as the server returns it on each priced item */
export const lineKey = l => (l.custom ? `c:${l.id}` : String(l.variantId));

function writeStored(lines) {
  try { window.localStorage.setItem(KEY, JSON.stringify(lines)); } catch { /* ignore */ }
}

function readCoupon() {
  try { return window.localStorage.getItem(COUPON_KEY) || ''; } catch { return ''; }
}
function writeCoupon(code) {
  try {
    if (code) window.localStorage.setItem(COUPON_KEY, code);
    else window.localStorage.removeItem(COUPON_KEY);
  } catch { /* ignore */ }
}

export function CartProvider({ children }) {
  const lang = useLang();   // the basket's names in the page's language
  const t = useT();
  const [lines, setLines] = useState([]);
  const [cart, setCart] = useState(emptyCart);
  const [loading, setLoading] = useState(true);
  const [coupon, setCoupon] = useState('');
  const [couponError, setCouponError] = useState('');
  const [flash, setFlash] = useState(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const seq = useRef(0);
  /* Analytics: each add or removal is noted here and sent once the basket has
     been priced, so Google gets the product's name and price from the server.
     A line that has just left the basket is described from the last pricing. */
  const changes = useRef([]);
  const lastPriced = useRef(new Map());
  const linesNow = useRef([]);
  linesNow.current = lines;
  const report = useCallback(priced => {
    for (const { variantId, delta } of changes.current) {
      const item = priced.get(variantId) || lastPriced.current.get(variantId);
      if (!item || !delta) continue;
      const qty = Math.abs(delta);
      track(delta > 0 ? 'add_to_cart' : 'remove_from_cart',
        { currency: CURRENCY, value: +(item.price * qty).toFixed(2), items: [gaItem(item, qty)] });
    }
    changes.current = [];
    lastPriced.current = priced;
  }, []);

  const [restored, setRestored] = useState(false);
  useEffect(() => { setLines(readStored()); setCoupon(readCoupon()); setRestored(true); }, []);

  /* the account's copy: merged with this browser's on signing in (a line in
     both keeps the larger quantity), then kept in step */
  useAccountSync('basket', {
    list: lines, restored,
    merge: (saved, here) => {
      const out = new Map();
      for (const l of [...saved, ...here]) {
        const k = lineKey(l), had = out.get(k);
        out.set(k, had ? { ...had, quantity: Math.min(99, Math.max(had.quantity, l.quantity)) } : l);
      }
      return [...out.values()];
    },
    apply: next => { setLines(next); writeStored(next); },
  });
  useEffect(() => {
    const out = () => { setLines([]); writeStored([]); };
    window.addEventListener(SIGNED_OUT, out);
    return () => window.removeEventListener(SIGNED_OUT, out);
  }, []);

  // re-price whenever the basket or the coupon changes
  useEffect(() => {
    let cancelled = false;
    const ticket = ++seq.current;

    if (!lines.length) {
      report(new Map());
      setCart(emptyCart);
      setLoading(false);
      return;
    }
    setLoading(true);
    fetch(apiUrl('/api/cart', lang), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items: lines, coupon }),
    })
      .then(r => (r.ok ? r.json() : Promise.reject(new Error('pricing failed'))))
      .then(data => {
        if (cancelled || ticket !== seq.current) return;   // a newer request won
        report(new Map(data.items.map(i => [i.variantId, i])));
        setCart(data);
        /* a code that does not apply is dropped, with the reason shown where
           it was typed; one that stops applying (the basket fell below its
           minimum) likewise */
        if (coupon && data.couponError) {
          setCouponError(data.couponError);
          setCoupon('');
          writeCoupon('');
        }
        // the server drops unavailable lines; mirror that locally
        const live = new Set(data.items.map(i => i.key));
        if (live.size !== lines.length) {
          const next = lines.filter(l => live.has(lineKey(l)));
          setLines(next);
          writeStored(next);
        }
      })
      .catch(() => { if (!cancelled) setCart(emptyCart); })
      .finally(() => { if (!cancelled) setLoading(false); });

    return () => { cancelled = true; };
  }, [lines, coupon, report, lang]);

  /** a coupon code typed at checkout; the next pricing says whether it applies */
  const applyCoupon = useCallback(code => {
    const c = String(code || '').trim().toUpperCase().replace(/\s+/g, '');
    setCouponError('');
    setCoupon(c);
    writeCoupon(c);
  }, []);
  const removeCoupon = useCallback(() => { setCoupon(''); setCouponError(''); writeCoupon(''); }, []);

  const update = useCallback(next => { setLines(next); writeStored(next); }, []);

  /* `drawer: false` adds without opening the basket drawer -- Buy it now goes
     straight on to checkout, so the drawer would only flash open on the way.
     `urgent` is the delivery chosen on the product page; adding a product
     already in the basket takes the latest choice for the whole line. */
  const add = useCallback((variantId, quantity = 1, label = '', { drawer = true, urgent } = {}) => {
    changes.current.push({ variantId: Number(variantId), delta: quantity });
    setLines(prev => {
      const id = Number(variantId);
      const found = prev.find(l => !l.custom && l.variantId === id);
      const speed = l => {
        if (urgent === undefined) return l;
        const { urgent: _, ...rest } = l;
        return urgent ? { ...rest, urgent: true } : rest;
      };
      const next = found
        ? prev.map(l => (l === found ? speed({ ...l, quantity: Math.min(99, l.quantity + quantity) }) : l))
        : [...prev, speed({ variantId: id, quantity })];
      writeStored(next);
      return next;
    });
    setFlash(label || t('Added to your basket'));
    if (drawer) setDrawerOpen(true);
  }, [t]);

  /** A custom-size line: always a new line, with the measurements as given. */
  const addCustom = useCallback((variantId, quantity, custom, label = '') => {
    const id = Math.random().toString(36).slice(2, 12);
    changes.current.push({ variantId: Number(variantId), delta: quantity });
    setLines(prev => {
      const next = [...prev, { variantId: Number(variantId), quantity: Math.max(1, Math.min(99, quantity)), id, custom }];
      writeStored(next);
      return next;
    });
    setFlash(label || t('Custom size added to your basket'));
    setDrawerOpen(true);
  }, [t]);

  /**
   * Several lines in one go, for "add bundle to cart".
   *
   * One setLines call rather than a loop over add(), because add() is a state
   * updater: calling it four times inside one handler would re-price four
   * times, and the drawer would open against a basket that is still filling.
   * The discount itself is not sent -- the server derives it from the lines,
   * so there is nothing here that could disagree with the checkout.
   */
  const addMany = useCallback((additions, label = '') => {
    const wanted = (additions || [])
      .map(a => ({ variantId: Number(a.variantId), quantity: Math.max(1, Number(a.quantity) || 1) }))
      .filter(a => Number.isFinite(a.variantId));
    if (!wanted.length) return;

    changes.current.push(...wanted.map(a => ({ variantId: a.variantId, delta: a.quantity })));
    setLines(prev => {
      const next = [...prev];
      for (const a of wanted) {
        const i = next.findIndex(l => !l.custom && l.variantId === a.variantId);
        if (i === -1) next.push(a);
        else next[i] = { ...next[i], quantity: Math.min(99, next[i].quantity + a.quantity) };
      }
      writeStored(next);
      return next;
    });
    setFlash(label || t('Bundle added to your basket'));
    setDrawerOpen(true);
  }, [t]);

  /* by the line's key (item.key); a bare variant id still works for the
     ordinary lines */
  const setQuantity = useCallback((key, quantity) => {
    const k = String(key);
    const q = Math.max(0, Math.min(99, Number(quantity) || 0));
    const line = linesNow.current.find(l => lineKey(l) === k);
    const before = line?.quantity || 0;
    if (line && q !== before) changes.current.push({ variantId: line.variantId, delta: q - before });
    setLines(prev => {
      const next = q === 0
        ? prev.filter(l => lineKey(l) !== k)
        : prev.map(l => (lineKey(l) === k ? { ...l, quantity: q } : l));
      writeStored(next);
      return next;
    });
  }, []);

  const remove = useCallback(id => setQuantity(id, 0), [setQuantity]);

  /** urgent delivery on or off for one line (by key), or, with no key, every line that can have it */
  const setUrgent = useCallback((key, on) => {
    setLines(prev => {
      const next = prev.map(l => {
        if (l.custom || (key != null && lineKey(l) !== String(key))) return l;
        const { urgent: _, ...rest } = l;
        return on ? { ...rest, urgent: true } : rest;
      });
      writeStored(next);
      return next;
    });
  }, []);
  const clear = useCallback(() => { setLines([]); writeStored([]); }, []);

  useEffect(() => {
    if (!flash) return;
    const t = setTimeout(() => setFlash(null), 3200);
    return () => clearTimeout(t);
  }, [flash]);

  const openDrawer = useCallback(() => setDrawerOpen(true), []);
  const closeDrawer = useCallback(() => setDrawerOpen(false), []);

  const value = useMemo(() => ({
    ...cart, lines, loading, flash, dismissFlash: () => setFlash(null),
    add, addCustom, addMany, setQuantity, remove, clear, update, setUrgent,
    couponCode: coupon, couponMessage: couponError, applyCoupon, removeCoupon,
    drawerOpen, openDrawer, closeDrawer,
  }), [cart, lines, loading, flash, add, addCustom, addMany, setQuantity, remove, clear, update, setUrgent,
       coupon, couponError, applyCoupon, removeCoupon, drawerOpen, openDrawer, closeDrawer]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used inside <CartProvider>');
  return ctx;
}
