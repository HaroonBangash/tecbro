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

/* `labelled`: the word beside the icon ("Dark mode" / "Light mode"), as in
   the footer's row of links. Every switch on the page follows <html>'s
   data-theme, so the bar's and the footer's always agree. */
export default function ThemeToggle({ className = '', labelled = false }) {
  const t = useT();
  const [dark, setDark] = useState(false);
  useEffect(() => {
    const root = document.documentElement;
    const read = () => setDark(root.getAttribute('data-theme') === 'dark');
    read();
    const watch = new MutationObserver(read);
    watch.observe(root, { attributes: true, attributeFilter: ['data-theme'] });
    return () => watch.disconnect();
  }, []);

  const flip = () => {
    const next = !dark;
    setDark(next);
    const root = document.documentElement;
    if (next) root.setAttribute('data-theme', 'dark'); else root.removeAttribute('data-theme');
    try { localStorage.setItem(THEME_KEY, next ? 'dark' : 'light'); } catch { /* private mode: for this visit only */ }
  };

  return (
    <button type="button" className={`theme-toggle${labelled ? ' theme-toggle--labelled' : ''} ${className}`.trim()} onClick={flip} aria-pressed={dark}
            aria-label={dark ? t('Switch to light mode') : t('Switch to dark mode')}
            title={dark ? t('Light mode') : t('Dark mode')}>
      <Icon name={dark ? 'sun' : 'moon'} size={labelled ? 16 : 19} stroke={1.7} />
      {labelled && <span>{dark ? t('Light mode') : t('Dark mode')}</span>}
    </button>
  );
}
