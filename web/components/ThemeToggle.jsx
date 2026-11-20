'use client';

import { useEffect, useState } from 'react';
import Icon from './Icon';
import { useT } from '../lib/i18n/client';
import { THEME_KEY } from '../lib/theme';

/**
 * Light or dark (Nov 2026). The site is light unless the visitor picks dark;
 * the choice is kept in this browser (localStorage `tecbro.theme`) and put on
 * <html data-theme="dark"> by a small script in the page's <head> before
 * anything is drawn, so a dark visit never flashes white (lib/theme.js). The dark look itself: styles/dark.css and the
 * generated styles/dark-auto.css.
 */

export default function ThemeToggle({ className = '' }) {
  const t = useT();
  const [dark, setDark] = useState(false);
  useEffect(() => { setDark(document.documentElement.getAttribute('data-theme') === 'dark'); }, []);

  const flip = () => {
    const next = !dark;
    setDark(next);
    const root = document.documentElement;
    if (next) root.setAttribute('data-theme', 'dark'); else root.removeAttribute('data-theme');
    try { localStorage.setItem(THEME_KEY, next ? 'dark' : 'light'); } catch { /* private mode: for this visit only */ }
  };

  return (
    <button type="button" className={`theme-toggle ${className}`.trim()} onClick={flip} aria-pressed={dark}
            aria-label={dark ? t('Switch to light mode') : t('Switch to dark mode')}
            title={dark ? t('Light mode') : t('Dark mode')}>
      <Icon name={dark ? 'sun' : 'moon'} size={19} stroke={1.7} />
    </button>
  );
}
