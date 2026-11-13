'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

/**
 * Who is signed in, for the parts of the page that change with it: the
 * account symbol in the bar (log in, or your account), the checkout's email.
 * The session itself is an httpOnly cookie the page cannot read; this asks
 * the server once per visit and again after logging in or out.
 *
 * Also the shopper's saved sizes (My sizes on the account page), which the
 * product pages use to choose a size for them.
 *
 * Logging out tells the basket and the wishlist (SIGNED_OUT), which empty
 * their copies in this browser: both are kept with the account, and come
 * back at the next sign-in, so nothing is left behind on a shared computer.
 */
export const SIGNED_OUT = 'tecbro:signed-out';

const Ctx = createContext({
  customer: null, ready: false, refresh: () => {}, logout: async () => {},
  sizes: null, setSizes: () => {},
});

/** a request to the shopper's own endpoints: JSON in and out, the session cookie sent */
export async function accountApi(path, { method = 'GET', body } = {}) {
  try {
    const r = await fetch(`/api/account/${path}`, {
      method, cache: 'no-store', credentials: 'same-origin',
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    let data = {};
    try { data = await r.json(); } catch { /* empty */ }
    return { ok: r.ok, status: r.status, data };
  } catch {
    return { ok: false, status: 0, data: {} };      // offline
  }
}

export function AccountProvider({ children }) {
  const [customer, setCustomer] = useState(null);
  const [ready, setReady] = useState(false);
  const [sizes, setSizes] = useState(null);

  const refresh = useCallback(async () => {
    try {
      const r = await fetch('/api/account/me', { cache: 'no-store', credentials: 'same-origin' });
      setCustomer((await r.json()).customer || null);
    } catch { setCustomer(null); }
    setReady(true);
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  /* the saved sizes, once signed in */
  const id = customer?.id;
  useEffect(() => {
    if (!id) { setSizes(null); return; }
    let gone = false;
    accountApi('saved/sizes').then(r => { if (!gone && r.ok) setSizes(r.data.data); });
    return () => { gone = true; };
  }, [id]);

  const logout = useCallback(async () => {
    await fetch('/api/account/logout', { method: 'POST', credentials: 'same-origin' }).catch(() => {});
    setCustomer(null);
    window.dispatchEvent(new Event(SIGNED_OUT));
  }, []);

  const value = useMemo(() => ({ customer, ready, refresh, logout, setCustomer, sizes, setSizes }),
    [customer, ready, refresh, logout, sizes]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useAccount = () => useContext(Ctx);

/**
 * Keeps a list held in this browser (the basket, the wishlist) in step with
 * the copy kept with the account.
 *
 * On signing in (or opening the site signed in), the account's copy and this
 * browser's are merged -- nothing added while signed out is lost -- and the
 * result is kept in both. After that, every change here is saved to the
 * account a moment later. `restored` says this browser's own copy has been
 * read, so the merge never mistakes a list still loading for an empty one.
 */
export function useAccountSync(kind, { list, restored, merge, apply }) {
  const { customer } = useAccount();
  const id = customer?.id;
  const [synced, setSynced] = useState(null);      // the account the list is in step with
  const latest = useRef({ list, merge, apply });
  latest.current = { list, merge, apply };

  useEffect(() => {
    if (!id) { setSynced(null); return; }
    if (!restored || synced === id) return;
    let gone = false;
    accountApi(`saved/${kind}`).then(r => {
      if (gone || !r.ok) return;
      const { list: here, merge: m, apply: a } = latest.current;
      a(m(Array.isArray(r.data.data) ? r.data.data : [], here));
      setSynced(id);
    });
    return () => { gone = true; };
  }, [id, restored, synced, kind]);

  useEffect(() => {
    if (!id || synced !== id) return;
    const t = setTimeout(() => { accountApi(`saved/${kind}`, { method: 'PUT', body: { data: list } }); }, 600);
    return () => clearTimeout(t);
  }, [list, id, synced, kind]);
}
