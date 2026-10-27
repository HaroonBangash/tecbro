'use client';

import { createContext, useContext, useEffect, useState } from 'react';

/**
 * Grid or list, shared by the toolbar and the results. The toolbar sits
 * above both columns (filters and products), as in the template, so the two
 * no longer share a parent; this carries the choice between them.
 */
const ViewContext = createContext(['grid', () => {}]);

export function ShopViewProvider({ children }) {
  const [view, setView] = useState('grid');

  // remember the layout choice, the way the template's own toggle does
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem('tecbro.shopView');
      if (saved === 'list' || saved === 'grid') setView(saved);
    } catch { /* storage unavailable */ }
  }, []);

  const choose = next => {
    setView(next);
    try { window.localStorage.setItem('tecbro.shopView', next); } catch { /* ignore */ }
  };

  return <ViewContext.Provider value={[view, choose]}>{children}</ViewContext.Provider>;
}

export const useShopView = () => useContext(ViewContext);
