'use client';

import { useEffect, useState } from 'react';
import { LANGS, LANG_NAMES, localizeHref } from '../lib/i18n/config';
import { useLang, usePath } from '../lib/i18n/client';

/**
 * English or Spanish, beside the currency: "EN | ES", the one being read
 * filled. Each is a link to this same page in that language (/shop and
 * /es/shop), query and all, so it can be opened in a new tab too.
 *
 * The choice is remembered (a cookie, a year): opening an English address
 * later takes someone who chose Spanish to the Spanish page (proxy.js).
 * A plain link rather than a client-side one: the two languages are two
 * documents (<html lang>), so the switch loads the page fresh.
 */
export default function LanguageSwitcher({ className = '' }) {
  const lang = useLang();
  const path = usePath();
  const [tail, setTail] = useState('');
  useEffect(() => { setTail(window.location.search + window.location.hash); }, [path]);

  const remember = l => {
    document.cookie = `tb_lang=${l}; path=/; max-age=31536000; samesite=lax`;
  };

  return (
    <div className={`langs ${className}`} role="group" aria-label={lang === 'es' ? 'Idioma' : 'Language'}>
      {LANGS.map(l => (
        <a key={l} href={localizeHref(path, l) + tail} hrefLang={l} lang={l}
           className={`langs__opt${l === lang ? ' is-on' : ''}`}
           aria-current={l === lang ? 'true' : undefined}
           aria-label={LANG_NAMES[l]} title={LANG_NAMES[l]}
           onClick={() => remember(l)}>
          {l.toUpperCase()}
        </a>
      ))}
    </div>
  );
}
