/**
 * The light / dark choice (Nov 2026), shared by the switch (components/
 * ThemeToggle.jsx) and the page's <head> (app/[lang]/layout.jsx). Kept in a
 * plain module: the layout is a server component and needs the script as text.
 */
export const THEME_KEY = 'tecbro.theme';

/* run in <head> before anything is drawn, so a dark visit never flashes white */
export const THEME_SCRIPT =
  `try{if(localStorage.getItem('${THEME_KEY}')==='dark')document.documentElement.setAttribute('data-theme','dark')}catch(e){}`;
