'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

/**
 * Who is signed in, for the parts of the page that change with it: the
 * account symbol in the bar (log in, or your account), the checkout's email.
 * The session itself is an httpOnly cookie the page cannot read; this asks
 * the server once per visit and again after logging in or out.
 */
const Ctx = createContext({ customer: null, ready: false, refresh: () => {}, logout: async () => {} });

export function AccountProvider({ children }) {
  const [customer, setCustomer] = useState(null);
  const [ready, setReady] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const r = await fetch('/api/account/me', { cache: 'no-store', credentials: 'same-origin' });
      setCustomer((await r.json()).customer || null);
    } catch { setCustomer(null); }
    setReady(true);
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  const logout = useCallback(async () => {
    await fetch('/api/account/logout', { method: 'POST', credentials: 'same-origin' }).catch(() => {});
    setCustomer(null);
  }, []);

  const value = useMemo(() => ({ customer, ready, refresh, logout, setCustomer }), [customer, ready, refresh, logout]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useAccount = () => useContext(Ctx);
