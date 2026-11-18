'use client';

import { useEffect, useRef, useState } from 'react';
import Icon from './Icon';
import { LANGS, LANG_NAMES, localizeHref } from '../lib/i18n/config';
import { useLang, usePath } from '../lib/i18n/client';

/**
 * English or Spanish. Each choice is a link to this same page in that
 * language (/shop and /es/shop), query and all, so it can be opened in a new
 * tab too.
 *
 * Two forms:
 *   - in the bar (`dropdown`): "EN ⌄" in light grey, opening a short list --
 *     the look of the currency beside it (Nov 2026, from the shop's reference);
 *   - in the phone menu: "EN | ES", the one being read filled.
 *
 * The choice is remembered (a cookie, a year): opening an English address
 * later takes someone who chose Spanish to the Spanish page (proxy.js).
 * A plain link rather than a client-side one: the two languages are two
 * documents (<html lang>), so the switch loads the page fresh.
 */
export default function LanguageSwitcher({ className = '', dropdown = false }) {
  const lang = useLang();
  const path = usePath();
  const [tail, setTail] = useState('');
  useEffect(() => { setTail(window.location.search + window.location.hash); }, [path]);
  const [open, setOpen] = useState(false);
  const box = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    box.current?.querySelector('[aria-current="true"]')?.focus();
    const onDown = e => { if (!box.current?.contains(e.target)) setOpen(false); };
    window.addEventListener('pointerdown', onDown);
    return () => window.removeEventListener('pointerdown', onDown);
  }, [open]);

  const remember = l => {
    document.cookie = `tb_lang=${l}; path=/; max-age=31536000; samesite=lax`;
  };
  const label = lang === 'es' ? 'Idioma' : 'Language';

  if (dropdown) {
    const onKey = e => {
      if (e.key === 'Escape') { setOpen(false); box.current?.querySelector('button')?.focus(); }
    };
    return (
      <div className={`langmenu ${className}`} ref={box} onKeyDown={onKey}>
        <button type="button" className="langmenu__face" onClick={() => setOpen(o => !o)}
                aria-haspopup="true" aria-expanded={open}
                aria-label={`${label}: ${LANG_NAMES[lang]}`}>
          {lang.toUpperCase()}<Icon name="chevron" size={13} />
        </button>
        {open && (
          <ul className="langmenu__list" aria-label={label}>
            {LANGS.map(l => (
              <li key={l}>
                <a href={localizeHref(path, l) + tail} hrefLang={l} lang={l}
                   aria-current={l === lang ? 'true' : undefined}
                   onClick={() => remember(l)}>
                  <b>{l.toUpperCase()}</b>{LANG_NAMES[l]}
                </a>
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  }

  return (
    <div className={`langs ${className}`} role="group" aria-label={label}>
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
