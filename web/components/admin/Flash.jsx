'use client';

import { useCallback, useEffect, useState } from 'react';

/** A tiny "saved" / "failed" toast, shared by every admin screen. */
export function useFlash() {
  const [flash, setFlash] = useState(null);

  useEffect(() => {
    if (!flash) return;
    const t = setTimeout(() => setFlash(null), 3000);
    return () => clearTimeout(t);
  }, [flash]);

  const say = useCallback((message, error = false) => setFlash({ message, error }), []);

  const node = flash
    ? <div className={`adm-flash${flash.error ? ' adm-flash--error' : ''}`} role="status">{flash.message}</div>
    : null;

  return [node, say];
}
